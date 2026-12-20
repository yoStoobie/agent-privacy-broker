use crate::crypto::{random, Header, Id, KeyHandle, Purpose, Root, SealKey, HEADER};
use crate::{Denied, Result};
use rusqlite::{
    backup::{Backup, StepResult},
    config::DbConfig,
    params, Connection, TransactionBehavior,
};
use std::collections::{BTreeMap, BTreeSet};
use zeroize::Zeroizing;

const MAX_ROWS: usize = 1024;
const ENTRY: usize = 73;
const MAX_TEXT: usize = 4096;
const CREATE: &str =
    "CREATE TABLE head (slot INTEGER PRIMARY KEY CHECK(slot=1), data BLOB NOT NULL) STRICT;
    CREATE TABLE records (id BLOB PRIMARY KEY, data BLOB NOT NULL) STRICT, WITHOUT ROWID;";

pub fn configure(db: &Connection) -> Result<()> {
    if rusqlite::version() != "3.55.0"
        || !db.query_row(
            "SELECT sqlite_compileoption_used('OMIT_LOAD_EXTENSION')
            AND sqlite_compileoption_used('MAX_LENGTH=1048576')
            AND sqlite_compileoption_used('MAX_SQL_LENGTH=1048576')",
            [],
            |row| row.get::<_, bool>(0),
        )?
    {
        return Err(Denied);
    }
    for (option, value) in [
        (DbConfig::SQLITE_DBCONFIG_DEFENSIVE, true),
        (DbConfig::SQLITE_DBCONFIG_TRUSTED_SCHEMA, false),
        (DbConfig::SQLITE_DBCONFIG_ENABLE_TRIGGER, false),
        (DbConfig::SQLITE_DBCONFIG_ENABLE_VIEW, false),
    ] {
        if db.set_db_config(option, value)? != value {
            return Err(Denied);
        }
    }
    db.execute_batch("PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY;")?;
    Ok(())
}

struct Record {
    key_id: Id,
    generation: u64,
    key: KeyHandle,
}

struct Index {
    schema: u8,
    generation: u64,
    records: BTreeMap<Id, Record>,
}

fn advance(n: u64) -> Result<u64> {
    n.checked_add(1).ok_or(Denied)
}

fn array<const N: usize>(s: &[u8]) -> Result<[u8; N]> {
    s.try_into().map_err(|_| Denied)
}

fn text(value: &[u8]) -> Result<()> {
    if !value.starts_with(b"SYNTHETIC-") || value.len() > MAX_TEXT || !value.is_ascii() {
        return Err(Denied);
    }
    Ok(())
}

impl Record {
    fn header(&self, root: &Root) -> Header {
        Header {
            purpose: Purpose::Record,
            vault: root.vault,
            key: self.key_id,
            generation: self.generation,
        }
    }

    fn read(
        &self,
        db: &Connection,
        root: &Root,
        id: &Id,
        schema: u8,
    ) -> Result<Zeroizing<Vec<u8>>> {
        let blob: Vec<u8> = db.query_row(
            "SELECT data FROM records WHERE id=?1 AND length(data)<=?2",
            params![id, (HEADER + 16 + 4 + MAX_TEXT) as i64],
            |row| row.get(0),
        )?;
        let mut plain =
            self.header(root)
                .open(&self.key, &[id.as_slice(), &[schema, 1]].concat(), &blob)?;
        if schema == 2 {
            if plain.len() < 4
                || u32::from_be_bytes(array(&plain[..4])?) as usize != plain.len() - 4
            {
                return Err(Denied);
            }
            plain.drain(..4);
        }
        text(&plain)?;
        Ok(plain)
    }
}

impl Index {
    fn persist(&self, db: &Connection, root: &Root) -> Result<()> {
        if self.records.len() > MAX_ROWS || !matches!(self.schema, 1 | 2) {
            return Err(Denied);
        }
        let mut data = Zeroizing::new(Vec::with_capacity(4 + ENTRY * self.records.len()));
        data.extend((self.records.len() as u32).to_be_bytes());
        for (id, record) in &self.records {
            data.extend(id);
            data.extend(record.key_id);
            data.extend(record.generation.to_be_bytes());
            data.push(1);
            record.key.append_record(record.header(root), &mut data)?;
        }
        let header = Header {
            purpose: Purpose::Index,
            vault: root.vault,
            key: random()?,
            generation: self.generation,
        };
        let prefix = header.seal_index(root, self.schema, &data)?;
        db.execute("INSERT OR REPLACE INTO head VALUES(1,?1)", [prefix])?;
        Ok(())
    }

