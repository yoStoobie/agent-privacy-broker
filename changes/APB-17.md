# APB-17 · M1A synthetic evidence and owner decision

**Recommendation** — Accept the synthetic vault policy and two isolated fixtures within the limits below. Keep M2 on hold until the owner explicitly authorizes it. This review grants no release, live transport, signing or real-data permission.

[APB-15](https://github.com/yoStoobie/agent-privacy-broker/pull/10) and [APB-16](https://github.com/yoStoobie/agent-privacy-broker/pull/11) were approved for synthetic use. The [combined head f006cb4](https://github.com/yoStoobie/agent-privacy-broker/commit/f006cb43fc3edf5cd91db39def13af76724780a2), GitHub test merge 4d4e2ad and [integrated dev 20a9e13](https://github.com/yoStoobie/agent-privacy-broker/commit/20a9e13020cef764648b86bc56d431a32fb718dd) share tree `ee1ebb361750c1d2443b5f1dc52a02480c801ad9`. All rows below refer to that tree.

## What ran on 20 December 2026

[Native preview](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575170) passed seven jobs. Windows, Ubuntu and macOS arm64 each passed **full and smoke on the same candidate**. The four additional vault jobs cover macOS 15 Intel, 26 Intel and arm64, and the Xcode 27 arm64 runner. [Provider qualification](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575175) passed four jobs. No provider result is inferred for macOS 26 or Xcode 27.

| Native job | Provider image release | TLS maximum bytes client / server | Vault Argon2id first / median / p95 (µs) |
|---|---|---:|---:|
| [Windows 2025 x64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575170/job/156125006324) | 20261213.340.1 | 2286 / 2212 | 97799 / 90533 / 95 / 94099 |
| [Ubuntu 24.04 x64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575170/job/156125006620) | 20261129.29.1 | 2287 / 2212 | 132372 / 132816 / 95 / 134129 |
| [macOS 15 arm64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575170/job/156125006530) | 20261215.0602.1 | 2286 / 2212 | 105083 / 112154 / 95 / 143771 |
| [macOS 15 Intel](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575170/job/156125006469) | 20261215.0925.1 | 2286 / 2211 | 429465 / 234115 / 95 / 350182 |

Vault figures use the first 20-sample report per linked job. The Intel row covers vault only in the native workflow. These hosted Windows Server results do not establish Windows 11 desktop behavior. The 2 GiB Argon2 profile exceeds the approved budget and was excluded.

## Requirement and threat review

- **FR-034 · Vault only.** [APB-14](APB-14.md) retains M1 format 1 and suite 1. Purposes 1, 2 and 3 bind wrap, index and record respectively. The 59-byte header and trusted context authenticate identity, generation, nonce and length. The golden wrap framing has 48 ciphertext bytes including the tag. The linked vault jobs each passed 18 tests, including unchanged framing, authenticated reads and rejection of substituted purposes, stale handles, changed fields, malformed lengths, disabled and unknown suites without rewrite. No file, chunk or backup format is approved.
- **FR-035 · Vault only.** aes-gcm 0.11.1 uses AES-256-GCM with a fresh 96-bit nonce and a 128-bit tag. Each sealing attempt consumes its key. Only read access survives. hkdf 0.13.0 and sha2 0.11.3 derive the purpose-bound index key. argon2 0.6.0 uses Argon2id v19, 65,536 KiB, three passes, four lanes, 16-byte salt and 32-byte output. getrandom 0.4.4 supplies OS randomness and zeroize 1.9.2 limits residual copies. The vault checks include AES known answers, RFC 5869 A.1, RFC 9106 §5.3, rotation on edit and failed operations. A copied password wrap remains exposed to offline guessing. Host compromise, entropy failure and memory copies remain risks.
- **FR-036 · [TLS fixture](APB-15.md).** All four provider jobs observed TLS 1.3 and X25519MLKEM768 on both peers with roles reversed. Mutual identity used conventional ECDSA P-256/SHA-256. Both peers used the same OpenSSL build over memory BIOs with sockets disabled. This establishes same-provider behavior only. All 13 refusals passed per job, covering wrong identities, expired leaves and missing trust at each end, missing client certificate, classical offer, TLS 1.2, damaged encrypted handshake record, size, deadline and absent provider. The record test exercises TLS integrity. It does not isolate malformed KEM internals. The limits are 16 KiB per direction buffered, 256 KiB total writes, 32 rounds and five seconds. The refusal cases use a 128-byte budget and an injected deadline.
- **FR-037 and FR-040 · [Manifest fixture](APB-16.md).** Pure ML-DSA-65 verified exactly 43 canonical APBM-v1 bytes under a public-only key pinned for one process. Rejected altered digest, magic, version, algorithm, slot and expiry even when re-signed, damaged signature, different key or context, truncated and extended inputs, and the exclusive expiry boundary. The clock is synthetic. No persistent trust root, native signing, updater, rollback protection or agent-controlled key selection exists.
- **FR-037 · Policy surface.** The tables distinguish configured vault policy from observed negotiation. The preview has no live session status to display. The [M1 to M1A diff](https://github.com/yoStoobie/agent-privacy-broker/compare/91a2290...20a9e13) limits executable changes to internal vault policy and the isolated provider harness and workflow. Apps, schemas, owner and native bridges, lockfiles and agent interfaces stayed unchanged. No new command, policy override, listener or key access. All three preview jobs passed leak controls for the mock API, demo site and stopped fixture. Vault tests passed transformed canary, retained audit, journal/WAL recovery and process-exit checks. These checks cover synthetic paths only.

## NFR-13 · Reproducing the measurements

Use [provider.yml](../.github/workflows/provider.yml), [the build script](../scripts/provider.ps1) and [the harness](../scripts/provider.c) at the combined tree on the listed images. [ADR-011](../docs/adr/011-provider-review.md) records the signed OpenSSL 3.5.10 archive, digest, configuration and toolchain exceptions. Each linked job records the compiler, build tools, target and executable digest. The static test build disables assembly, sockets and dynamic modules. It is separate from the vault.

Each job passed eight upstream EVP files with extended tests enabled. They cover ML-KEM-768 key generation, encapsulation and decapsulation, ML-DSA key generation, signing and verification, and two ML-DSA-65 Wycheproof files. In the [pinned encapsulation vectors](https://github.com/openssl/openssl/blob/938b2b47eb2a7c2d12fd0f23aa14b560249883ca/test/recipes/30-test_evp_data/evppkey_ml_kem_768_encap.txt), 143 hex ciphertext entries pair 1,088-byte ciphertexts with 1,184-byte public keys. Those are vector lengths. TLS counts above measure directional handshake writes. The signing harness measured 1,952-byte public keys and 3,309-byte signatures.

Each row uses a separate process, one first timed operation, ten warmups and 100 serial samples. Times are nearest-rank microseconds. TLS credentials are prepared outside the timer and functional checks precede timing, so the first measurement does not represent process startup. Sign and verify use 1,024 synthetic bytes independently of the 43-byte policy case. Peak RSS or Windows working set covers the process and may include launcher overhead. Compare only like hosts.

| Provider job | Operation | First | p50 | p95 | p99 | Peak MiB |
|---|---|---:|---:|---:|---:|---:|
| [Windows 2025 x64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575175/job/156125006494) | tls | 6859.20 | 6846.10 | 7582.50 | 7730.60 | 10.10 |
| Windows 2025 x64 | keygen | 3630.70 | 248.50 | 289.00 | 295.10 | 7.53 |
| Windows 2025 x64 | sign | 1304.50 | 980.80 | 2997.80 | 3398.10 | 7.79 |
| Windows 2025 x64 | verify | 270.10 | 258.60 | 299.80 | 317.40 | 7.75 |
| [Ubuntu 24.04 x64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575175/job/156125006843) | tls | 4275.46 | 4240.80 | 4298.82 | 4648.33 | 94.40 |
| Ubuntu 24.04 x64 | keygen | 1022.53 | 158.72 | 170.45 | 172.81 | 96.21 |
| Ubuntu 24.04 x64 | sign | 548.41 | 501.00 | 1636.63 | 2103.51 | 96.21 |
| Ubuntu 24.04 x64 | verify | 167.34 | 150.56 | 158.65 | 168.37 | 96.21 |
| [macOS 15 arm64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575175/job/156125006736) | tls | 4862.00 | 3856.00 | 8037.00 | 10747.00 | 6.55 |
| macOS 15 arm64 | keygen | 1110.00 | 158.00 | 212.00 | 240.00 | 4.34 |
| macOS 15 arm64 | sign | 1303.00 | 874.00 | 3880.00 | 4442.00 | 4.78 |
| macOS 15 arm64 | verify | 158.00 | 152.00 | 455.00 | 476.00 | 4.34 |
| [macOS 15 Intel](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50597575175/job/156125006731) | tls | 5927.00 | 6933.00 | 20600.00 | 25060.00 | 5.09 |
| macOS 15 Intel | keygen | 2563.00 | 313.00 | 494.00 | 609.00 | 2.58 |
| macOS 15 Intel | sign | 2421.00 | 1264.00 | 3665.00 | 5221.00 | 2.84 |
| macOS 15 Intel | verify | 208.00 | 222.00 | 352.00 | 391.00 | 2.79 |

## Recovery and remaining decisions

Follow [ADR-002](../docs/adr/002-vault.md). On incompatibility stop writes and preserve the encrypted source and OS item. Never retry a weaker suite. Any future migration needs separate approval, an authenticated source, verified encrypted snapshot including committed WAL, fresh keys and nonces, transactional activation and verified reopen before retirement. Reverting a fixture changes no vault bytes. Restore only a compatible authenticated snapshot with owner consent. Replaying an entire valid old snapshot remains possible. Old copies cannot be revoked.

| Proposed owner | Open evidence or decision |
|---|---|
| Windows QA · FR-016 / APB-82 | [A blocked WFP event](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50589417849/job/156099825409) on APB-15 was absent on the [unchanged retry](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50589417849/job/156102092991) and the combined run. Attribution remains unresolved. Neither delivery nor the absence of attempts is established. Retain outbound blocks. |
| Platform maintainers | Windows disposable DPAPI and injected session events do not establish real desktop lock or suspend behavior. Private entitled macOS Keychain and verified Ubuntu Secret Service remain unproven. Keep unavailable paths locked. Complete [manual accessibility checks](APB-52.md) including speech and high contrast. |
| QA maintainers | [Initial TLS refusal assertion](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50589196404) inspected only the last wrapper error. The corrected check requires the integrity error in the operation queue. The earlier [Mac Intel timeout](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50575146005/job/156055737064) passed on [isolated retry](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50575146005/job/156062580220). Retain both histories. |
| Security and release reviewers | Recheck NIST errata, dependencies and toolchains at release. ADR-011 records incomplete advisory coverage and an upstream AFL documentation fetch failure. Require independent interoperability evidence before broader claims. Defer FR-038 rotation, rewrap and backup/restore, FR-039 remote transport, production FR-040 signing and FR-041 sync, sharing and mobile. |
| Repository owner | Review [integrated checks](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50598433770) and draft checks. Require full and smoke on the same candidate and resolve required failures before integration. Record synthetic acceptance and a separate M2 decision in Lyra. Main promotion remains separate. |
