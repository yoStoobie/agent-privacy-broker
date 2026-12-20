use crate::crypto::{random, Id};
use crate::{storage, Denied, Result};
use rusqlite::{params, Connection, Transaction, TransactionBehavior};
use std::time::{SystemTime, UNIX_EPOCH};

const WEEK: i64 = 7 * 24 * 60 * 60 * 1000;
const CREATE: &str = "CREATE TABLE audit (
    event BLOB PRIMARY KEY CHECK(length(event)=16),
    time_ms INTEGER NOT NULL CHECK(time_ms>=0),
    client BLOB CHECK(length(client)=16),
    record BLOB NOT NULL CHECK(length(record)=16),
    operation BLOB NOT NULL CHECK(length(operation)=16),
    destination BLOB CHECK(length(destination)=16),
    decision TEXT NOT NULL,
    status TEXT NOT NULL,
    CHECK((decision='allow' AND status='completed') OR
          (decision='deny' AND status='denied'))
) STRICT, WITHOUT ROWID";

pub enum Outcome {
    Completed,
    Denied,
}

pub struct Audit<F> {
    db: Connection,
    clock: F,
}

pub fn now() -> Result<i64> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| Denied)?
        .as_millis()
        .try_into()
        .map_err(|_| Denied)
}

impl<F: Fn() -> Result<i64>> Audit<F> {
    pub fn open(db: Connection, clock: F) -> Result<Self> {
        storage::configure(&db)?;
        if db.query_row("SELECT count(*) FROM sqlite_schema", [], |r| {
            r.get::<_, i64>(0)
        })? == 0
        {
            db.execute_batch(CREATE)?;
        }
        let mut audit = Self { db, clock };
        audit.count()?;
        Ok(audit)
    }

    fn begin(&mut self) -> Result<(Transaction<'_>, i64)> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let time = (self.clock)()?;
        if time < 0
            || !tx.query_row(
                "SELECT count(*)=1 AND count(CASE WHEN sql=?1 THEN 1 END)=1 FROM sqlite_schema",
                [CREATE],
                |r| r.get::<_, bool>(0),
            )?
            || tx.query_row("PRAGMA quick_check(1)", [], |r| r.get::<_, String>(0))? != "ok"
            || tx.query_row(
                "SELECT EXISTS(SELECT 1 FROM audit WHERE time_ms>?1)",
                [time],
                |r| r.get::<_, bool>(0),
            )?
        {
            return Err(Denied);
        }
        tx.execute("DELETE FROM audit WHERE time_ms<=?1", [time - WEEK])?;
        Ok((tx, time))
    }

    pub fn record(&mut self, record: Id, outcome: Outcome) -> Result<()> {
        let (decision, status) = match outcome {
            Outcome::Completed => ("allow", "completed"),
            Outcome::Denied => ("deny", "denied"),
        };
        let (tx, time) = self.begin()?;
        tx.execute("INSERT INTO audit(event,time_ms,record,operation,decision,status) VALUES (?1,?2,?3,?4,?5,?6)",
            params![random::<16>()?, time, record, random::<16>()?, decision, status])?;
        tx.commit()?;
        Ok(())
    }

    pub fn count(&mut self) -> Result<i64> {
        let (tx, _) = self.begin()?;
        let count = tx.query_row("SELECT count(*) FROM audit", [], |r| r.get(0))?;
        tx.commit()?;
        Ok(count)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[test]
    fn expiry_runs_on_open_read_write_and_survives_restart() -> Result<()> {
        let path =
            std::env::temp_dir().join(format!("apb-audit-{:032x}", u128::from_be_bytes(random()?)));
        std::fs::File::create_new(&path).map_err(|_| Denied)?;
        let clock = Cell::new(10);
        let open = || Audit::open(Connection::open(&path)?, || Ok(clock.get()));
        let mut audit = open()?;
        let id = random()?;
        audit.record(id, Outcome::Completed)?;
        clock.set(9);
        assert!(audit.count().is_err());
        clock.set(11);
        audit.record(id, Outcome::Denied)?;
        clock.set(WEEK + 9);
        assert_eq!(audit.count()?, 2);
        drop(audit);
        clock.set(WEEK + 10);
        let mut audit = open()?;
        assert_eq!(
            audit
                .db
                .query_row("SELECT time_ms FROM audit", [], |r| r.get::<_, i64>(0))?,
            11
        );
        clock.set(WEEK + 11);
        audit.record(id, Outcome::Completed)?;
        assert_eq!(
            audit
                .db
                .query_row("SELECT count(*) FROM audit", [], |r| r.get::<_, i64>(0))?,
            1
        );
        clock.set(2 * WEEK + 11);
        assert_eq!(audit.count()?, 0);
        drop(audit);
        clock.set(11);
        assert_eq!(open()?.count()?, 0);
        std::fs::remove_file(path).map_err(|_| Denied)?;
        Ok(())
    }

    #[test]
    fn rejects_extra_fields_raw_errors_and_unknown_schema() -> Result<()> {
        let mut audit = Audit::open(Connection::open_in_memory()?, || Ok(10))?;
        audit.record(random()?, Outcome::Denied)?;
        for sql in [
            "UPDATE audit SET status='unknown'",
            "UPDATE audit SET decision='allow'",
            "UPDATE audit SET client='?query=unexpected'",
            "UPDATE audit SET destination=x'01'",
            "UPDATE audit SET record=zeroblob(17)",
            "UPDATE audit SET operation=NULL",
            "UPDATE audit SET error='raw detail'",
            "UPDATE audit SET body='unexpected'",
        ] {
            assert!(audit.db.execute(sql, []).is_err());
        }
        audit
            .db
            .execute_batch("ALTER TABLE audit ADD COLUMN extra TEXT")?;
        assert!(audit.count().is_err());
        assert!(audit.record(random()?, Outcome::Completed).is_err());
        assert!(Audit::open(audit.db, || Ok(10)).is_err());
        Ok(())
    }
}
