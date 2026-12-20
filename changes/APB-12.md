# APB-12 · M1 synthetic exit review

**Decision pending.** The owner approved APB-9 through APB-11 for synthetic use with the listed gaps. The owner selected seven days for audit retention. Review the full and smoke evidence on one M1 candidate before deciding whether to advance. No M1A work, release, signing, live agent or real data is authorized here.

| Requirement | Evidence | Scope and residual risks |
|---|---|---|
| FR-001 | [Owner tests](../crates/vault/src/owner_tests.rs), [session expiry](../crates/vault/src/session.rs), [APB-10](APB-10.md) | Wrong password, replaced store, idle boundary, explicit lock and interrupted commit. Windows Server exercises DPAPI and an injected session change. Actual lock and suspend delivery remain unverified. |
| FR-002 | [Authenticated CRUD and reopening](../crates/vault/src/tests.rs), [APB-11](APB-11.md) | Synthetic edits only. Scripted Windows controls check cancel and relock. No free-form native input or persistent desktop owner enrollment. |
| FR-012 | [Audit](../crates/vault/src/audit.rs), [retention decision](../docs/adr/014-m0-leakage.md) | Only generated identifiers, time and bounded outcome metadata. The fixed verifier records a completed write and a denied access. File tests check expiry one millisecond before and at the cutoff, after restart and on insertion. Logical deletion only. |
| FR-014 / NFR-07 | [Desktop tests](../apps/desktop/src/App.test.tsx), [accessibility limits](APB-52.md) | Seven sections, fixed live status, zero pending, no approval controls. Keyboard automation cannot establish native speech, manual high contrast or trusted text entry. |
| NFR-01 | [File and subprocess scans](../crates/vault/src/tests.rs), [channel controls](../tests/security/test.mjs) | Scan test databases, journals, WAL, temporary directory, backup and child output for raw, case, reverse, hex, percent and UTF-16LE forms. Windows excludes shared-memory lock bytes 120–127. Fixture channels also exercise Base64 variants, separated and Unicode-escaped text. Notification, crash report and announcement seeds test detection only. No system notification archive or OS dump was collected. |
| NFR-02 | [Approved provider and format](APB-9.md), [ADR-002](../docs/adr/002-vault.md) | Retain the reviewed synthetic suite and 64 MiB profile. Authenticated records, index checks and tamper tests remain in force. Audit has a separate schema. Whole-snapshot rollback and metadata modification remain possible. |
| NFR-04 | [Process termination test](../crates/vault/src/tests.rs) | Child receives encrypted database and sealed next index only, exits before or after a deletion commit without acknowledging it. Parent authenticates the expected generation without replay. This does not test power loss or OS store recovery. |

## Prior platform evidence and exceptions

- [Windows](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50548672659/job/155972542608) verified the synthetic owner path and keyboard smoke. The first fleet packet lacked hosted coverage. Supplemental QA verified the hosted step and linked the same tree. [Earlier Windows network failure](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50520222473/job/155883696181) remains open under FR-016 despite later clean launches.
- [macOS](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50548672659/job/155972542319) checked AppKit navigation. Private entitled Keychain and real screen lock remain unavailable.
- [Ubuntu](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50548672659/job/155972542536) checked X11 keyboard and AT-SPI headings. Both display runs observed private bus peer loss. No verified Secret Service or actual desktop lock.
- Review current candidate job links in the APB-12 draft and Lyra session separately from the earlier evidence. Preserve failures with their revisions. Roll back the verifier and its tests together without changing existing vault data.
