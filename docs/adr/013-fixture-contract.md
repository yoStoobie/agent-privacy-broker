# ADR-013 · Fixture messages before transport

Proposed for M0 review by the project owner. Covers APB-3.

The synthetic form and API need a shared outcome format before a broker exists. Use closed JSON Schema 2020-12 objects and two fixed registrations. A free-form purpose could carry a raw value, so each fixture has a single permitted description. A nested receipt could disagree with its enclosing status. Use a flat terminal status with one request ID, one outcome and one audit reference.

The schemas validate shape only. They cannot enforce ownership, transitions, cryptographic integrity, wire limits, duplicate member rejection or freedom from covert channels in identifiers. M2 must enforce authenticated scope, bounded parsing and grants independently. M0 exposes no runtime bridge.

## Verification

Run `node scripts/verify.mjs ticket` on a contract change. The [contract checks](../../tests/contract/verify.ps1) use PowerShell 7.5 or newer with built-in Test-Json and local schemas. The harness reports case categories and counts without printing rejected payloads.

| Requirements | Evidence to inspect |
|---|---|
| FR-004, FR-005 | Empty discovery, fixed tuples, duplicate and unknown fields, forbidden targets and identity |
| FR-011, NFR-01 | State and reason pairs, early receipt rejection, synthetic value and downstream error rejection |
| FR-015, NFR-02, NFR-08 | Four method shapes, version, missing field, type and length checks against all [examples](../../schemas/v1/examples.json) |

Keep incompatible changes in a new version. To withdraw v1, revert its schemas, examples and checks together and stop dependent fixture work. Never accept a broader fallback.
