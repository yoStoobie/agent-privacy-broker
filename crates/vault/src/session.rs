use crate::{crypto::Root, Denied, Result};
use std::sync::Arc;
use std::time::{Duration, Instant};

const IDLE: Duration = Duration::from_secs(300);

#[derive(Clone)]
pub struct Epoch(Arc<()>);

enum State {
    Locked,
    Pending(Epoch),
    Open(Epoch, Root, Instant),
}

pub struct Session(State);

impl Session {
    pub fn new() -> Self {
        Self(State::Locked)
    }

    pub fn begin(&mut self) -> Epoch {
        let epoch = Epoch(Arc::new(()));
        self.0 = State::Pending(epoch.clone());
        epoch
    }

    pub fn lock(&mut self) {
        self.0 = State::Locked;
    }

    pub fn finish(&mut self, epoch: &Epoch, reply: Result<Root>, now: Instant) -> Result<()> {
        if !matches!(&self.0, State::Pending(current) if Arc::ptr_eq(&current.0, &epoch.0)) {
            return Err(Denied);
        }
        self.lock();
        self.0 = State::Open(epoch.clone(), reply?, now);
        Ok(())
    }

    pub fn expire(&mut self, now: Instant) {
        if matches!(&self.0, State::Open(_, _, last) if now.checked_duration_since(*last).is_none_or(|age| age >= IDLE))
        {
            self.lock();
        }
    }

    fn check(&mut self, epoch: &Epoch, now: Instant) -> Result<(&Root, &mut Instant)> {
        self.expire(now);
        match &mut self.0 {
            State::Open(current, root, last) if Arc::ptr_eq(&current.0, &epoch.0) => {
                Ok((root, last))
            }
            _ => Err(Denied),
        }
    }

    pub fn owner_activity(&mut self, epoch: &Epoch, now: Instant) -> Result<()> {
        let (_, last) = self.check(epoch, now)?;
        *last = now;
        Ok(())
    }

    pub fn access<T>(
        &mut self,
        epoch: &Epoch,
        now: Instant,
        operation: impl FnOnce(&Root) -> Result<T>,
    ) -> Result<T> {
        let (root, _) = self.check(epoch, now)?;
        operation(root)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto::{fresh_key, random};

    fn reply() -> Result<Root> {
        Ok(Root {
            vault: random()?,
            id: random()?,
            key: fresh_key()?,
        })
    }

    #[test]
    fn only_owner_activity_before_expiry_extends_access() -> Result<()> {
        let start = Instant::now();
        let at = |seconds| start + Duration::from_secs(seconds);
        for seconds in [300, 301] {
            let mut session = Session::new();
            let epoch = session.begin();
            session.finish(&epoch, reply(), start)?;
            session.access(&epoch, at(299), |_| Ok(()))?;
            assert!(session.owner_activity(&epoch, at(seconds)).is_err());
            assert!(matches!(session.0, State::Locked));
        }
        let mut session = Session::new();
        let epoch = session.begin();
        session.finish(&epoch, reply(), start)?;
        session.owner_activity(&epoch, at(299))?;
        session.access(&epoch, at(598), |_| Ok(()))?;
        assert!(session.access(&epoch, at(599), |_| Ok(())).is_err());
        assert!(matches!(session.0, State::Locked));
        Ok(())
    }

    #[test]
    fn lock_and_restart_reject_late_replies_and_old_access() -> Result<()> {
        let now = Instant::now();
        let mut session = Session::new();
        let old = session.begin();
        assert!(session.access(&old, now, |_| Ok(())).is_err());
        session.lock();
        assert!(session.finish(&old, reply(), now).is_err());
        let pending = session.begin();
        let current = session.begin();
        assert!(session.finish(&pending, reply(), now).is_err());
        session.finish(&current, reply(), now)?;
        assert!(session.finish(&current, reply(), now).is_err());
        assert!(session.owner_activity(&old, now).is_err());
        session.access(&current, now, |_| Ok(()))?;
        session.lock();
        assert!(session.access(&current, now, |_| Ok(())).is_err());
        let next = session.begin();
        session.finish(&next, reply(), now)?;
        assert!(session.access(&current, now, |_| Ok(())).is_err());
        let mut restarted = Session::new();
        assert!(restarted.access(&next, now, |_| Ok(())).is_err());
        let attempt = restarted.begin();
        assert!(restarted.finish(&next, reply(), now).is_err());
        assert!(restarted.finish(&attempt, Err(Denied), now).is_err());
        assert!(restarted.finish(&attempt, reply(), now).is_err());
        assert!(matches!(restarted.0, State::Locked));
        Ok(())
    }
}
