# APB-9 — Synthetic vault verification

The [vault executable](../crates/vault/src/main.rs) runs fixed synthetic verification without arguments, credentials or access to user stores. It checks published vectors, measures a bounded Argon2id profile and migrates an in-memory SQLite vault. The [native lane](../scripts/native-check.mjs) builds and runs it and the [file tests](../crates/vault/src/tests.rs). No owner entry, unlock control, data import or real-use profile is available. The desktop remains offline by design with FR-016 open.

## Review boundary

Follow [ADR-002](../docs/adr/002-vault.md), [ADR-006](../docs/adr/006-platform-keys.md) and APB-53 addendum 1. The synthetic probe generates a one-use binding and password in memory. Only the test module opens file-backed databases, in a fresh synthetic directory with fixed names and no URI option. Normal builds exclude that module via `cfg(test)`. No runtime test store, provider switch or fallback. APB-10 must check real store identity, lock races, missing and replaced items, denial and timeout separately.

| Requirements | Evidence and limits |
|---|---|
| FR-001, FR-002 | Reopen after edits, require the correct binding and password, deny stale updates, malformed input and accidental reinitialization. OS lock, owner CRUD and deletion remain APB-10. |
| FR-034, NFR-02 | Reject changes to version, suite, purpose, IDs, generations, salt, nonce, length and tags. Reject swapped, missing, replayed and truncated rows. Check schema membership and authenticate every record before successful reopen. |
| FR-035 | Match GCM, HKDF and Argon2id reference vectors and header bytes. Check fresh key, key ID, salt and nonce across an edit. This exercises randomness without proving global uniqueness. |
| NFR-01 | Inspect the database, journal, WAL and backup with generated markers and master-key bytes after edits, during migration, after rollback and after reopen. Windows shared memory inspection excludes only [reserved lock bytes 120–127](https://www.sqlite.org/walformat.html). Other read failures fail the test. Transformed artifacts and UI channels remain APB-12. |
| FR-034, NFR-04 | Roll back a staged schema upgrade by interrupting the transaction before commit in DELETE and WAL modes. Authenticate the unchanged source on restart. Verify migrated data and the backup on separate connections. This covers transaction interruption, not physical power loss or undetectable rollback of a complete snapshot. |

## Provider review on 2026-12-19

The [approved pins](../docs/adr/002-providers.md) resolve in [Cargo.lock](../Cargo.lock) with SHA-256 `4fbfef2fd3291f28d1d5e1cd890d170cacd2a4fb85461664e1d876d4d4ec8da2`. The vault adds 25 public crates. Its lockfile dependency closure includes 49 public versions including optional and target-specific entries. The application retains smallvec 1.16.6 and the existing serde_core, serde_derive, proc-macro2, quote, syn and unicode-ident graph. The comparison alone used smallvec 1.16.7. The selected graph excludes ring. Retain applicable MIT notices and Apache-2.0 license and notice files for any future distribution. SQLite itself is in the public domain.

Matched the 49 archives to registry and lock checksums and checked member safety, manifests, repository and publisher metadata, licenses, build paths and source patterns. See [license inventory](../scripts/dependency-review.json). No yanked versions or unexplained download, persistence or credential access found. Registry trusted publishing where available is origin evidence. No independent signature verification or comprehensive audit. The pre-build OSV check returned no matches across 728 public versions including development dependencies and pnpm.

The selected features enable AES and GHASH clearing and Argon2 caller-owned zeroizing scratch. HKDF, HMAC, hash internals, compiler copies and OS paging preclude a complete erasure claim. The [build configuration](../.cargo/config.toml) forces bundled SQLite, disables extension loading and caps SQLite value and SQL lengths. Check linked 3.55.0 and compile options on every connection. Reject unexpected schema objects and disable trusted schema, views and triggers. Review compiler and linker overrides on each host. Keep source, licensing and advisory checks current when inputs change.

## Synthetic measurements

Optimized builds run one derivation at a time with 65,536 KiB, three passes, four lanes, fresh 16-byte salts and 32-byte outputs. The 64 MiB workspace ceiling excludes the 2 GiB profile before allocation. The cold column and cold_us metric mean the first full-size derivation after small vectors. Discard two warmups, then use 20 trials. The p95 describes this sample only. The [probe](../scripts/native-vault.ps1) bounds process time to 120 seconds. Peak memory includes runtime overhead. The 1 s p95 target is provisional. No operating system is enabled for owner data.

| Target | Cold / median / p95 in ms | Peak bytes | Evidence |
|---|---|---|---|
| Windows 11 Pro 10.0.26300 x64, Core Ultra 9 275HX | 93.240 / 87.037 / 89.918 | 73,900,032 sampled | Rust 1.96.0, MSVC 14.44.35207, local synthetic run. Six tests passed after accounting for Windows SHM locking. |
| Ubuntu 24.04.5 x64, Xeon Silver 4114 (VM 1) | 372.480 / 429.513 / 446.628 | Unattributed | Rust 1.99.1, six tests and probe passed on the worker. The aggregate child peak of 446,640,128 bytes may include build work. |
| Ubuntu 24.04.5 x64, Xeon Silver 4114 (VM 2) | 245.527 / 238.686 / 244.773 | 70,070,272 | Rust 1.99.1, probe only, `wait4` on the specific process. |
| macOS 15.8.3 24H241, x64 Intel i7-8700B, 14 GiB | 142.953 / 128.803 / 150.797 | 69,206,016 | [Rust 1.100.1, Clang 17, six tests and probe](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50512896610/job/155860911637) |
| macOS 15.8.3 24H241, arm64 Apple M1 VM, 7 GiB | 120.712 / 150.020 / 180.583 | 70,680,576 | [Rust 1.100.1, Clang 17, six tests and probe](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50512896610/job/155860911745) |
| macOS 26.7.3 25G342, arm64 Apple M1 VM, 7 GiB | 189.926 / 179.877 / 207.331 | 70,500,352 | [Rust 1.100.1, Clang 21, six tests and probe](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50512896610/job/155860911640) |
| macOS 26.7.3 25G342, x64 Intel i7-8700B, 14 GiB | 162.988 / 142.091 / 161.461 | 69,197,824 | [Rust 1.100.1, Clang 21, six tests and probe](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50512896610/job/155860911692) |
| macOS 27.0.1 26A434, arm64 Apple M1 VM, 7 GiB | 202.996 / 169.288 / 200.548 | 70,631,424 | [Rust 1.100.1, Clang 21, six tests and probe](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50512896610/job/155860911655) |

The five Mac samples used the same source tree as draft head 532cadc. The Mac peaks are per-child resident bytes from `wait4`. No allocation failures or timeouts occurred in those trials. Only the macOS 15 arm64 job also exercised the desktop and AppKit keyboard navigation.

The initial Windows QA probe required an unavailable PowerShell version. The updated Windows command passed locally. The first Linux request failed in preparation with a connection reset before any test. The two successful worker samples used different VMs. Neither the workstation nor the VMs establish general hardware targets. Allocation failure, cancellation during derivation and manual platform review remain unmeasured.

Roll back by withdrawing the verification executable, its dependencies and lane steps together. Preserve any authenticated encrypted snapshots on failure. No desktop database migration or key-store change is involved.
