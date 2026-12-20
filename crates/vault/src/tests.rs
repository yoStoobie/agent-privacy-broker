use super::*;
use crate::crypto::{fresh_key, vectors, Envelope};
use rusqlite::OpenFlags;
use std::{fs, path::PathBuf};

fn root() -> Result<Root> {
    Ok(Root {
        vault: random()?,
        id: random()?,
        key: fresh_key()?,
    })
}

fn marker() -> Result<Vec<u8>> {
    Ok(format!("SYNTHETIC-{:032x}", u128::from_be_bytes(random()?)).into_bytes())
}

#[test]
fn published_vectors_and_encoding() -> Result<()> {
    vectors()
}

#[test]
fn policy_binds_key_handles_and_preserves_m1_bytes() -> Result<()> {
    let header = Header {
        purpose: Purpose::Record,
        vault: random()?,
        key: random()?,
        generation: 0x0102030405060708,
    };
    let value = marker()?;
    let context = [random::<16>()?.as_slice(), &[2, 1]].concat();
    let (blob, handle) = header.seal(SealKey::fresh_record(header)?, &context, &value)?;
    assert_eq!(&blob[35..43], &[1, 2, 3, 4, 5, 6, 7, 8]);
    let mut index = Zeroizing::new(Vec::new());
    handle.append_record(header, &mut index)?;
    let restored = KeyHandle::restore_record(header, &index)?;
    assert!(header.open(&restored, &context, &blob)?.as_slice() == value);
    let mut original = vec![1, 1, 3];
    original.extend(header.vault);
    original.extend(header.key);
    original.extend(header.generation.to_be_bytes());
    original.extend(&blob[43..55]);
    original.extend(((value.len() + 16) as u32).to_be_bytes());
    assert!(original == blob[..HEADER]);
    assert!(header.open(&restored, &[], &blob).is_err());
    for wrong in [
        Header {
            purpose: Purpose::Index,
            ..header
        },
        Header {
            purpose: Purpose::Wrap,
            generation: 1,
            ..header
        },
        Header {
            vault: random()?,
            ..header
        },
        Header {
            key: random()?,
            ..header
        },
        Header {
            generation: 1,
            ..header
        },
    ] {
        assert!(wrong
            .seal(SealKey::fresh_record(header)?, &context, &value)
            .is_err());
        assert!(wrong.open(&restored, &context, &blob).is_err());
        assert!(handle.append_record(wrong, &mut index).is_err());
        assert_eq!(index.len(), 32);
    }
    assert!(SealKey::fresh_record(Header {
        generation: 0,
        ..header
    })
    .is_err());
    for purpose in [Purpose::Wrap, Purpose::Index] {
        let other = Header {
            purpose,
            generation: 1,
            ..header
        };
        assert!(SealKey::fresh_record(other).is_err());
        assert!(KeyHandle::restore_record(other, &index).is_err());
    }
    let mut trailing = blob.clone();
    trailing.push(0);
    assert!(header.open(&restored, &context, &trailing).is_err());
    Ok(())
}

#[test]
fn disabled_and_unknown_suites_never_trigger_rewrite() -> Result<()> {
    let mut db = Connection::open_in_memory()?;
    let key = root()?;
    initialize(&mut db, &key, 1)?;
    let id = random()?;
    let value = marker()?;
    write(&mut db, &key, 1, id, 0, &value)?;
    let head = manifest(&db)?;
    let read =
        |db: &Connection| db.query_row("SELECT data FROM records", [], |r| r.get::<_, Vec<u8>>(0));
    let record = read(&db)?;
    for (offset, byte) in [
        (0, 0),
        (0, 2),
        (1, 0),
        (1, 2),
        (1, 255),
        (2, 1),
        (2, 4),
        (2, 255),
    ] {
        for target in [true, false] {
            let mut bad_head = head.clone();
            let mut bad_record = record.clone();
            if target {
                bad_head[33 + offset] = byte;
            } else {
                bad_record[offset] = byte;
            }
            db.execute("UPDATE head SET data=?1", [&bad_head])?;
            db.execute("UPDATE records SET data=?1", [&bad_record])?;
            assert!(verify(&db, &key).is_err());
            assert!(write(&mut db, &key, 2, id, 1, &value).is_err());
            let mut backup = Connection::open_in_memory()?;
            assert!(migrate(&mut db, &key, &mut backup).is_err());
            assert!(manifest(&db)? == bad_head && read(&db)? == bad_record);
            assert!(manifest(&backup).is_err());
        }
    }
    db.execute("UPDATE head SET data=?1", [head])?;
    db.execute("UPDATE records SET data=?1", [record])?;
    verify(&db, &key)
}

