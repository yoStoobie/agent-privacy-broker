# APB-16 · Synthetic ML-DSA-65 manifest

[ADR-011](../docs/adr/011-provider-review.md) pins OpenSSL 3.5.10 by release SHA-256. The [provider check](../scripts/provider.ps1) requires the upstream EVP keygen, siggen, sigver and ML-DSA-65 Wycheproof sign and verify files from the [pinned vector directory](https://github.com/openssl/openssl/tree/938b2b47eb2a7c2d12fd0f23aa14b560249883ca/test/recipes/30-test_evp_data) before running the [fixture](../scripts/provider.c). These files inherit the verified source digest. Their contents are never exported by the job.

## APBM-v1 contract

Exactly 43 bytes, no padding, optional fields or trailing bytes. The signature is detached, exactly 3,309 bytes. Use pure ML-DSA-65 with context ASCII `apb.synthetic.manifest.v1` without a terminator.

| Offset | Width | Required value |
|---|---:|---|
| 0 | 4 | ASCII APBM |
| 4 | 1 | Version 1 |
| 5 | 1 | Algorithm 1, ML-DSA-65 |
| 6 | 1 | Test key slot 1 |
| 7 | 4 | Exclusive expiry 1700000100, unsigned big-endian Unix seconds |
| 11 | 32 | SHA-256 of ASCII `APB-M1A-SYNTHETIC-ARTIFACT-V1` without a newline or terminator |

The verifier compares the entire input against a fixed byte string before using the independently supplied public-only key. The digest was independently calculated with .NET SHA-256. The signing path builds the bytes with OpenSSL. Slot 1 maps only to the public key established before the checks for that process. The manifest cannot supply a key or choose a verifier. The historical test clock is injected for reproducibility. This trust decision ends at process exit.

## Evidence and limits

- FR-037 and FR-040 preview. The sign operation requires the approved provider, a canonical success and refusal of a changed digest, magic, version, algorithm, key slot or expiry even when signed by the expected key. Also reject a damaged signature, different signing key, benchmark context and time at or after expiry.
- NFR-09. Reject truncation or extension of either input before verification. Disposable jobs have no publishing permissions or release keys. Keep private keys, vector output and signatures off logs and artifacts.
- NFR-13. Run the same checks on Windows, Ubuntu and macOS Intel and arm64. Only the public fixture identifier and aggregate outcomes are reported. The existing APB-13 timings measure a separate 1,024-byte operation.

No signing service, agent access, runtime updater, persistent trust root, native signing or notarization. Production expiry, rotation, dual signatures and rollback policy remain separate. Revert this test change to withdraw the fixture without changing user data.
