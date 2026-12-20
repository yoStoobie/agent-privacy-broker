# APB-13 · M1A provider review

[ADR-011](../docs/adr/011-provider-review.md) records the owner’s approval for synthetic evaluation only. The isolated qualification build has no application linkage.

| Requirement | Evidence now | Required verification before claiming support |
|---|---|---|
| FR-034 | [M1 format](../docs/adr/002-vault.md) | APB-14 authenticates purpose, suite, version and key ID and rejects tampering, disabled suites and fallback across envelope types. |
| FR-035 | [M1 implementation](../crates/vault/src/crypto.rs) and [tests](../crates/vault/src/tests.rs) | APB-14 verifies published vectors, nonce discipline and Argon2id limits with the approved pins. |
| FR-036 | [Native evidence](../docs/adr/011-provider-review.md#native-evidence) | APB-15 proves actual hybrid negotiation, identity checks and refusal cases in both roles on each target. |
| FR-037 | [Inventory and decisions](../docs/adr/011-provider-review.md#decision-record) | APB-14 and APB-17 distinguish policy from observed negotiation, document migration and deny agent changes. |
| FR-040 preview only | [Manifest protocol](../docs/adr/011-provider-review.md#proposed-offline-protocol-and-limits) | APB-16 verifies synthetic signatures, key separation and rejection cases. No release signing. |
| NFR-13 | [Measurement plan](../docs/adr/011-provider-review.md#proposed-offline-protocol-and-limits) | APB-17 reports measured results, known-answer and interoperability coverage, missing platforms and residual risks before M2. |

The main new risks are unreviewed build dependencies, unintended system providers and confusing negotiated agreement with authenticated identity. The planned controls are isolated builds, pinned provider selection, independent peer checks and explicit denial. No runtime trust boundary changed.
