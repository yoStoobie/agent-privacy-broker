# APB-14 · Synthetic vault policy review

[ADR-002 registry contract](../docs/adr/002-vault.md#apb-14--suite-registry-contract-v1) and [approved provider scope](../docs/adr/011-provider-review.md).

| Requirement | Verification |
|---|---|
| FR-034 | [Vault tests](../crates/vault/src/tests.rs) check frozen framing, authenticated wrap, index and record fields, purpose substitution, stale keys, truncation, trailing data and rejection of disabled and unknown versions without a write or migration. |
| FR-035 | [Provider vectors](../crates/vault/src/crypto.rs) cover AES-256-GCM, HKDF-SHA-256 and Argon2id. Record edits check key, nonce and index salt rotation. Ownership consumes sealing permission on every attempt. |
| NFR-02 | [Storage](../crates/vault/src/storage.rs) verifies the complete index and row set. Existing rollback, WAL recovery, process exit, leakage, lock and [interrupted owner edit](../crates/vault/src/owner_tests.rs) checks remain required. |
| NFR-13 | Preserve the M1 profile and M1A provider inventory. Reuse the APB-13 benchmark only for the unchanged isolated fixtures. Native vault checks remain separate. |

This narrows accidental cross-purpose use inside the vault. It adds no agent command, new provider, network path, backup operation or new on-disk format. Zeroizing buffers reduce residual key exposure without guaranteeing memory erasure. If compatibility fails, deny access and preserve the source for owner review. Roll back code only. No weaker reader or in-place rewrite.
