# APB-10 — Synthetic owner session review

This is a verification build. The preview has no owner command, read-value endpoint or real credential path. [ADR-006](../docs/adr/006-platform-keys.md) defines the owner and platform requirements. [ADR-002](../docs/adr/002-vault.md) defines the approved synthetic format. The owner authorized only disposable hosted items and cleanup of newly created test items.

| Requirement | Evidence to inspect | Remaining boundary |
|---|---|---|
| FR-001 | [Session](../crates/vault/src/session.rs) rejects stale unlock completions and checks monotonic expiry at admission. The watchdog also drops the root when idle. | Injected session events do not establish delivery during real screen lock or sleep. |
| FR-002 | [Owner operations](../crates/vault/src/owner.rs) and [storage](../crates/vault/src/storage.rs) authenticate each snapshot, generate opaque IDs, advance versions and delete the row and index entry together. Reads return references and versions only. | Only synthetic text is accepted. No UI, agent IPC or caller-supplied authority. The owner form belongs to APB-11. |
| FR-018 | [Windows](../scripts/native-owner-windows.c) uses user DPAPI, a new owner-only temporary file and a WTS window in the disposable runner. [macOS](../scripts/native-owner-macos.m) checks Keychain denial. [Ubuntu](../scripts/native-owner-linux.py) checks an isolated bus without activating services. | No private signed Mac group, authenticated Linux store or actual workstation lock on hosted runners. Unavailable configurations remain disabled. |
| NFR-04 | [Negative cases](../crates/vault/src/owner_tests.rs) cover wrong password, missing or replaced store, stale references and a lock between staging and commit. A failed commit locks the session. | Real process death during commit and cross-process enrollment recovery remain unverified. No automatic retry. |

The native Windows relink is separate from normal builds. Only the hosted test creates an OS-protected item. Its file is held exclusively with delete-on-close. No permanent installation, signing, system policy change or service startup is part of this ticket. Same-user compromise, paging, input capture and platform event loss remain risks. The Windows Server runner cannot establish Windows 11 support. FR-016 stays open, including the post-merge preview drop investigated in APB-82.

The [restart check](../crates/vault/src/tests.rs) closes and reopens the synthetic database, rejects the old session, reconciles the generation after add and delete, and scans disk for canaries. The five-second store budget rejects late replies when they return. It cannot interrupt a blocked OS call. Ubuntu observes a private peer disconnect on the isolated bus. This checks signal delivery only. macOS invokes local handlers directly. Neither platform enables native unlock.

Roll back by reverting the verification paths and their CI invocations together. Do not migrate, remove or reset an existing vault.
