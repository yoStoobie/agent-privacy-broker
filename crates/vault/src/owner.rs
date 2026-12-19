use crate::crypto::{Envelope, Id};
use crate::session::{Epoch, Session};
use crate::storage::{
    self,
    changes::{self, Change, Snapshot},
};
use crate::{Denied, Result};
use rusqlite::{Connection, TransactionBehavior};
use sha2::{Digest, Sha256};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};
use zeroize::Zeroizing;

pub struct Owner<'a> {
    session: Arc<Mutex<Session>>,
    binding: Id,
    fingerprint: [u8; 32],
    read: &'a dyn Fn() -> Result<Zeroizing<Vec<u8>>>,
    stop: mpsc::Sender<()>,
    timer: Option<thread::JoinHandle<()>>,
}

impl Drop for Owner<'_> {
    fn drop(&mut self) {
        self.lock();
        let _ = self.stop.send(());
        if let Some(timer) = self.timer.take() {
            let _ = timer.join();
        }
    }
}

impl<'a> Owner<'a> {
    pub fn new(item: &Envelope, read: &'a dyn Fn() -> Result<Zeroizing<Vec<u8>>>) -> Result<Self> {
        let session = Arc::new(Mutex::new(Session::new()));
        let watch = Arc::clone(&session);
        let (stop, rx) = mpsc::channel();
        let timer = thread::Builder::new()
            .spawn(move || {
                while let Err(RecvTimeoutError::Timeout) =
                    rx.recv_timeout(Duration::from_millis(100))
                {
                    let mut state = match watch.lock() {
                        Ok(state) => state,
                        Err(poisoned) => {
                            poisoned.into_inner().lock();
                            return;
                        }
                    };
                    state.expire(Instant::now());
                }
            })
            .map_err(|_| Denied)?;
        Ok(Self {
            session,
            binding: item.binding,
            fingerprint: Sha256::digest(item.encode().as_slice()).into(),
            read,
            stop,
            timer: Some(timer),
        })
    }

    pub fn events(&self) -> Arc<Mutex<Session>> {
        Arc::clone(&self.session)
    }

    fn state(&self) -> Result<MutexGuard<'_, Session>> {
        self.session.lock().map_err(|_| Denied)
    }

    pub fn lock(&self) {
        self.session
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .lock();
    }

    fn item(&self) -> Result<Envelope> {
        let start = Instant::now();
        let bytes = (self.read)()?;
        if start.elapsed() >= Duration::from_secs(5)
            || bytes.len() != 169
            || <[u8; 32]>::from(Sha256::digest(bytes.as_slice())) != self.fingerprint
        {
            return Err(Denied);
        }
        Envelope::decode(&bytes)
    }

    pub fn unlock(&self, db: &Connection, password: &[u8]) -> Result<Epoch> {
        let epoch = self.state()?.begin();
        let reply = self.item().and_then(|item| {
            let root = item.unlock(self.binding, password)?;
            storage::verify(db, &root)?;
            self.item()?;
            Ok(root)
        });
        self.state()?.finish(&epoch, reply, Instant::now())?;
        Ok(epoch)
    }

    fn admit(&self, epoch: &Epoch) -> Result<MutexGuard<'_, Session>> {
        self.state()?.access(epoch, Instant::now(), |_| Ok(()))?;
        if self.item().is_err() {
            self.lock();
            return Err(Denied);
        }
        let mut guard = self.state()?;
        guard.access(epoch, Instant::now(), |_| Ok(()))?;
        Ok(guard)
    }

    pub fn list(&self, db: &Connection, epoch: &Epoch) -> Result<Snapshot> {
        let result = self
            .admit(epoch)?
            .access(epoch, Instant::now(), |root| changes::list(db, root))?;
        drop(self.admit(epoch)?);
        Ok(result)
    }

    pub fn change(
        &self,
        db: &mut Connection,
        epoch: &Epoch,
        snapshot: u64,
        change: Change<'_>,
    ) -> Result<Snapshot> {
        self.state()?.access(epoch, Instant::now(), |_| Ok(()))?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let result = self.admit(epoch)?.access(epoch, Instant::now(), |root| {
            changes::stage(&tx, root, snapshot, change)
        })?;
        let mut guard = self.admit(epoch)?;
        guard.owner_activity(epoch, Instant::now())?;
        if tx.commit().is_err() {
            guard.lock();
            return Err(Denied);
        }
        Ok(result)
    }
}

#[cfg(test)]
#[path = "owner_tests.rs"]
mod tests;