#[test]
fn password_binding_and_limits() -> Result<()> {
    let binding = random()?;
    let password = marker()?;
    let mut envelope = Envelope::create(binding, &password)?;
    envelope.unlock(binding, &password)?;
    let encoded = envelope.encode();
    for (offset, byte) in [
        (0, 0),
        (0, 2),
        (1, 0),
        (1, 2),
        (1, 255),
        (2, 2),
        (2, 3),
        (2, 4),
        (42, 0),
    ] {
        let mut bad = encoded.clone();
        bad[62 + offset] = byte;
        assert!(Envelope::decode(&bad).is_err());
    }
    assert!(envelope.unlock(random()?, &password).is_err());
    assert!(envelope.unlock(binding, &marker()?).is_err());
    envelope.master[0] ^= 1;
    assert!(envelope.unlock(binding, &password).is_err());
    envelope.master[0] ^= 1;
    envelope.profile[0] = u32::MAX;
    assert!(envelope.unlock(binding, &password).is_err());
    envelope.profile[0] = 65536;
    envelope.blob[1] ^= 1;
    assert!(envelope.unlock(binding, &password).is_err());
    Ok(())
}

#[test]
fn reject_substitution_truncation_and_missing_rows() -> Result<()> {
    let mut db = Connection::open_in_memory()?;
    let root = root()?;
    initialize(&mut db, &root, 2)?;
    let a = random()?;
    let b = random()?;
    write(&mut db, &root, 1, a, 0, &marker()?)?;
    write(&mut db, &root, 2, b, 0, &marker()?)?;
    let head = manifest(&db)?;
    let blob: Vec<u8> = db.query_row("SELECT data FROM records WHERE id=?1", [a], |r| r.get(0))?;
    for i in [0, 1, 2, 3, 19, 42, 43, 58, HEADER, blob.len() - 1] {
        let mut bad = blob.clone();
        bad[i] ^= 1;
        db.execute("UPDATE records SET data=?1 WHERE id=?2", params![bad, a])?;
        assert!(verify(&db, &root).is_err());
    }
    for n in [0, 1, HEADER - 1, HEADER, blob.len() - 1] {
        db.execute(
            "UPDATE records SET data=?1 WHERE id=?2",
            params![&blob[..n], a],
        )?;
        assert!(verify(&db, &root).is_err());
    }
    db.execute("UPDATE records SET data=?1 WHERE id=?2", params![blob, a])?;
    verify(&db, &root)?;
    for i in [0, 32, 33, 34, 35, 36, 52, 75, 76, 91, head.len() - 1] {
        let mut bad = head.clone();
        bad[i] ^= 1;
        db.execute("UPDATE head SET data=?1", [bad])?;
        assert!(verify(&db, &root).is_err());
    }
    for n in [0, 32, 33, 33 + HEADER, head.len() - 1] {
        db.execute("UPDATE head SET data=?1", [&head[..n]])?;
        assert!(verify(&db, &root).is_err());
    }
    db.execute("UPDATE head SET data=?1", [head])?;
    verify(&db, &root)?;
    db.execute(
        "UPDATE records SET id=?2 WHERE id=?1",
        params![a, [0u8; 16]],
    )?;
    db.execute("UPDATE records SET id=?1 WHERE id=?2", params![a, b])?;
    db.execute(
        "UPDATE records SET id=?1 WHERE id=?2",
        params![b, [0u8; 16]],
    )?;
    assert!(verify(&db, &root).is_err());
    db.execute("DELETE FROM records WHERE id=?1", [a])?;
    assert!(verify(&db, &root).is_err());
    Ok(())
}

