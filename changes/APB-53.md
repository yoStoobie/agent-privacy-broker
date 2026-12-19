# APB-53 — M1 vault design review

Unreleased design only, based on approved M0 `157108e`. No runtime, dependency, permission, network or release change. The owner approved the design at `d3ada44` and aes-gcm 0.11.1 with the listed companions on 2026-12-19. The ADRs incorporate the conditions in Lyra addendum 1. The following checklist records the review scope.

1. Review [ADR-002](../docs/adr/002-vault.md) for the encrypted index, record binding, migration and KDF budget. Decide whether the loss of either the password or OS item may make a synthetic vault unrecoverable.
2. Review the [provider comparison](../docs/adr/002-providers.md). Name one AES candidate and the exact companion versions and features allowed for APB-9 review, or defer. No implicit provider choice.
3. Review [ADR-006](../docs/adr/006-platform-keys.md) for the native owner boundary, disabled configurations and lock behavior. Decide whether APB-9 may use a synthetic store double confined to tests while APB-10 collects native evidence.
4. Record the independent human decision, revision, limits and unresolved findings on APB-53 and link the outcome to APB-9. Hold integration until explicit approval. Any design or provider change requires renewed review.

## M1 verification map

These are planned checks against the [requirements](../docs/SRD.md) and [M1 sequence](../docs/IMPLEMENTATION.md#m1--vault-and-owner-ui). None establish runtime coverage today.

| Requirement | Responsible ticket and required evidence |
|---|---|
| FR-001 | APB-9 authenticates create and reopen. APB-10 starts locked, checks explicit lock, five-minute expiry, OS session changes and denial during concurrent edits. |
| FR-002 | APB-10 rejects non-owner requests, invalid schemas, stale writes and reuse of deleted IDs. APB-11 exercises synthetic create, edit, delete, cancel and draft clearing without exposing values. |
| FR-018 | APB-10 records per-platform enrollment, protected storage, reopen and denial for missing, inaccessible, replaced and locked items. No plaintext or password-only fallback. |
| FR-034 | APB-9 tampers with suite, schema, purpose, key ID and generation. Reject deprecated formats, substitutions, truncation and missing rows. Interrupt migration before and after activation and verify authenticated recovery. Files and exports remain outside M1. |
| FR-035 | APB-9 checks NIST GCM and RFC 9106 and 5869 vectors, fresh key and nonce use across retries, entropy failure, wrong password, bounded KDF inputs and separate native benchmark records. |
| NFR-01 | APB-9 scans database, rollback journal, WAL and temp after success, failure and reopen. APB-11 and APB-12 extend seeded raw and transformed canary controls to UI, accessibility output, notifications, agent-facing contracts, exceptions, logs, streams and harness crash artifacts. Retain only redacted outcomes. |
| NFR-02 | APB-9 fuzzes bounded headers and altered tags, swaps rows between vaults and verifies no partial output. APB-10 checks lock races. Grant binding remains later work. |
| NFR-04 | APB-10 exercises offline operation, unavailable services, late replies, process termination and restart without replay. APB-12 records the remaining FR-016 network attribution gap separately. |

APB-12 still requires audit retention, accessibility and native full and smoke evidence on one revision before independent M1 review. This proposal grants no M1A, production data or publication permission. Revert the four APB-53 documents together to withdraw it.
