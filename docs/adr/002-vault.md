# ADR-002 — Authenticated local vault

## Status, date and owner

The repository owner approved the synthetic M1 design on 2026-12-19 after review of APB-53 at `d3ada44` on M0 baseline `157108e`. See [provider scope](002-providers.md), [platform conditions](006-platform-keys.md) and APB-53 review addendum 1. This decision covers design and provider review only.

## Context and affected requirements

[M1.1](../IMPLEMENTATION.md#m1--vault-and-owner-ui) needs synthetic records that survive restart and reject substitution, corruption and partial updates. See the [planned checks](../../changes/APB-53.md) for FR-001, FR-002, FR-018, FR-034, FR-035 and NFR-01, NFR-02, NFR-04. Assume hostile storage, including SQLite headers, journals and old snapshots. Only the trusted vault component handles unwrapped keys.

## Options, decision and rationale

Propose record encryption before SQLite. Disk encryption alone leaves unlocked database copies exposed. Whole-database encryption alone does not establish which record and version the owner requested. A single encrypted file would simplify atomic replacement but rewrite every field on each edit. For a bounded synthetic vault, accept rewriting a small encrypted index on each change to detect missing and replayed rows.

### Proposed v1 key boundaries

1. Generate a 256-bit vault master key from the OS CSPRNG. Use [Argon2id v1.3](https://www.rfc-editor.org/rfc/rfc9106.html#section-4) with a fresh 16-byte random salt and approved parameters to derive a 32-byte password wrapping key. Use it once to seal the master key. Keep this envelope in the explicitly enrolled OS store or under user-scoped OS protection as in [ADR-006](006-platform-keys.md). Require both the store and the owner password. Never save the password, a separate verifier or an alternate local copy of this envelope.
2. Use the master key only as input to library [HKDF-SHA-256](https://www.rfc-editor.org/rfc/rfc5869.html). For each index write derive a 32-byte index key with fresh 32-byte random salt and canonical info binding suite, vault ID, master key ID, index purpose and snapshot generation. Use this key once to seal the index, including the record keys. No audit, export or transport key shares this purpose.
3. Generate an independent random 256-bit data key and opaque key ID for every record write, including updates. Seal only that record with it. Keep the key exclusively inside the encrypted index at rest. The index maps each opaque record ID to its expected key ID, data key, record generation, schema and type. Keep labels, classification, owner timestamps and field contents inside the encrypted record.
4. Use library [AES-256-GCM](https://csrc.nist.gov/pubs/sp/800/38/d/final) with full 128-bit tags and fresh 96-bit OS-random nonces for all three seals. A key has one encryption use, including failed attempts. Discard attempted keys and nonces on abort. Retry with fresh inputs, including a new salt for a new wrap or index. Never derive uniqueness from a database counter alone. Stop on entropy failure, detected repetition or exhaustion. Random independence is an assumption to verify, not a guarantee across cloned or compromised hosts.

### Authenticated format and reads

Use one allowlisted suite identifier covering every algorithm and parameter encoding above. Use fixed-width binary fields in a specified order, unsigned big-endian integers, fixed-size opaque IDs and explicit bounded lengths. Freeze byte layouts and golden examples before implementation. Reject duplicate, missing, trailing or noncanonical fields, oversized input, unexpected purpose, unsupported schema, unknown or retired suite and out-of-policy KDF parameters before expensive work. Never probe other suites after failure.

| Object | Associated data in addition to format version, suite, vault ID, purpose, key ID, generation, nonce and ciphertext length |
|---|---|
| Master wrap | Store binding ID, master key ID, KDF variant, version, salt, memory, passes and lanes |
| Index | Master key ID, derivation salt and database schema version |
| Record | Opaque record ID, record schema and type from the authenticated index |

Bind the expected vault to the owner's enrolled store item independently of the database. Authenticate the wrap and index before trusting the row set. Require exact membership and unique IDs. Reconstruct record context from the verified index and requested ID, compare any repeated headers, verify the tag and validate the decrypted schema before use. Authenticate all rows before declaring a successful reopen. On failure release no field, wipe buffers, close access and return a fixed failure. SQLite sees only opaque locators, public envelope framing and ciphertext. Keep the type inside the encrypted index rather than duplicating it in cleartext.

### APB-9 synthetic format

Freeze format and suite at 1. Numbers are unsigned big-endian. IDs are 16 random bytes. Each sealed blob starts with format u8, suite u8, purpose u8 (1 wrap, 2 index, 3 record), vault ID, key ID, generation u64, nonce (12 bytes) and ciphertext length u32 including the tag. Authenticate the entire header plus the following context reconstructed from trusted expectations.

- Wrap uses generation 1, wrapping key ID and context of binding ID, master ID, Argon2id variant 2 and version 19 (one byte each), salt and memory KiB, passes, lanes (three u32). Plaintext is the 32-byte master. Enrollment identifiers and salt belong to the OS item, outside SQLite.
- Index uses a new key ID and prefix of 32 salt bytes and database schema u8 (1 or 2). Append master ID and prefix to its header for authentication. HKDF info is the first 43 header bytes through generation followed by the master ID. Index plaintext is count u32 then strictly ascending entries of record ID, data key ID, generation u64, type u8 and 32 key bytes. Cap at 1,024 entries and 74,756 plaintext bytes.
- Record context is record ID, schema and type (both u8). Only synthetic text type 1 is admitted. Schema 1 holds bounded synthetic ASCII bytes, schema 2 prepends their exact u32 length. Limit text to 1–4096 bytes. Migration upgrades 1 to 2 only. No runtime profile or user store is enabled here.

Golden framing uses all-zero test IDs and nonce, purpose 1, generation 1 and 48 ciphertext bytes. Expect 59 header bytes, starting 01 01 01, with 01 at offset 42 and 30 hex at offset 58, all other bytes zero. Require AES-256-GCM zero-key empty-message tag, RFC 5869 A.1 and RFC 9106 §5.3 before benchmarking. Cap KDF workspace at 64 MiB, four lanes and three passes per trial, one trial at a time, 1 s p95 target. Skip the 2 GiB profile before allocation. Use these limits only in synthetic verification. Do not infer native availability from a provider result.

### Writes, migration and recovery

Serialize writes. Inside a transaction check the live lock epoch, expected snapshot and record version. Start generations at one, increment the snapshot per change and the record generation per edit. Reject stale versions and overflow. Delete the row and its index entry together, never recycle an ID and invalidate stale references. Check the epoch again at the commit boundary under the lock barrier. An uncertain commit requires a fresh authenticated open before another action.

For an explicitly approved schema migration, authenticate the source first. Make and verify a consistent encrypted snapshot including committed WAL content using SQLite's [backup API](https://www.sqlite.org/backup.html). Keep the old store item available. Stage replacement rows and index inside one [SQLite transaction](https://www.sqlite.org/atomiccommit.html) with durable synchronization, fresh keys and nonces. Check all tags, membership and counts before atomic activation. Reopen and verify before retiring the prior snapshot. Do not change the OS item in this transaction. Defer cross-store rotation to a separate recovery design.

On interruption, let SQLite recover its journals, then verify the active generation. If ambiguous or invalid, stay locked and preserve both candidates for explicit owner recovery. Never auto-select an older generation, delete sidecars, overwrite a damaged vault or silently initialize a new one. Test an owner-directed restore to a separate location before migration. No plaintext staging.

## Security consequences and residual risks

Possession of the password envelope permits offline guesses. A weak password remains weak. Compromised same-user processes, memory copies, paging and dumps remain risks. Row count, size and change timing can leak. Replacing an entire vault with an older valid snapshot can evade detection without an independent trusted checkpoint. Deletion cannot erase earlier backups or journals reliably.

## Verification, platform gaps and review

Benchmark independently on Windows 11 x64, macOS current and prior on Apple Silicon and supported Intel, and Ubuntu 24.04 x64. Use disposable native runners and synthetic inputs. Record OS build, CPU, RAM, resource cap, toolchain, optimized build, provider version and enabled features. Compare the [RFC 9106 §4](https://www.rfc-editor.org/rfc/rfc9106.html#section-4) profiles of 64 MiB with three passes and 2 GiB with one pass, both with four lanes, 16-byte salt and 32-byte output. Skip and record any profile exceeding the runner budget before allocation. Lanes do not establish thread count.

Run one derivation at a time. Record cold time, then two warmups and 20 timed trials per profile with fresh salts. Report median, p95, peak working set, allocation failures and cancellation behavior. Verify reference vectors first. Propose a one-second warm p95 target for review. Select only measured tuples meeting the approved security floor and resource ceiling. Bound all parameters by an explicit allowlist before allocation. If none qualify, block setup on that target. Never recalibrate during unlock or weaken a stored profile automatically. See [APB-9 measurements](../../changes/APB-9.md) and the linked native jobs for synthetic results.

Require explicit acknowledgement of permanent loss risk before enrollment. After recovery open only the authenticated active state matching the enrollment. Never choose by generation or timestamp. Ambiguity requires explicit owner selection of a verified snapshot in a separate location, preserving the original. M1 has no restoration UI or cross-store rotation. Accept undetectable whole-snapshot rollback only for synthetic work. Keep no separate key history. Earlier snapshots and journals may still contain deleted records and their keys.

Before storage implementation resolve canonical widths, vectors, index and record limits and benchmark resource ceilings. Runtime parameters require per-platform measurements. Changes to the reviewed design or provider scope reopen review. APB-9 may use an isolated synthetic store double in tests only. Prove exclusion from normal builds, with no runtime selector, fallback or user store access. Repeat missing, replaced, denied, timeout and lock race cases on real stores in APB-10.

## APB-14 · Suite registry contract v1

Proposed for synthetic review. The [registry](../../crates/vault/src/crypto.rs) is closed. The trusted operation selects one row. No database value, caller, configuration or agent selects an algorithm. An allowed prefix is only a framing check. Authenticate the complete expected header and context before accepting plaintext.

| Use | Format, suite, purpose bytes | Version and key rule |
|---|---|---|
| Master wrap | 1, 1, 1 | Generation 1 only. Enrolled binding and approved Argon2id profile. |
| Vault index | 1, 1, 2 | Positive snapshot generation. Derive from the bound root with fresh salt for every write. Only schemas 1 and 2. |
| Synthetic record | 1, 1, 3 | Positive generation bounded by snapshot. Restore the expected key ID and generation from the authenticated index. Rotate both on edit. |
| Backup and file envelopes | None | Disabled for every version. No reader, writer, agent API or automatic conversion. The existing migration safety copy preserves the vault format. |

Suite 1 retains the M1 algorithms and byte layout above. The key ID and generation together identify the expected key version. Format or suite zero is disabled. All unlisted triples, including future versions, are unknown and denied. Never try a weaker algorithm or reinterpret a purpose. An incompatible input leaves the source intact. Adding a suite requires explicit review of a separate migration, rollback and restore procedure. No new schema migration is introduced.

A fresh SealKey is consumed by value before encryption, even on a mismatched header or failure. Only a read handle survives success. A restored record cannot construct a sealing key from its stored bytes. Handles bind vault ID, key ID, generation and purpose and use zeroizing material. Only the trusted index writer needs the record key bytes. This does not detect rollback of an entire authenticated snapshot.

APB-15 and APB-16 must treat the [ADR-011](011-provider-review.md) fixture profiles as separate purposes with no vault key access. Require TLS 1.3 with X25519MLKEM768 and authenticated peers for the agreement fixture, and pure ML-DSA-65 under its own test key and context for the signature fixture. Absence, substitution or an unknown version denies the operation. Neither profile adds a vault suite or permits negotiation to lower the minimum. Keep production transport, signing, file storage and backup disabled.

## Rollback

Withdraw the proposal by reverting the documentation. If a later prototype fails validation, disable writes, retain encrypted evidence and the corresponding OS item, and restore only an authenticated, policy-compatible snapshot with owner consent. Never downgrade the reader to bypass policy.