#[test]
fn edits_rotate_keys_and_reject_stale_context() -> Result<()> {
    let mut db = Connection::open_in_memory()?;
    let key = root()?;
    initialize(&mut db, &key, 1)?;
    let id = random()?;
    let value = marker()?;
    write(&mut db, &key, 1, id, 0, &value)?;
    let old: Vec<u8> = db.query_row("SELECT data FROM records", [], |r| r.get(0))?;
    let before = Index::load(&db, &key)?;
    let head = manifest(&db)?;
    assert!(initialize(&mut db, &key, 1).is_err());
    assert!(verify(&db, &root()?).is_err());
    assert!(write(&mut db, &key, 1, id, 1, &value).is_err());
    assert!(write(&mut db, &key, 2, id, 0, &value).is_err());
    assert!(write(&mut db, &key, 2, id, 1, &[0; 4097]).is_err());
    assert!(write(&mut db, &key, 2, id, 1, b"").is_err());
    assert!(advance(u64::MAX).is_err());
    assert!(manifest(&db)? == head);
    write(&mut db, &key, 2, id, 1, &value)?;
    let after = Index::load(&db, &key)?;
    let new: Vec<u8> = db.query_row("SELECT data FROM records", [], |r| r.get(0))?;
    assert!(!before.records[&id]
        .key
        .same_material(&after.records[&id].key));
    assert!(old[19..35] != new[19..35] && old[43..55] != new[43..55]);
    assert!(manifest(&db)?[..32] != head[..32]);
    assert_eq!(after.records[&id].generation, 2);
    db.execute("UPDATE records SET data=?1", [old])?;
    assert!(verify(&db, &key).is_err());
    Ok(())
}

struct Files(PathBuf);

impl Files {
    fn new() -> Result<Self> {
        let dir = std::env::temp_dir().join(format!(
            "apb-synthetic-{:032x}",
            u128::from_be_bytes(random()?)
        ));
        fs::create_dir(&dir).map_err(|_| Denied)?;
        Ok(Self(dir))
    }

    fn open(&self, name: &str, create: bool) -> Result<Connection> {
        let mut flags = OpenFlags::SQLITE_OPEN_READ_WRITE;
        if create {
            flags |= OpenFlags::SQLITE_OPEN_CREATE;
        }
        let db = Connection::open_with_flags(self.0.join(name), flags)?;
        configure(&db)?;
        Ok(db)
    }

    fn scan(&self, values: &[&[u8]]) -> Result<()> {
        for file in fs::read_dir(&self.0).map_err(|_| Denied)? {
            let path = file.map_err(|_| Denied)?.path();
            let bytes =
                if cfg!(windows) && (path.ends_with("vault-shm") || path.ends_with("copy-shm")) {
                    use std::io::{Read, Seek, SeekFrom};
                    let mut input = fs::File::open(path).map_err(|_| Denied)?;
                    let mut data = vec![0; 128];
                    input.read_exact(&mut data[..120]).map_err(|_| Denied)?;
                    input.seek(SeekFrom::Start(128)).map_err(|_| Denied)?;
                    input.read_to_end(&mut data).map_err(|_| Denied)?;
                    data
                } else {
                    fs::read(path).map_err(|_| Denied)?
                };
            scan_bytes(&bytes, values);
        }
        Ok(())
    }
}

impl Drop for Files {
    fn drop(&mut self) {
        for name in [
            "vault",
            "vault-wal",
            "vault-shm",
            "vault-journal",
            "copy",
            "copy-journal",
            "copy-wal",
            "copy-shm",
        ] {
            let _ = fs::remove_file(self.0.join(name));
        }
        let _ = fs::remove_dir(&self.0);
    }
}

fn contains(bytes: &[u8], value: &[u8]) -> bool {
    bytes.windows(value.len()).any(|w| w == value)
}

fn representations(value: &[u8]) -> Vec<Vec<u8>> {
    let hex = |prefix: &str| {
        value
            .iter()
            .map(|byte| format!("{prefix}{byte:02x}"))
            .collect::<String>()
            .into_bytes()
    };
    vec![
        value.to_vec(),
        value.to_ascii_lowercase(),
        value.to_ascii_uppercase(),
        value.iter().copied().rev().collect(),
        value.iter().flat_map(|byte| [*byte, 0]).collect(),
        hex(""),
        hex("").to_ascii_uppercase(),
        hex("%"),
        hex("%").to_ascii_uppercase(),
    ]
}

fn scan_bytes(bytes: &[u8], values: &[&[u8]]) {
    for value in values {
        assert!(!leaks(bytes, value), "unexpected canary representation");
    }
}

fn leaks(bytes: &[u8], value: &[u8]) -> bool {
    representations(value)
        .iter()
        .any(|needle| contains(bytes, needle))
}

