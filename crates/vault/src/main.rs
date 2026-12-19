mod crypto;
mod storage;

use crypto::{password_key, random, Envelope};
use rusqlite::Connection;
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
    let root = item.unlock(binding, &password[..])?;
    let mut db = Connection::open_in_memory()?;
    storage::initialize(&mut db, &root, 1)?;
    let id = random()?;
    storage::write(&mut db, &root, 1, id, 0, b"SYNTHETIC-PROBE")?;
    let mut backup = Connection::open_in_memory()?;
    storage::migrate(&mut db, &root, &mut backup)?;
    storage::verify(&db, &root)?;
    println!("synthetic provider and migration checks passed");
    Ok(())
}