    fn load(db: &Connection, root: &Root) -> Result<Self> {
        let mut stmt = db.prepare("SELECT sql FROM sqlite_schema ORDER BY name LIMIT 3")?;
        let mut rows = stmt.query([])?;
        for expected in CREATE.split_terminator(';') {
            if rows.next()?.ok_or(Denied)?.get::<_, String>(0)? != expected.trim() {
                return Err(Denied);
            }
        }
        if rows.next()?.is_some() {
            return Err(Denied);
        }
        let blob = manifest(db)?;
        let sealed = blob
            .get(33..)
            .filter(|s| s.len() >= HEADER + 16 + 4)
            .ok_or(Denied)?;
        let schema = blob[32];
        let generation = u64::from_be_bytes(array(&sealed[35..43])?);
        if !matches!(schema, 1 | 2) || generation == 0 {
            return Err(Denied);
        }
        let header = Header {
            purpose: Purpose::Index,
            vault: root.vault,
            key: array(&sealed[19..35])?,
            generation,
        };
        let data = header.open_index(root, &blob)?;
        let count = u32::from_be_bytes(array(&data[..4])?) as usize;
        if count > MAX_ROWS
            || data.len() != 4 + count * ENTRY
            || db.query_row("SELECT count(*) FROM records", [], |row| {
                row.get::<_, i64>(0)
            })? != count as i64
        {
            return Err(Denied);
        }
        let mut records = BTreeMap::new();
        let mut ids = BTreeSet::from([root.id, header.key]);
        for item in data[4..].as_chunks::<ENTRY>().0 {
            let id: Id = array(&item[..16])?;
            let key_id = array(&item[16..32])?;
            let version = u64::from_be_bytes(array(&item[32..40])?);
            if records
                .last_key_value()
                .is_some_and(|(prev, _)| *prev >= id)
                || !ids.insert(key_id)
                || version == 0
                || version > generation
                || item[40] != 1
            {
                return Err(Denied);
            }
            let header = Header {
                purpose: Purpose::Record,
                vault: root.vault,
                key: key_id,
                generation: version,
            };
            let key = KeyHandle::restore_record(header, &item[41..])?;
            let record = Record {
                key_id,
                generation: version,
                key,
            };
            record.read(db, root, &id, schema)?;
            records.insert(id, record);
        }
        Ok(Self {
            schema,
            generation,
            records,
        })
    }

    fn replace(
        &mut self,
        db: &Connection,
        root: &Root,
        id: Id,
        expected: u64,
        value: &[u8],
    ) -> Result<()> {
        text(value)?;
        let old = self.records.get(&id);
        if old.map_or(0, |r| r.generation) != expected
            || (old.is_none() && self.records.len() >= MAX_ROWS)
        {
            return Err(Denied);
        }
        let header = Header {
            purpose: Purpose::Record,
            vault: root.vault,
            key: random()?,
            generation: advance(expected)?,
        };
        let seal_key = SealKey::fresh_record(header)?;
        if self
            .records
            .values()
            .any(|r| r.key_id == header.key || seal_key.matches(&r.key))
        {
            return Err(Denied);
        }
        let mut data = Zeroizing::new(Vec::with_capacity(value.len() + 4));
        if self.schema == 2 {
            data.extend((value.len() as u32).to_be_bytes());
        }
        data.extend_from_slice(value);
        let (blob, key) = header.seal(
            seal_key,
            &[id.as_slice(), &[self.schema, 1]].concat(),
            &data,
        )?;
        db.execute(
            "INSERT OR REPLACE INTO records VALUES(?1,?2)",
            params![id, blob],
        )?;
        self.records.insert(
            id,
            Record {
                key_id: header.key,
                generation: header.generation,
                key,
            },
        );
        Ok(())
    }
}

fn manifest(db: &Connection) -> Result<Vec<u8>> {
    if db.query_row("SELECT count(*) FROM head", [], |r| r.get::<_, i64>(0))? != 1 {
        return Err(Denied);
    }
    Ok(db.query_row(
        "SELECT data FROM head WHERE slot=1 AND length(data)<=?1",
        [(33 + HEADER + 16 + 4 + MAX_ROWS * ENTRY) as i64],
        |r| r.get(0),
    )?)
}

pub fn verify(db: &Connection, root: &Root) -> Result<()> {
    let tx = db.unchecked_transaction()?;
    Index::load(&tx, root)?;
    tx.commit()?;
    Ok(())
}

pub fn initialize(db: &mut Connection, root: &Root, schema: u8) -> Result<()> {
    configure(db)?;
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if tx.query_row("SELECT count(*) FROM sqlite_schema", [], |r| {
        r.get::<_, i64>(0)
    })? != 0
    {
        return Err(Denied);
    }
    tx.execute_batch(CREATE)?;
    Index {
        schema,
        generation: 1,
        records: BTreeMap::new(),
    }
    .persist(&tx, root)?;
    Index::load(&tx, root)?;
    tx.commit()?;
    Ok(())
}

