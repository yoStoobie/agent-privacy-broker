mod audit;
mod crypto;
#[cfg(apb_hosted)]
mod native;
#[cfg(any(test, apb_hosted))]
mod owner;
mod session;
mod storage;

use crypto::{password_key, random, Envelope};
use rusqlite::Connection;
use session::Session;
use std::time::Instant;
use zeroize::Zeroizing;

#[derive(Debug)]
struct Denied;
type Result<T> = std::result::Result<T, Denied>;

impl From<rusqlite::Error> for Denied {
    fn from(_: rusqlite::Error) -> Self {
        Denied
    }
}

fn main() -> Result<()> {
    crypto::vectors()?;
    let password = Zeroizing::new(random::<32>()?);
    let mut trials = [0; 23];
    for trial in &mut trials {
        let salt = random()?;
        let start = Instant::now();
        drop(password_key(&password[..], &salt)?);
        *trial = start.elapsed().as_micros();
    }
    let cold = trials[0];
    let warm = &mut trials[3..];
    warm.sort_unstable();
    println!(
        "synthetic Argon2id 65536 KiB t=3 p=4 n=20 cold_us={cold} median_us={} p95_us={}",
        (warm[9] + warm[10]) / 2,
        warm[18]
    );
    let binding = random()?;
    let item = Envelope::create(binding, &password[..])?;
    let mut session = Session::new();
    let epoch = session.begin();
    let reply = item.unlock(binding, &password[..]);
    drop(password);
    session.finish(&epoch, reply, Instant::now())?;
    let mut db = Connection::open_in_memory()?;
    session.access(&epoch, Instant::now(), |root| {
        storage::initialize(&mut db, root, 1)
    })?;
    let id = random()?;
    let mut history = audit::Audit::open(Connection::open_in_memory()?, audit::now)?;
    session.owner_activity(&epoch, Instant::now())?;
    session.access(&epoch, Instant::now(), |root| {
        storage::write(&mut db, root, 1, id, 0, b"SYNTHETIC-PROBE")
    })?;
    history.record(id, audit::Outcome::Completed)?;
    let mut backup = Connection::open_in_memory()?;
    session.access(&epoch, Instant::now(), |root| {
        storage::migrate(&mut db, root, &mut backup)
    })?;
    session.access(&epoch, Instant::now(), |root| storage::verify(&db, root))?;
    session.lock();
    if session.access(&epoch, Instant::now(), |_| Ok(())).is_ok() {
        return Err(Denied);
    }
    history.record(id, audit::Outcome::Denied)?;
    if history.count()? != 2 {
        return Err(Denied);
    }
    println!("synthetic provider and migration checks passed");
    #[cfg(apb_hosted)]
    native::probe()?;
    Ok(())
}
