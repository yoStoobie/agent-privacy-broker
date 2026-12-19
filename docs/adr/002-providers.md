# APB-53 — Candidate provider evidence for ADR-002

**Review snapshot, 2026-12-19 UTC.** The owner approved aes-gcm 0.11.1 and the listed companions with the features below for [M1](002-vault.md) source review. Exclude ring and its exclusive dependencies. No runtime fallback. Require the final workspace, toolchain, artifact, license and advisory checks below before installation or build.

## Exact public artifacts

Checked crates.io version metadata, archive paths, manifest features, license file presence, VCS revision and SHA-256 against the registry. The linked upstream revisions come from the archives. GitHub denotes a matching crates.io trusted-publishing repository and commit. Other entries show the registry publisher login only. No independent signature verification. All nine versions were unyanked. The repositories were unarchived on GitHub. Push dates are repository-wide activity indicators and cannot establish support for an exact version.

| Registry release | Upstream revision and publisher | Declared license | Published / last repo push |
|---|---|---|---|
| [aes-gcm 0.11.1](https://crates.io/crates/aes-gcm/0.11.1) | [RustCrypto/AEADs](https://github.com/RustCrypto/AEADs/tree/2eff6ccb137850202ad581afb6e947f302ccbbcf) · GitHub | MIT OR Apache-2.0 | 2026-08-21 / 2026-12-14 |
| [ring 0.17.14](https://crates.io/crates/ring/0.17.14) | [briansmith/ring](https://github.com/briansmith/ring/tree/2723abbca9e83347d82b056d5b239c6604f786df) · briansmith | Apache-2.0 AND ISC | 2025-03-11 / 2026-12-15 |
| [argon2 0.6.0](https://crates.io/crates/argon2/0.6.0) | [RustCrypto/password-hashes](https://github.com/RustCrypto/password-hashes/tree/b1e0ad6fe229b1ba74e4696c7359ab45d7e931f0) · GitHub | MIT OR Apache-2.0 | 2026-08-27 / 2026-11-29 |
| [hkdf 0.13.0](https://crates.io/crates/hkdf/0.13.0) | [RustCrypto/KDFs](https://github.com/RustCrypto/KDFs/tree/bfb3b209abeeaa02277935b167e06bac320b2773) · GitHub | MIT OR Apache-2.0 | 2026-03-30 / 2026-12-14 |
| [sha2 0.11.3](https://crates.io/crates/sha2/0.11.3) | [RustCrypto/hashes](https://github.com/RustCrypto/hashes/tree/9efc7ca3478f4618751e7ad3391f86e774d753f1) · GitHub | MIT OR Apache-2.0 | 2026-11-30 / 2026-12-18 |
| [getrandom 0.4.4](https://crates.io/crates/getrandom/0.4.4) | [rust-random/getrandom](https://github.com/rust-random/getrandom/tree/c825e843b9fc1dd4b9b678241faeb4114efc0bf3) · GitHub | MIT OR Apache-2.0 | 2026-12-07 / 2026-12-07 |
| [zeroize 1.9.2](https://crates.io/crates/zeroize/1.9.2) | [RustCrypto/utils](https://github.com/RustCrypto/utils/tree/c66481d9952cb8f363e7140c7122e3d238581ca6) · GitHub | MIT OR Apache-2.0 | 2026-11-17 / 2026-12-19 |
| [rusqlite 0.44.0](https://crates.io/crates/rusqlite/0.44.0) | [rusqlite/rusqlite](https://github.com/rusqlite/rusqlite/tree/2bf39cdd95c32d5eb83dd98acda531ac9acbd1b4) · gwenn | MIT | 2026-12-10 / 2026-12-19 |
| [libsqlite3-sys 0.41.0](https://crates.io/crates/libsqlite3-sys/0.41.0) | [rusqlite/rusqlite](https://github.com/rusqlite/rusqlite/tree/2bf39cdd95c32d5eb83dd98acda531ac9acbd1b4) · gwenn | MIT | 2026-12-10 / 2026-12-19 |

Archive SHA-256 values, also checked against the isolated resolution below.

```text
7f2b8006a0c83f52b62ba44a97b58bf76fe2f70a329e588f67f89691d93d498f  aes-gcm-0.11.1.crate
a4689e6c2294d81e88dc6261c768b63bc4fcdb852be6d1352498b114f61383b7  ring-0.17.14.crate
134c52ddac6d63c576bef8168db10c83c49c26444ecbc68060fef078925a901c  argon2-0.6.0.crate
4aaa26c720c68b866f2c96ef5c1264b3e6f473fe5d4ce61cd44bbe913e553018  hkdf-0.13.0.crate
820083d430c52864bf834423fc988cbcf61685d6f9d22a765a64e3f6cfe3521c  sha2-0.11.3.crate
5f75376cdd048a779756122d303fbc591883b726d51683b0d6f681990d188f3f  getrandom-0.4.4.crate
85ccff8a4805aba1eaa4cd4afcd49f7557dd2cf5fd79ffc37f8959466effc5aa  zeroize-1.9.2.crate
18c59678a9392184cbb205d0b162dd5a96950101ed44679c7afbe676dd6e2cb9  rusqlite-0.44.0.crate
7afda52a0fe64b054cb7027592478e1121f85e3a81cb767e9920eeb4578572aa  libsqlite3-sys-0.41.0.crate
```

## Choices and dependency costs

- [RustCrypto aes-gcm](https://docs.rs/aes-gcm/0.11.1/aes_gcm/) uses aead, aes, cipher, ctr, ctutils and ghash. It avoids a native build in the top-level crate. Confirm constant-time CPU support on each target, especially portable multiplication. Do not generalize an older audit to these bytes.
- [ring](https://docs.rs/ring/0.17.14/ring/aead/) offers AES-256-GCM with native code. It adds a second getrandom line, untrusted, cc, assembly inputs and build tooling. Its older release, bundled license notices and platform build paths need separate review. It would replace aes-gcm only in this comparison. Do not ship both or switch automatically.
- [argon2](https://docs.rs/argon2/0.6.0/argon2/) uses base64ct and blake2. Use the key derivation interface, never a serialized password hash. Evaluate memory clearing including caller-owned workspace. [hkdf](https://docs.rs/hkdf/0.13.0/hkdf/) uses hmac with [sha2](https://docs.rs/sha2/0.11.3/sha2/) as the digest. Neither AES choice removes the need to review these roles.
- [getrandom](https://docs.rs/getrandom/0.4.4/getrandom/) already occurs in the M0 lock. Check the selected native backend, target dependencies and error propagation. Its build script reads compiler sanitizer settings. [zeroize](https://docs.rs/zeroize/1.9.2/zeroize/) with alloc avoids derive tooling. It cannot cover previously copied buffers.
- [rusqlite](https://docs.rs/rusqlite/0.44.0/rusqlite/) with bundled SQLite and backup offers a common engine across targets. Its sys crate builds C with cc and includes pkg-config and vcpkg in the graph. Inspect build overrides and actual linked version. Exclude extension loading, tracing and SQLCipher. System SQLite would require separate version, feature and advisory evidence on every target. The bundled [public-domain](https://www.sqlite.org/copyright.html) SQLite 3.55.0 amalgamation matched the [upstream SHA3-256](https://www.sqlite.org/releaselog/3_55_0.html) for sqlite3.c, `0ec0baba5c3f7d2a1b50193495f90d4336bf218d7d10ee29af0c7dedf16d3156`.

## Advisory evidence and limits

Cargo 1.96.0 generated a disposable resolver 2 lock using only public registry metadata, separate from the application. Exact direct versions are above except libsqlite3-sys, resolved transitively. Disable defaults on aes-gcm (enable aes, alloc, zeroize), ring (alloc), argon2 (alloc, zeroize) and rusqlite (bundled, backup). Use defaults on the other direct pins. Lock SHA-256 was `0f7a03d490aca01a9c51392b6545f6cf25f28fa0f6b421e98a76d20d181bb690`. This is a comparison graph. Cargo can include optional and target-specific packages that a particular build omits.

On 2026-12-19 [OSV querybatch](https://google.github.io/osv.dev/post-v1-querybatch/) returned no matches or pagination for these 57 distinct crates.io name and version pairs across three batches (53, 3, 1), including build and transitive packages.

```text
aead@0.6.1 aes@0.9.4 aes-gcm@0.11.1 argon2@0.6.0 base64ct@1.8.3 bitflags@2.13.2
blake2@0.11.0 block-buffer@0.12.3 cc@1.15.0 cfg-if@1.0.5 cipher@0.5.2 cmov@0.5.4
const-oid@0.10.3 cpubits@0.1.1 cpufeatures@0.3.2 crypto-common@0.2.2 ctr@0.10.1
ctutils@0.4.9 digest@0.11.3 fallible-iterator@0.3.0 fallible-streaming-iterator@0.1.9
find-msvc-tools@0.1.18 getrandom@0.2.17 getrandom@0.4.4 ghash@0.6.0 hkdf@0.13.0
hmac@0.13.0 hybrid-array@0.4.16 inout@0.2.6 libc@0.2.191 libsqlite3-sys@0.41.0
password-hash@0.6.1 phc@0.6.1 pkg-config@0.3.34 polyval@0.7.3 r-efi@7.2.0 ring@0.17.14
rusqlite@0.44.0 sha2@0.11.3 shlex@2.0.1 smallvec@1.16.7 typenum@1.20.1
universal-hash@0.6.1 untrusted@0.9.0 vcpkg@0.2.15 wasi@0.11.1+wasi-snapshot-preview1
windows-sys@0.52.0 windows-targets@0.52.6 windows_aarch64_gnullvm@0.52.6
windows_aarch64_msvc@0.52.6 windows_i686_gnu@0.52.6 windows_i686_gnullvm@0.52.6
windows_i686_msvc@0.52.6 windows_x86_64_gnu@0.52.6 windows_x86_64_gnullvm@0.52.6
windows_x86_64_msvc@0.52.6 zeroize@1.9.2
```

The same day's [NVD query](https://services.nvd.nist.gov/rest/json/cves/2.0?cpeName=cpe:2.3:a:sqlite:sqlite:3.55.0:*:*:*:*:*:*:*) returned [CVE-2022-31631](https://nvd.nist.gov/vuln/detail/CVE-2022-31631). The configuration requires an affected PHP version and marks SQLite as a non-vulnerable environmental dependency. PHP is absent here. No unresolved high or critical match in these queries. Neither service establishes complete coverage.

No unexpected credential or network behavior surfaced in the limited manifest and build-script inspection. The native compiler and assembler invocations require further review. This review excludes exhaustive source and transitive archive inspection, complete license and notice clearance, external toolchains, OS service implementations, binding crates, the final workspace resolution, development tools and platform tests. No package code was run. Before any install or build, review exact source, provenance, build scripts, transitive artifacts, licenses and the actual workspace lock including development tools. Refresh advisories and compare the selected features against the owner's recorded scope. Stop on unexplained behavior, unresolved high or critical findings or missing required evidence. Any provider or scope change requires fresh owner review.