#[test]
fn transformed_controls_and_retained_audit_files() -> Result<()> {
    let value = marker()?;
    let files = Files::new()?;
    let db = files.open("vault", true)?;
    db.pragma_update(None, "journal_mode", "WAL")?;
    let clock = std::cell::Cell::new(1);
    let mut audit = crate::audit::Audit::open(db, || Ok(clock.get()))?;
    audit.record(random()?, crate::audit::Outcome::Denied)?;
    for needle in representations(&value) {
        let mut positive = b"prefix".to_vec();
        positive.extend(&needle);
        positive.extend(b"suffix");
        assert!(leaks(&positive, &value));
    }
    let writer = files.open("vault", false)?;
    assert!(writer
        .execute(
            "UPDATE audit SET status=?1",
            [std::str::from_utf8(&value).map_err(|_| Denied)?]
        )
        .is_err());
    drop(writer);
    files.scan(&[&value])?;
    clock.set(604_800_001);
    assert_eq!(audit.count()?, 0);
    files.scan(&[&value])?;
    drop(audit);
    files.scan(&[&value])
}

#[test]
fn process_exit_around_commit() -> Result<()> {
    use std::io::{Read, Write};
    use std::process::{Command, Stdio};
    if let Ok(phase) = std::env::var("APB_TEST_EXIT_PHASE") {
        let mut input = std::io::stdin().lock();
        let mut length = [0; 4];
        input.read_exact(&mut length).map_err(|_| Denied)?;
        let len = u32::from_be_bytes(length);
        if !(1..=1024).contains(&len) || !matches!(phase.as_str(), "before" | "after") {
            return Err(Denied);
        }
        let mut head = vec![0; len as usize];
        input.read_exact(&mut head).map_err(|_| Denied)?;
        let mut output = fs::File::create_new("vault").map_err(|_| Denied)?;
        std::io::copy(&mut input.take(1_048_576), &mut output).map_err(|_| Denied)?;
        drop(output);
        let mut db = Connection::open_with_flags("vault", OpenFlags::SQLITE_OPEN_READ_WRITE)?;
        configure(&db)?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        assert_eq!(tx.execute("DELETE FROM records", [])?, 1);
        assert_eq!(tx.execute("UPDATE head SET data=?1", [head])?, 1);
        if phase == "after" {
            tx.commit()?;
        }
        std::process::exit(73);
    }
    for phase in ["before", "after"] {
        let files = Files::new()?;
        let mut db = files.open("copy", true)?;
        let key = root()?;
        let value = marker()?;
        initialize(&mut db, &key, 2)?;
        write(&mut db, &key, 1, random()?, 0, &value)?;
        let tx = db.transaction()?;
        let mut index = Index::load(&tx, &key)?;
        index.records.clear();
        index.generation = advance(index.generation)?;
        index.persist(&tx, &key)?;
        let next = manifest(&tx)?;
        tx.rollback()?;
        drop(db);
        let mut child = Command::new(std::env::current_exe().map_err(|_| Denied)?)
            .args([
                "--exact",
                "storage::tests::process_exit_around_commit",
                "--nocapture",
            ])
            .current_dir(&files.0)
            .env("APB_TEST_EXIT_PHASE", phase)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|_| Denied)?;
        let mut pipe = child.stdin.take().ok_or(Denied)?;
        pipe.write_all(&(next.len() as u32).to_be_bytes())
            .map_err(|_| Denied)?;
        pipe.write_all(&next).map_err(|_| Denied)?;
        let mut source = fs::File::open(files.0.join("copy")).map_err(|_| Denied)?;
        std::io::copy(&mut source, &mut pipe).map_err(|_| Denied)?;
        drop(pipe);
        let result = child.wait_with_output().map_err(|_| Denied)?;
        assert_eq!(result.status.code(), Some(73));
        scan_bytes(&result.stdout, &[&value, &key.key[..]]);
        scan_bytes(&result.stderr, &[&value, &key.key[..]]);
        assert!(result.stderr.is_empty());
        files.scan(&[&value, &key.key[..]])?;
        let db = files.open("vault", false)?;
        let recovered = Index::load(&db, &key)?;
        assert_eq!(recovered.generation, if phase == "before" { 2 } else { 3 });
        assert_eq!(recovered.records.is_empty(), phase == "after");
        files.scan(&[&value, &key.key[..]])?;
    }
    Ok(())
}

