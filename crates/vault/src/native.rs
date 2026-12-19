use crate::crypto::{random, Envelope};
use crate::owner::Owner;
use crate::session::Session;
use crate::storage::{
    self,
    changes::{Change, Field},
};
use crate::{Denied, Result};
use rusqlite::Connection;
use std::sync::{Arc, Mutex, OnceLock};
use zeroize::Zeroizing;

static EVENTS: OnceLock<Arc<Mutex<Session>>> = OnceLock::new();

extern "C" {
    fn apb_start(lock: extern "C" fn()) -> i32;
    fn apb_form(page: i32, action: i32) -> i32;
    fn apb_put(data: *const u8, len: usize) -> i32;
    fn apb_get(data: *mut u8, len: usize) -> i32;
    fn apb_remove() -> i32;
    fn apb_stop();
}

extern "C" fn invalidate() {
    if let Some(state) = EVENTS.get() {
        state.lock().unwrap_or_else(|e| e.into_inner()).lock();
    }
}

fn read() -> Result<Zeroizing<Vec<u8>>> {
    let mut bytes = Zeroizing::new(vec![0; 169]);
    if unsafe { apb_get(bytes.as_mut_ptr(), bytes.len()) } != 1 {
        return Err(Denied);
    }
    Ok(bytes)
}

struct Guard;
impl Drop for Guard {
    fn drop(&mut self) {
        unsafe { apb_stop() };
    }
}

#[repr(i32)]
enum Page {
    Setup,
    Locked,
    Empty,
    Add,
    Record,
    Edit,
    Delete,
}

#[derive(Clone, Copy, PartialEq)]
#[repr(i32)]
enum Action {
    Primary = 1,
    Secondary,
    SessionLock,
}

fn select(page: Page, action: Action) -> Result<()> {
    if unsafe { apb_form(page as i32, action as i32) } != action as i32 {
        return Err(Denied);
    }
    Ok(())
}

fn field(value: &[u8]) -> Field<'_> {
    Field {
        kind: 1,
        class: "synthetic",
        label: "Example",
        value,
    }
}

pub fn probe() -> Result<()> {
    if std::env::var("GITHUB_ACTIONS").as_deref() != Ok("true")
        || std::env::var("RUNNER_ENVIRONMENT").as_deref() != Ok("github-hosted")
    {
        return Err(Denied);
    }
    let _cleanup = Guard;
    let password = Zeroizing::new(random::<32>()?);
    let item = Envelope::create(random()?, &password[..])?;
    let owner = Owner::new(&item, &read)?;
    EVENTS.set(owner.events()).map_err(|_| Denied)?;
    let mut db = Connection::open_in_memory()?;
    let status = unsafe { apb_start(invalidate) };
    if status == 0 {
        let bytes = item.encode();
        if unsafe { apb_put(bytes.as_ptr(), bytes.len()) } != 0
            || read().is_ok()
            || owner.unlock(&db, &password[..]).is_ok()
        {
            return Err(Denied);
        }
        println!("native store unavailable, unlock denied");
        return Ok(());
    }
    if status != 1 || read().is_ok() {
        return Err(Denied);
    }
    use Action::{Primary, Secondary, SessionLock};
    select(Page::Setup, Primary)?;
    let bytes = item.encode();
    if unsafe { apb_put(bytes.as_ptr(), bytes.len()) } != 1 || read()? != bytes {
        return Err(Denied);
    }
    drop(bytes);
    let binding = item.binding;
    drop(item);
    let enrolled = Envelope::decode(&read()?)?;
    storage::initialize(&mut db, &enrolled.unlock(binding, &password[..])?, 2)?;
    drop(enrolled);
    if owner.unlock(&db, &random::<32>()?).is_ok() {
        return Err(Denied);
    }
    select(Page::Locked, Primary)?;
    let initial = owner.unlock(&db, &password[..])?;
    if !owner.list(&db, &initial)?.records.is_empty() {
        return Err(Denied);
    }
    select(Page::Empty, Secondary)?;
    owner.lock();
    if owner.list(&db, &initial).is_ok() {
        return Err(Denied);
    }
    select(Page::Locked, Primary)?;
    let idle = owner.unlock(&db, &password[..])?;
    select(Page::Empty, Primary)?;
    owner
        .events()
        .lock()
        .map_err(|_| Denied)?
        .expire(std::time::Instant::now() + std::time::Duration::from_secs(300));
    if owner.list(&db, &idle).is_ok() {
        return Err(Denied);
    }
    select(Page::Locked, Primary)?;
    let epoch = owner.unlock(&db, &password[..])?;
    let empty = owner.list(&db, &epoch)?;
    if !empty.records.is_empty() || empty.generation != 1 {
        return Err(Denied);
    }
    select(Page::Empty, Primary)?;
    select(Page::Add, Secondary)?;
    if owner.list(&db, &epoch)?.generation != empty.generation {
        return Err(Denied);
    }
    select(Page::Empty, Primary)?;
    select(Page::Add, Primary)?;
    let first = owner.change(
        &mut db,
        &epoch,
        empty.generation,
        Change::Add(field(b"SYNTHETIC-FIRST")),
    )?;
    let reference = *first.records.first().ok_or(Denied)?;
    select(Page::Record, Primary)?;
    select(Page::Edit, Secondary)?;
    if owner.list(&db, &epoch)?.generation != first.generation {
        return Err(Denied);
    }
    select(Page::Record, Primary)?;
    select(Page::Edit, Primary)?;
    let edited = owner.change(
        &mut db,
        &epoch,
        first.generation,
        Change::Edit(reference, field(b"SYNTHETIC-SECOND")),
    )?;
    select(Page::Record, Primary)?;
    select(Page::Edit, SessionLock)?;
    if edited.records.len() != 1
        || edited.records[0].version != 2
        || owner.list(&db, &epoch).is_ok()
    {
        return Err(Denied);
    }
    select(Page::Locked, Primary)?;
    let fresh = owner.unlock(&db, &password[..])?;
    if owner.list(&db, &fresh)?.records != edited.records || owner.list(&db, &epoch).is_ok() {
        return Err(Denied);
    }
    select(Page::Record, Secondary)?;
    select(Page::Delete, Secondary)?;
    if owner.list(&db, &fresh)?.generation != edited.generation {
        return Err(Denied);
    }
    select(Page::Record, Secondary)?;
    select(Page::Delete, Primary)?;
    let result = owner.change(
        &mut db,
        &fresh,
        edited.generation,
        Change::Delete(edited.records[0]),
    )?;
    if !result.records.is_empty()
        || unsafe { apb_remove() } != 1
        || read().is_ok()
        || owner.list(&db, &fresh).is_ok()
        || owner.unlock(&db, &password[..]).is_ok()
    {
        return Err(Denied);
    }
    println!("native synthetic store readback, CRUD, injected lock, password and missing-item denial passed");
    println!("native form focus, Space, cancel, explicit lock, controlled expiry and interrupted edit passed");
    Ok(())
}
