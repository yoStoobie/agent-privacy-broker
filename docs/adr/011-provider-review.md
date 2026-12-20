# ADR-011 · M1A provider review

**Qualified for synthetic evaluation · 2026-12-20 UTC · APB-13 · owner decision recorded**

Keep the M1 vault unchanged. Evaluate one isolated OpenSSL 3.5.10 test executable for two independent fixtures. Its source and upstream builds support further evaluation. The [hosted results](#native-measurements--2026-12-20-utc) support the approved synthetic scope. APB-15 and APB-16 retain their own acceptance gates.

## Decision record

| Use | Recommendation | Owner decision |
|---|---|---|
| M1 synthetic storage | Retain ADR-002 exactly. Review its mapping into the closed registry separately. | Approved for synthetic use |
| APB-15 hybrid agreement | Evaluate OpenSSL libssl and default libcrypto provider with only TLS 1.3 and X25519MLKEM768, in memory. | Approved for synthetic use |
| APB-15 peer identity | Evaluate mutual conventional ECDSA P-256/SHA-256 authentication under a fixture-only local CA. Require chain, role, time and expected peer identity on both sides. | Approved for synthetic use |
| APB-16 manifest | Evaluate pure ML-DSA-65 with the same provider, separate keys and pinned synthetic verification key. | Approved for synthetic use |
| Missing evidence | Permit a separate qualification pass on disposable native CI after artifact review, or hold and select another candidate. | Approved for synthetic use |

Claude recommended explicit identity and purpose separation. Antigravity recommended comparing isolated builds and distinguishing memory BIO results from network behavior. Both are advisory. The independent decision belongs to the human reviewer.

## Baseline at 91a2290

[ADR-002](002-vault.md), [provider provenance](002-providers.md), [ADR-006](006-platform-keys.md), [manifest](../../crates/vault/Cargo.toml) and [implementation](../../crates/vault/src/crypto.rs) define the maintained, pinned M1 set. Cargo.lock SHA-256 `4fbfef2fd3291f28d1d5e1cd890d170cacd2a4fb85461664e1d876d4d4ec8da2`. No provider or lockfile changes here.

| Pin | Approved M1 purpose and limits |
|---|---|
| aes-gcm 0.11.1 | AES-256-GCM wrap, index and record seals. One encryption per key, random 96-bit nonce, 128-bit tag and authenticated context. |
| argon2 0.6.0 | Argon2id v19 password wrap, 65,536 KiB, three passes, four lanes, 16-byte salt and 32-byte output. |
| hkdf 0.13.0 and sha2 0.11.3 | HKDF-SHA-256 index derivation with fresh salt and purpose-bound info. |
| getrandom 0.4.4 and zeroize 1.9.2 | OS entropy and scoped clearing. Deny on entropy failure. Clearing cannot guarantee every copy is erased. |
| rusqlite 0.44.0 | Bundled SQLite for authenticated ciphertext storage. No cryptographic role. |

Do not repurpose vault keys. Preserve the seven-day logical audit expiry, locked preview and unavailable-backend denial. Physical lock delivery, private macOS Keychain entitlement, Ubuntu Secret Service, manual accessibility and FR-016 remain open. No network dependency for vault access.

## Standards checked 2026-12-20 UTC

- [RFC 10024](https://www.rfc-editor.org/info/rfc10024) is an August 2026 Proposed Standard for hybrid agreement in TLS 1.3. [Errata search](https://www.rfc-editor.org/errata_search.php?rfc=10024) returned no matches. Require the final named group, never draft identifiers, a custom combiner or fallback. Hybrid agreement alone says nothing about the peer's identity.
- [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) defines ML-KEM-768. The [potential updates](https://csrc.nist.gov/files/pubs/fips/203/final/docs/fips-203-potential-updates.xlsx) address Appendix A indexing and the Algorithm 15 comment. Check the provider against published vectors before qualification.
- [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) defines ML-DSA-65. The [July 2026 sheet](https://csrc.nist.gov/files/pubs/fips/204/final/docs/fips-204-potential-updates.xlsx) covers notation, references, Appendix A, verification failure, UseHint bounds and repetition estimates. These are potential corrections. Require provider disposition and applicable conformance evidence for both sheets. Do not patch primitives locally or claim FIPS validation.
- Use [OpenSSL group selection](https://docs.openssl.org/3.5/man3/SSL_CTX_set1_curves/) and [ML-DSA EVP](https://docs.openssl.org/3.5/man7/EVP_SIGNATURE-ML-DSA/). The default preference list permits other groups. Pin one group and check the negotiated result independently at each endpoint. Defer SLH-DSA, trust-root management and production signing to their own reviews.

## Candidate provenance and review limits

[OpenSSL project release](https://github.com/openssl/openssl/releases/tag/openssl-3.5.10) of 2026-12-01, [source commit](https://github.com/openssl/openssl/tree/938b2b47eb2a7c2d12fd0f23aa14b560249883ca), Apache-2.0, [3.5 LTS through 2030-04-08](https://openssl-library.org/source/). Prefer the maintained LTS line for a single isolated fixture dependency. A system library can vary by image. Linking a new Rust wrapper into the app adds dependency and FFI review with no M1A runtime requirement. Neither path is a fallback.

The downloaded openssl-3.5.10.tar.gz SHA-256 matched the release asset digest `809c73022dfbda5dc7c6c6908cb838d59cbbace61c02f4e6b5cbf0b3c456ca03`. All 6,085 entries were regular files or directories under the expected prefix without parent traversal. Inspected archive listings, license and build notes without execution. GitHub reported unknown_key for the annotated tag. See the separate archive signature verification below. Matching the digest alone cannot establish publisher identity.

[Upstream advisories](https://openssl-library.org/news/vulnerabilities-3.5/) checked 2026-12-20 place CVE-2026-120666 and CVE-2026-84785 before 3.5.10. [OSV](https://google.github.io/osv.dev/post-v1-querybatch/) returned no matches for the release commit and eight locked crate pairs above including getrandom 0.3.4 alongside 0.4.4. This targeted query excludes other transitives and toolchains. Repeat the full review at admission and on every update.

Use only the scoped build reviewed below. Treat unresolved high or critical findings as blockers. Disable dynamic provider discovery, ambient configuration, system trust and optional compression. Prove the actual loaded version and provider, or fail closed.

## Synthetic qualification admission · 2026-12-20 UTC

The owner approved all five rows in chat, including disposable qualification, the hosted toolchain baseline and draft verification against dev. The owner retains review of later changes. No production use or deployment is approved.

- Verified the [detached signature](https://github.com/openssl/openssl/releases/download/openssl-3.5.10/openssl-3.5.10.tar.gz.asc) with GnuPG in a temporary keyring against the [OpenSSL signing certificate](https://openssl-library.org/source/pubkeys.asc). VALIDSIG on 2026-12-01 from subkey `C46ED3F2CBEFDA1FDAADA44264ED7B1DCCE71CB2` under the [published primary fingerprint](https://openssl-library.org/source/) `B146647E45A7B33947AB226B2A2C87D161692D40`. Trust relies on that fingerprint, with no personal keyring trust granted. The signed tarball, rather than the Git tag, is the build input.
- [Builder](../../scripts/provider.ps1) checks the archive digest before extraction. Reviewed Configure, generated makefile templates, build notes, Perl fallback and vector entry points. A static scan across 258 build and test inputs found no unexplained download or credential references. Configure generates local makefiles using Perl templates, which can execute code. No arbitrary template input is accepted.
- Use bundled [Text::Template 1.56](https://metacpan.org/release/MSCHOUT/Text-Template-1.56), Perl 5 license, Template.pm SHA-256 `41815a23764f0ec4cb610718c0b2b012d9f0c91db75a6784d409b30a7c1a4b98`. Runtime requirements are Perl, Carp, Encode, Exporter, base, strict and warnings. No CPAN installation or distribution build. No matching distribution entry in the [CPAN advisory tree](https://github.com/briandfoy/cpan-security-advisory/tree/a2935285ad201cc3a044a851643bb45616f7e402/cpansa). OSV rejected the CPAN ecosystem. OSV commit and OSS-Fuzz OpenSSL 3.5.10 queries returned no matches. Missing ecosystem coverage limits this review.
- The [job](../../.github/workflows/provider.yml) uses preinstalled image tools and system libraries under the scoped exception. Compiler, SDK, make, Perl core, Test::More and image revisions remain host inputs. No exhaustive image audit or bit-for-bit reproducibility claim. Use the release digest and flags as the standalone dependency lock. No Cargo dependency or app feature added. Recheck on changes.
- [Benchmark](../../scripts/provider.c) uses per-process ephemeral credentials and public verification keys derived before measurement. Both TLS roles participate in one timed exchange. Signature verification uses a separate public-only key object. These are provider measurements, not independent peer interoperability, permanent trust pins or the APB-15/16 negative suites. Timings exclude certificate creation and include signature context initialization. Memory is whole-process peak. No assembly optimizations. No service, external socket or persistent key material.

## Native evidence

The [M1 run](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50566667585) passed full and smoke on all three preview platforms, including 16 vault and 10 desktop tests. Upstream jobs below use the release commit with different configurations. These were the initial feasibility checks before the APB runs below.

| APB target | Upstream feasibility | Qualification plan at intake |
|---|---|---|
| Windows 2025 | [AMD64 shared build](https://github.com/openssl/openssl/actions/runs/46667687201/job/142714047304) passed | Pin MSVC, SDK, nmake, Perl and NASM. Verify isolated static build and absence of system DLL substitution. |
| macOS 15 | [No-shared build](https://github.com/openssl/openssl/actions/runs/46667687315/job/142714048059) passed | Record SDK, Apple Clang, architecture and linked libraries. Test Intel and arm64 separately before claiming both. |
| Ubuntu 24.04 | [GCC](https://github.com/openssl/openssl/actions/runs/46667687315/job/142714047410) passed on 26.04. [Two libFuzzer jobs](https://github.com/openssl/openssl/actions/runs/46667687152) passed on 24.04. | Pin GCC, libc and make on 24.04. [AFL job](https://github.com/openssl/openssl/actions/runs/46667687152/job/142714046422) failed fetching afl++ documentation before tests. AFL coverage remains missing. |

## Proposed offline protocol and limits

1. Use a disposable offline worker per target after approval. Record source and binary digests, OS image, CPU, architecture, memory, compiler, flags, assembly mode and provider configuration. Build a standalone static test executable, run upstream tests and published known-answer vectors, then the APB fixtures. No sockets, live trust stores, Rust FFI or network claims.
2. Use fresh synthetic keys. Time a complete mutually authenticated, non-resumed memory BIO handshake with credentials prepared outside the timer. Capture actual group, TLS version and peer verification on both sides. Count bytes per direction. Repeat with roles reversed. Reject classical-only offers, wrong identities, untrusted chains, malformed inputs and missing providers. Require failed sessions to release no application data.
3. Separately measure ML-DSA-65 key generation, signing and verification over exactly 1,024 synthetic bytes with fixed encoding, version and purpose context. Verify against an independently pinned test key. Reject altered bytes, wrong key or context, unknown version and invalid length. Record public key, ciphertext or signature lengths in bytes as applicable. Never record private material or raw transcripts.
4. For each operation record one cold sample, ten warmups and 100 serial timed trials using a monotonic clock. Report nearest-rank p50/p95/p99 in microseconds and peak process RSS or Windows working set in MiB per isolated operation. Record failures separately. Keep the existing M1 Argon2id 20-sample baseline separate. Compare only like hosts and configurations.
5. Proposed safety caps are 5 seconds per operation, 256 KiB total handshake bytes, 512 MiB per process and 10 minutes per fixture. Abort and report any breach, verification error or unexpected acceptance. These are stop limits, not measured performance targets. Same-library peers demonstrate a self-test only. Require an independently reviewed peer or external reference vectors before broader interoperability claims.

## Native measurements · 2026-12-20 UTC

[Provider run 50575146012](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50575146012) on [APB-13 c856dd5](https://github.com/yoStoobie/agent-privacy-broker/commit/c856dd549604d4bf074e7a7e12761f7feca7a4da) passed all four jobs. Each ran eight upstream EVP files covering ML-KEM-768 key generation, encapsulation and decapsulation, ML-DSA key generation, signing and verification, and two ML-DSA-65 Wycheproof suites. The executable verified TLS 1.3, X25519MLKEM768 and mutual peer authentication on both ends of every in-memory exchange. Maximum observed client and server writes were 2,286 and 2,212 bytes respectively. ML-DSA-65 public keys measured 1,952 bytes and signatures 3,309 bytes.

Each row covers a separate process. First operation, ten warmups, then 100 serial samples. Latency in microseconds. Peak is process high-water memory in MiB and may include launcher overhead on Linux. Compare configurations only within like environments. None of these measurements estimates incremental library memory.

| Host | Operation | First | p50 | p95 | p99 | Peak MiB |
|---|---|---:|---:|---:|---:|---:|
| [Ubuntu 24.04 x64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50575146012/job/156055736924) | tls | 5228.72 | 4867.52 | 5066.36 | 5260.40 | 93.75 |
| Ubuntu 24.04 x64 | keygen | 1215.11 | 176.01 | 191.44 | 198.29 | 95.46 |
| Ubuntu 24.04 x64 | sign | 949.19 | 656.15 | 2054.33 | 3474.00 | 95.59 |
| Ubuntu 24.04 x64 | verify | 182.17 | 180.09 | 190.28 | 209.44 | 95.59 |
| [macOS 15 arm64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50575146012/job/156055737017) | tls | 3867.00 | 3927.00 | 7934.00 | 9795.00 | 6.44 |
| macOS 15 arm64 | keygen | 1824.00 | 164.00 | 448.00 | 481.00 | 4.22 |
| macOS 15 arm64 | sign | 2102.00 | 720.00 | 2301.00 | 3552.00 | 4.56 |
| macOS 15 arm64 | verify | 162.00 | 151.00 | 223.00 | 501.00 | 4.22 |
| [macOS 15 Intel](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50575146012/job/156055736946) | tls | 9007.00 | 7007.00 | 8229.00 | 8573.00 | 5.00 |
| macOS 15 Intel | keygen | 2082.00 | 239.00 | 257.00 | 263.00 | 2.57 |
| macOS 15 Intel | sign | 614.00 | 831.00 | 2394.00 | 3459.00 | 2.85 |
| macOS 15 Intel | verify | 244.00 | 229.00 | 328.00 | 391.00 | 2.85 |
| [Windows 2025 x64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50575146012/job/156055736709) | tls | 7288.40 | 6666.60 | 7187.20 | 8648.00 | 9.93 |
| Windows 2025 x64 | keygen | 3213.70 | 250.30 | 282.80 | 288.40 | 7.52 |
| Windows 2025 x64 | sign | 687.00 | 1005.90 | 2439.60 | 3181.50 | 7.75 |
| Windows 2025 x64 | verify | 263.10 | 257.30 | 282.70 | 304.50 | 7.75 |

| Hosted image | Toolchain | Perl and Test::More |
|---|---|---|
| ubuntu24 20261129.29.1 | GCC 13.3.0-6ubuntu2~24.04.1, Make 4.3 | 5.38.2 / 1.302194 |
| macos15 arm64 20261215.0602.1 | Apple Clang 17.0.0 (1700.0.13.5), SDK 15.5, Make 3.81 | 5.44.0 / 1.302219 |
| macos15 Intel 20261215.0925.1 | Same Clang, SDK and Make as arm64 | 5.44.0 / 1.302219 |
| win25-vs2026 20261213.340.1 | MSVC 14.52.37025, SDK 10.0.26100.0, nmake | 5.42.0 / 1.302214 |

OSV Ubuntu 24.04 LTS query for gcc-13 flagged [USN-9787-1](https://ubuntu.com/security/notices/USN-9787-1) and CVE-2026-102010, 114690, 114691, 115455, 115456 and 125709 in libstdc++. This C benchmark links only libc and the system loader on Ubuntu. No affected C++ API is used. The exception covers hosted tools only. No comprehensive advisory coverage for MSVC, Apple Clang, system Perl or SDKs is implied.

The provider is qualified for the approved synthetic evaluation scope. The two endpoints used fixed roles with both roles exercised together. Independent implementations, reversed identities, durable trust binding, failure matrices and policy integration remain later gates. No release signing, remote transport, product-wide security or production readiness claim.

## Rollback

If qualification is withdrawn, defer either use independently. Leave both fixtures disabled, preserve M1 data and dependencies unchanged, and keep APB-14 and M2 gated. Reopen review on changes to inputs, standards or advisory status. See the [review map](../../changes/APB-13.md).
