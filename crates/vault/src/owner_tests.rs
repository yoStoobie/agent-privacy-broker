use super::*;
use crate::crypto::random;
use crate::storage::changes::Field;
use std::cell::Cell;

fn field() -> Field<'static> {
    Field {
        kind: 1,
        class: "synthetic",
        label: "Example",
        value: b"SYNTHETIC-ONLY",
    }
}

fn setup() -> Result<(Envelope, Zeroizing<[u8; 32]>, Connection)> {
    let password = Zeroizing::new(random::<32>()?);
    let item = Envelope::create(random()?, &password[..])?;
    let mut db = Connection::open_in_memory()?;
    storage::initialize(&mut db, &item.unlock(item.binding, &password[..])?, 2)?;
    Ok((item, password, db))
}

#[test]
fn authenticated_edits_and_deletion() -> Result<()> {
    let (item, password, mut db) = setup()?;
    let read = || Ok(item.encode());
    let owner = Owner::new(&item, &read)?;
    assert!(owner.unlock(&db, &random::<32>()?).is_err());
    let epoch = owner.unlock(&db, &password[..])?;
    let other = Owner::new(&item, &read)?;
    assert!(other.list(&db, &epoch).is_err());
    for bad in [
        Field { kind: 2, ..field() },
        Field {
            class: "unknown",
            ..field()
        },
        Field {
            label: "bad:label",
            ..field()
        },
        Field {
            value: b"SYNTHETIC-\0",
            ..field()
        },
        Field {
            value: b"SYNTHETIC-",
            ..field()
        },
        Field {
            value: b"invalid",
            ..field()
        },
    ] {
        assert!(owner.change(&mut db, &epoch, 1, Change::Add(bad)).is_err());
    }
    let first = owner.change(&mut db, &epoch, 1, Change::Add(field()))?;
    let original = first.records[0];
    assert_eq!(original.version, 1);
    assert!(owner
        .change(&mut db, &epoch, 1, Change::Delete(original))
        .is_err());
    let second = owner.change(
        &mut db,
        &epoch,
        first.generation,
        Change::Edit(original, field()),
    )?;
    assert_eq!(second.records[0].version, 2);
    assert!(owner
        .change(&mut db, &epoch, 3, Change::Delete(original))
        .is_err());
    owner.lock();
    let fresh = owner.unlock(&db, &password[..])?;
    assert!(owner
        .change(&mut db, &epoch, 3, Change::Delete(second.records[0]))
        .is_err());
    let deleted = owner.change(&mut db, &fresh, 3, Change::Delete(second.records[0]))?;
    assert!(deleted.records.is_empty());
    assert_eq!(deleted.generation, 4);
    assert!(owner
        .change(&mut db, &fresh, 4, Change::Edit(second.records[0], field()))
        .is_err());
    assert!(owner.list(&db, &fresh)?.records.is_empty());
    Ok(())
}

#[test]
fn lock_between_staging_and_commit_rolls_back() -> Result<()> {
    let (item, password, mut db) = setup()?;
    let pending = Cell::new(0);
    let signal = std::sync::OnceLock::<Arc<Mutex<Session>>>::new();
    let read = || {
        if pending.get() == 1 {
            let events = signal.get().ok_or(Denied)?.clone();
            thread::spawn(move || events.lock().unwrap().lock())
                .join()
                .map_err(|_| Denied)?;
        }
        pending.set(pending.get() + 1);
        Ok(item.encode())
    };
    let owner = Owner::new(&item, &read)?;
    pending.set(2);
    let epoch = owner.unlock(&db, &password[..])?;
    signal.set(owner.events()).map_err(|_| Denied)?;
    pending.set(0);
    assert!(owner
        .change(&mut db, &epoch, 1, Change::Add(field()))
        .is_err());
    assert_eq!(pending.get(), 2);
    assert!(owner.list(&db, &epoch).is_err());
    let fresh = owner.unlock(&db, &password[..])?;
    let result = owner.list(&db, &fresh)?;
    assert_eq!(result.generation, 1);
    assert!(result.records.is_empty());
    Ok(())
}

#[test]
fn missing_replaced_and_truncated_items_lock_the_session() -> Result<()> {
    let (item, password, db) = setup()?;
    let available = Cell::new(true);
    let read = || {
        if available.get() {
            Ok(item.encode())
        } else {
            Err(Denied)
        }
    };
    let owner = Owner::new(&item, &read)?;
    let epoch = owner.unlock(&db, &password[..])?;
    available.set(false);
    assert!(owner.list(&db, &epoch).is_err());
    available.set(true);
    assert!(owner.list(&db, &epoch).is_err());
    let replacement = Envelope::create(item.binding, &password[..])?;
    assert!(Owner::new(&item, &|| Ok(replacement.encode()))?
        .unlock(&db, &password[..])
        .is_err());
    let bytes = item.encode();
    for end in 0..bytes.len() {
        assert!(Envelope::decode(&bytes[..end]).is_err());
    }
    Ok(())
}
