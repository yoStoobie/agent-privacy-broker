# APB-15 · In-memory hybrid TLS fixture

[ADR-011](../docs/adr/011-provider-review.md) pins the signed OpenSSL 3.5.10 source, toolchain limits and measurement protocol. The [registry](../docs/adr/002-vault.md#apb-14--suite-registry-contract-v1) grants no vault purpose to TLS. The [provider workflow](../.github/workflows/provider.yml) builds the [fixture](../scripts/provider.c) on Windows, Ubuntu and both macOS architectures. Only the fixed tls operation runs these cases.

| Requirement | Acceptance check |
|---|---|
| FR-036 | Both endpoints must finish a fresh TLS 1.3 handshake and report X25519MLKEM768, a verified peer and conventional ECDSA P-256/SHA-256 authentication. Repeat with reversed identities and role-specific certificates. |
| FR-036 | Reject a wrong SAN, expired leaf or empty trust store at either endpoint, and a missing client certificate. The expiry test advances the verifier clock two hours while the synthetic CA remains valid. Require the expected verification failure at the expected endpoint. |
| FR-036, FR-037 | Reject a classical-only offer, TLS 1.2, damaged encrypted handshake data and an isolated library context without the default provider. Never retry with a different group or provider. |
| NFR-13 | Limit memory BIOs to 16 KiB per direction, total handshake writes to 256 KiB, 32 rounds and five seconds including teardown. Exercise the same checks with a 128-byte budget and an injected deadline while a peer is pending. CI limits the entire measurement step to ten minutes. Report each role, byte counts, elapsed time and whole-process peak memory. |

No socket support is compiled into the reviewed provider. The harness uses paired memory BIOs exclusively. Credentials live in process memory and are released with the contexts. No file store, external listener, application data exchange or trace export. These checks cover one provider and synthetic peers. They do not establish post-quantum identity, independent network interoperability, secure memory erasure or production transport. Revert the fixture change to withdraw this evidence without changing the vault.