#[test]
fn owner_restart_requires_password_and_reconciles_generation() -> Result<()> {
    use crate::owner::Owner;
    use crate::storage::changes::{Change, Field};
    let files = Files::new()?;
    let mut db = files.open("vault", true)?;
    let password = marker()?;
    let value = marker()?;
    let item = Envelope::create(random()?, &password)?;
    initialize(&mut db, &item.unlock(item.binding, &password)?, 2)?;
    let read = || Ok(item.encode());
    let owner = Owner::new(&item, &read)?;
    let old = owner.unlock(&db, &password)?;
    let first = owner.change(
        &mut db,
        &old,
        1,
        Change::Add(Field {
            kind: 1,
            class: "synthetic",
            label: "Example",
            value: &value,
        }),
    )?;
    drop(owner);
    drop(db);
    files.scan(&[&password, &value])?;
    let mut db = files.open("vault", false)?;
    let owner = Owner::new(&item, &read)?;
    assert!(owner.list(&db, &old).is_err());
    let fresh = owner.unlock(&db, &password)?;
    assert!(owner.list(&db, &old).is_err());
    let saved = owner.list(&db, &fresh)?;
    assert_eq!(saved.generation, 2);
    assert!(saved.records == first.records);
    owner.change(&mut db, &fresh, 2, Change::Delete(saved.records[0]))?;
    drop(owner);
    drop(db);
    let db = files.open("vault", false)?;
    let owner = Owner::new(&item, &read)?;
    let final_state = owner.list(&db, &owner.unlock(&db, &password)?)?;
    assert_eq!(final_state.generation, 3);
    assert!(final_state.records.is_empty());
    files.scan(&[&password, &value])
}

#[test]
fn journal_wal_recovery_and_leakage() -> Result<()> {
    for mode in ["DELETE", "WAL"] {
        let files = Files::new()?;
        let mut db = files.open("vault", true)?;
        let selected: String =
            db.pragma_update_and_check(None, "journal_mode", mode, |r| r.get(0))?;
        assert!(selected.eq_ignore_ascii_case(mode));
        let binding = random()?;
        let password = marker()?;
        let item = Envelope::create(binding, &password)?;
        let key = item.unlock(binding, &password)?;
        let id = random()?;
        let first = marker()?;
        let last = marker()?;
        let values = [password.as_slice(), &first, &last, &key.key[..]];
        assert!(contains(&first, &first));
        initialize(&mut db, &key, 1)?;
        write(&mut db, &key, 1, id, 0, &first)?;
        write(&mut db, &key, 2, id, 1, &last)?;
        files.scan(&values)?;
        let original = manifest(&db)?;
        {
            let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
            stage_migration(&tx, &key)?;
            assert_eq!(Index::load(&tx, &key)?.schema, 2);
            let side = if mode == "WAL" {
                "vault-wal"
            } else {
                "vault-journal"
            };
            assert!(files.0.join(side).metadata().map_err(|_| Denied)?.len() > 0);
            files.scan(&values)?;
        }
        assert!(manifest(&db)? == original);
        files.scan(&values)?;
        drop(db);
        let mut db = files.open("vault", false)?;
        let reopened = item.unlock(binding, &password)?;
        verify(&db, &reopened)?;
        assert!(manifest(&db)? == original);
        let mut copy = files.open("copy", true)?;
        migrate(&mut db, &reopened, &mut copy)?;
        assert!(manifest(&copy)? == original);
        assert!(migrate(&mut db, &reopened, &mut copy).is_err());
        drop((db, copy));
        for (name, schema) in [("vault", 2), ("copy", 1)] {
            let db = files.open(name, false)?;
            verify(&db, &reopened)?;
            let index = Index::load(&db, &reopened)?;
            assert_eq!(index.schema, schema);
            assert!(*index.records[&id].read(&db, &reopened, &id, schema)? == last);
            files.scan(&values)?;
        }
    }
    Ok(())
}

#[test]
fn bundled_engine_and_untrusted_schema() -> Result<()> {
    let mut db = Connection::open_in_memory()?;
    let key = root()?;
    initialize(&mut db, &key, 1)?;
    assert!(db.prepare("SELECT load_extension('synthetic')").is_err());
    db.execute_batch("CREATE TABLE unexpected (value BLOB)")?;
    assert!(verify(&db, &key).is_err());
    Ok(())
}