pub fn write(
    db: &mut Connection,
    root: &Root,
    snapshot: u64,
    id: Id,
    expected: u64,
    value: &[u8],
) -> Result<()> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let mut index = Index::load(&tx, root)?;
    if snapshot != index.generation {
        return Err(Denied);
    }
    index.replace(&tx, root, id, expected, value)?;
    index.generation = advance(snapshot)?;
    index.persist(&tx, root)?;
    Index::load(&tx, root)?;
    tx.commit()?;
    Ok(())
}

#[cfg(any(test, apb_hosted))]
pub mod changes {
    use super::*;

    #[derive(Clone, Copy, PartialEq)]
    pub struct Reference {
        id: Id,
        pub version: u64,
    }

    pub struct Snapshot {
        pub generation: u64,
        pub records: Vec<Reference>,
    }

    impl Index {
        fn snapshot(&self) -> Snapshot {
            Snapshot {
                generation: self.generation,
                records: self
                    .records
                    .iter()
                    .map(|(&id, record)| Reference {
                        id,
                        version: record.generation,
                    })
                    .collect(),
            }
        }
    }

    pub fn list(db: &Connection, root: &Root) -> Result<Snapshot> {
        let tx = db.unchecked_transaction()?;
        let result = Index::load(&tx, root)?.snapshot();
        tx.commit()?;
        Ok(result)
    }

    pub struct Field<'a> {
        pub kind: u8,
        pub class: &'a str,
        pub label: &'a str,
        pub value: &'a [u8],
    }

    impl Field<'_> {
        fn encode(&self) -> Result<Zeroizing<Vec<u8>>> {
            if self.kind != 1
                || self.class != "synthetic"
                || !(1..=64).contains(&self.label.len())
                || !self
                    .label
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || c == b'-')
                || self.value.len() <= b"SYNTHETIC-".len()
                || self.value.len() > MAX_TEXT
                || !self.value.iter().all(u8::is_ascii_graphic)
            {
                return Err(Denied);
            }
            text(self.value)?;
            let mut bytes = Zeroizing::new(Vec::with_capacity(MAX_TEXT));
            let prefix = b"SYNTHETIC-1:synthetic:";
            if prefix.len() + self.label.len() + 1 + self.value.len() > MAX_TEXT {
                return Err(Denied);
            }
            bytes.extend_from_slice(prefix);
            bytes.extend_from_slice(self.label.as_bytes());
            bytes.push(b':');
            bytes.extend_from_slice(self.value);
            Ok(bytes)
        }
    }

    pub enum Change<'a> {
        Add(Field<'a>),
        Edit(Reference, Field<'a>),
        Delete(Reference),
    }

    pub fn stage(
        tx: &rusqlite::Transaction<'_>,
        root: &Root,
        snapshot: u64,
        change: Change<'_>,
    ) -> Result<Snapshot> {
        let mut index = Index::load(tx, root)?;
        if index.generation != snapshot || index.schema != 2 {
            return Err(Denied);
        }
        match change {
            Change::Add(field) => index.replace(tx, root, random()?, 0, &field.encode()?)?,
            Change::Edit(record, field) => {
                if record.version == 0 {
                    return Err(Denied);
                }
                index.replace(tx, root, record.id, record.version, &field.encode()?)?;
            }
            Change::Delete(record) => {
                if index.records.remove(&record.id).ok_or(Denied)?.generation != record.version
                    || tx.execute("DELETE FROM records WHERE id=?1", [record.id])? != 1
                {
                    return Err(Denied);
                }
            }
        }
        index.generation = advance(snapshot)?;
        index.persist(tx, root)?;
        Ok(Index::load(tx, root)?.snapshot())
    }
}

pub fn migrate(db: &mut Connection, root: &Root, backup: &mut Connection) -> Result<()> {
    configure(backup)?;
    if backup.query_row("SELECT count(*) FROM sqlite_schema", [], |r| {
        r.get::<_, i64>(0)
    })? != 0
        || Index::load(db, root)?.schema != 1
    {
        return Err(Denied);
    }
    if !matches!(Backup::new(db, backup)?.step(-1)?, StepResult::Done) {
        return Err(Denied);
    }
    verify(backup, root)?;
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if manifest(&tx)? != manifest(backup)? {
        return Err(Denied);
    }
    stage_migration(&tx, root)?;
    tx.commit()?;
    verify(db, root)
}

fn stage_migration(tx: &rusqlite::Transaction<'_>, root: &Root) -> Result<()> {
    let mut index = Index::load(tx, root)?;
    if index.schema != 1 {
        return Err(Denied);
    }
    index.schema = 2;
    index.generation = advance(index.generation)?;
    for id in index.records.keys().copied().collect::<Vec<_>>() {
        let record = &index.records[&id];
        let value = record.read(tx, root, &id, 1)?;
        index.replace(tx, root, id, record.generation, &value)?;
    }
    index.persist(tx, root)?;
    Index::load(tx, root).map(drop)
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;
