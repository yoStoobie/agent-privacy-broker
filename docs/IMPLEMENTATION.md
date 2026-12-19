# Implementation plan and Codex handoff

Planning baseline, 2026-12-18. Estimates assume one experienced developer with reviewer support. Run phases sequentially. Release requires security review. The proposed layout includes future components. See the [M0 review](../changes/APB-8.md) for implemented scope.

## 1. Repository layout

```
agent-privacy-broker/
  README.md  AGENTS.md  SECURITY.md  LICENSE  CONTRIBUTING.md  ROADMAP.md  CHANGELOG.md
  docs/ SRD.md ARCHITECTURE.md IMPLEMENTATION.md RESEARCH-AND-LAUNCH.md adr/
  apps/desktop/                 # Tauri + React
  crates/
    protocol/ broker/ policy/ vault/ platform/ audit/ crypto-provider/ file-vault/ explorer-integration/
    mcp-bridge/ executor/ browser-worker/ cli/
  fixtures/demo-site/            # synthetic-only local server
  fixtures/mock-api/             # synthetic-only network fixture
  tests/contract/ security/ e2e/ platform/
  schemas/                       # JSON schema + fixtures
  scripts/                       # repeatable setup, test, packaging
  .github/workflows/             # CI, release, dependency review
  .github/ISSUE_TEMPLATE/
  Cargo.toml Cargo.lock pnpm-workspace.yaml pnpm-lock.yaml
```

Use a monorepo, Rust cargo workspace and pnpm for UI. Pin stable toolchains following actual dependency validation. No runtime cloud dependency. Separate crate visibility and capability types enforce boundaries. Use documented local development commands, example configs with synthetic IDs only. No secret-bearing env vars.

## 2. Milestones and tickets

| Milestone | Indicative duration | Deliverable / gate |
|---|---:|---|
| M0 foundations | 1 week | Public design review, license decision, workspace/CI, runnable fixture, threat model and ADR draft |
| M1 local vault & UI | 2 weeks | Synthetic records, encrypted persistence, locking, owner UI, key store feasibility |
| M1A post-quantum and crypto agility | 1–3 weeks | Versioned crypto format, hybrid TLS fixture, signature fixture, tested provider |
| M2 pairing/policy/MCP | 2 weeks | End-to-end approval and status-only synthetic mock operation; race/replay tests |
| M3 managed browser | 2–3 weeks | Controlled demo fixture fill-and-submit, target binding, no agent browser access, leakage tests |
| M4 API adapter | 1–2 weeks | Fixed operation fixture, credential injection, typed receipt, SSRF and echo tests |
| M4A document ingestion & OCR | 2–4 weeks | Local synthetic file imports, candidate review, encrypted promotion and security tests |
| M4B encrypted folders / native explorer import | 2–4 weeks | Managed encrypted folders, owner-only native file manager integration |
| M4C Veil | TBD | Owner-reviewed synthetic context, local display and two offline protocol fixtures |
| M5 preview distribution | 2 weeks | 3 OS smoke tests, test-only packages, public demo, docs and known limitations |
| M6 beta hardening | 4–8+ weeks | Backup/recovery, vetted external adapters, isolation validation, signed builds, CLI qualification and authorized live synthetic evaluations |
| M7 real-data approval | TBD | Independent assessment of both provider passes and other release evidence, remediation, incident drills and written owner approval |

The earlier 15–23 week preview estimate excludes M4C. Re-estimate after the Veil boundary review. Independent review and signing arrangements may extend beta.

### M0 — Foundation
- M0.1 Ratify project name, license, repo ownership, governance; create public main branch with README, SECURITY, AGENTS, docs; use issue templates with no-secret warning.
- M0.2 Scaffold Rust and Tauri desktop; metadata-only demo screen; lockfiles and formatter/linter. Native CI on Windows, Ubuntu, macOS. Document dependencies and setup; record versions.
- M0.3 Implement synthetic local fixture: clearly fake taxpayer ID field and test-only submit receipt; separate test server logging only status; fixture API fake credential flow.
- M0.4 Define public schemas/fixtures and negative contract tests, canary scanner, threat register and ADRs. Confirm no real data or network needed.
- Exit: CI installs/builds/tests across native OS runners; mock fixture works; no real-data claims.

#### M0.4b — Review before M1

Review the [evidence and remaining checks](../changes/APB-8.md), [requirements map](SRD.md#m0-verification-map), [trust boundaries](ARCHITECTURE.md) and [leakage decision](adr/014-m0-leakage.md). Require a green full lane on the candidate revision. Keep the gate open for unresolved failures or missing required evidence. The owner must explicitly approve M0 before M1. Promotion to main requires separate approval.

### M1 — Vault and owner UI
- M1.1 Define record schema and encrypted envelope with reviewed crates, authenticated metadata, migrations. KDF benchmark per OS. Reject damaged ciphertext.
- M1.2 Implement lock/unlock, synthetic add/edit/delete, platform key interfaces, runtime key lifecycle and safe failure for missing store. Do not store plaintext.
- M1.3 UI: onboarding, vault list/form, lock indicator, read-only pending count, accessibility labels; no value preview by default, no secret in notifications.
- M1.4 Add privacy-safe audit and retention. Test restart, wrong password, tamper, locked and crash path; scan DB/WAL/temp/logs.
- Exit: FR-001/002/012/014, NFR-01/02/04; reviewed vault ADR; synthetic only.

### M1A — Post-quantum cryptography and crypto agility (new required gate)
- M1A.1 ADR-011: inventory algorithms and use cases, current NIST errata, RFC 10024, vetted provider candidates, licensing, native builds, security review and benchmark. No homegrown primitive/combiners; keep offline mode.
- M1A.2 Build closed crypto suite registry, authenticated format/version headers, key purpose+version abstractions, AEAD and KDF test vectors, strict rejection of unknown/disabled suites and no downgrade. Integrate vault/backup/file envelope versioning before M2.
- M1A.3 Synthetic isolated hybrid TLS 1.3 X25519MLKEM768 interoperability harness with peer authentication, negotiation assertions, negative tests for downgrade, malformed/oversized input, untrusted peer and provider absence. Verify supported OS; no public listener.
- M1A.4 Test ML-DSA-65 signing/verification of synthetic manifest fixture with vetted library; tamper, wrong key, unknown signature, and version tests. Production trust-root and native signing work remains M6.
- M1A.5 Document crypto inventory, provider status and benchmark, secret/canary tests and migration design. Exit FR-034–037, NFR-13 preview subset. Do not label entire product quantum-safe. Gate M2. If provider not viable, stop for maintainer decision rather than fake compatibility.

### M2 — Identity, policy, approvals, MCP
- M2.1 Distinct IPC endpoints; per-client pairing/revocation; ACL/peer checks, anti-replay and rate limiter.
- M2.2 Typed registry (fixture only), deny-first evaluation; digest canonicalization; one-use transactional grants and statuses; invalidation on lock/version change.
- M2.3 Require a trusted owner decision in the originating chat with verified metadata, cancel and expiry. Deny if unavailable. Neither messages nor agent calls can grant approval.
- M2.4 MCP stdio tools and mock client; strict return types and sanitized error handling; register tested clients only.
- Exit: FR-003–008/011/013/015/016; concurrent duplicate requests, grant replay and approval-substitution tests pass.

### M3 — Browser executor
- M3.1 Broker-owned disposable Chromium fixture runner; no debug access exposed; use local network rules.
- M3.2 Bind session/document/field/operation versions; live pre-fill target check; atomic consume; fixed fixture submit; close profile.
- M3.3 Show exact destination and operation in the trusted chat control; test deny/cancel, stale page, wrong frame, selector ambiguity, navigation/redirect, echo and screenshots policy.
- M3.4 Verify code/IPC/agent traces contain no canary, test all OS browser dependencies. Demo with synthetic data.
- Exit: FR-009, NFR-01/03; no unrestricted browser or arbitrary desktop entry.

### M4 — Constrained API
- M4.1 Fixed operation registry, validated parameters and TLS/DNS/redirect policy for future external destinations; exact loopback fixture exception.
- M4.2 Internal credential injection; response mapped to status, not model-visible data; timeouts and unknown result handling.
- M4.3 Tests: URL parsing, private address, rebinding behavior through controlled resolver, malicious response, auth header echo, duplicate side effect. Network test only on fixtures.
- Exit: FR-010/011, no raw-response return.

### M4A — Local document ingestion and OCR
- Implement the five sequential tickets and requirements FR-025–031 in [DOCUMENT-INGESTION.md](DOCUMENT-INGESTION.md). Owner-only local PDF (native text/raster OCR), images, MD/TXT and DOCX import with reviewed candidates; no document reads via MCP.
- Exit: verified native cross-platform synthetic tests, parser limits/sandbox, no network or plaintext leakage, provenance, lock/cancel and owner-confirmed vault promotion. Do not begin M5 until this gate passes. Real data remains unsupported.

### M4B — Managed encrypted folders and native file explorers (new required gate)
- M4B.1 ADR-012 threat model, reviewed file-encryption/streaming and hierarchy format, cryptographic chunk integrity and safe import source handle/containment. Define supported local folders, quota, unsupported reparse/symlink/special paths, owner-confirmed import and mode separation.
- M4B.2 Implement recursive bounded streaming import, encrypted names/manifests, versioning, duplicates/conflicts, cancel + ciphertext rollback, integrity verification and preserve originals. Synthetic file/folder fixture suite; no in-place encryption or source deletion.
- M4B.3 Native file picker, drag/drop and shell import actions: File Explorer context command, Finder Quick Action/Services and GNOME Files action. Test supported OS with explicit capability matrix and safe paths/quoting; no expensive shell extension work or privileged driver.
- M4B.4 Trusted owner collection browser, encrypted file/folder lifecycle, selected supported document OCR entry, policy metadata scoping and no MCP read/export/list-all. Test locked state, revoked ref, raw file/path leakage, storage full, interrupted import, Unicode/deep tree, malicious junction/symlink. 
- Exit FR-042–045 and NFR-14 preview subset; safe broker-only encrypted folders, no mounted-mode claim. M5 demo native file-manager import on all verified platforms.

### M4C — Veil

Start after M4B owner acceptance. Reuse M1 vault locking, M1A reviewed primitives, M2 identity and grants, M4 fixed destinations and M4A/B owner-selected sources. Follow [Veil](VEIL.md) in order.

- M4C.1 Review [ADR-015](adr/015-veil.md), enumerate every input and output, pin synthetic protocol profiles and write positive and negative fixtures.
- M4C.2 Build the trusted chat fixture, session aliases, Strict and Veiled transformations, local-only refusal and display-only restoration. Demonstrate a useful two-turn task.
- M4C.3 Bind the final request preview to a single grant. Exercise Claude Code Messages and Codex Responses independently against a local mock, including interrupted streams and unexpected requests.
- M4C.4 Record the native evidence matrix, leakage controls, usability and utility results. Obtain owner and independent security review of the boundary before M5.
- Exit when the [M4C gate](VEIL.md#m4c-exit-gate) passes on all preview targets. M5 demonstrates fixtures only. M6 may evaluate pinned, isolated CLI builds after separate approval. M7 retains the independent real-data decision.

### M5 — Preview packaging and community demo
- M5.1 OS artifacts Windows MSI/NSIS, macOS DMG, Linux deb/AppImage with documented preview signing status. Do not distribute unsigned binaries as production.
- M5.2 Native manual smoke: install, onboarding, lock, pairing, approve, revoke, audit, uninstall; no admin rights for runtime where possible.
- M5.3 README screenshots with fake data, 60–90 sec demo, reproducible commands, architecture and limitations, release notes.
- M5.4 Public issue triage labels, roadmap, contribution guide, private vulnerability reporting, package SBOM; publish prerelease only with owner authorization.
- Exit: all P0 tests, CI matrix and actual platform smoke reports. Synthetic-only preview.

### M6/M7 — Beta and real-data readiness
- Encrypt backup format, restoration on fresh installs and migration tests; owner-only export; OS key wrapping and downgrade handling.
- Stronger isolation prototypes (separate user, sandbox or VM) and explicit supported threat models per OS. External browser/API registered adapters; limited session observation. Review destination and field-binding UX; distinct submit grants for high-impact action.
- Signing/notarization, verified updates, release provenance, security review, red-team test, incident response rehearsal, remediation. Enable real-data mode only after independent review and documented acceptance of residual risks. No automatic compliance claims.


### M6 and M7 Veil evidence

Follow the [provider qualification plan](VEIL.md#m6-provider-qualification). Keep live evaluations outside development, CI and ticket verification.

1. After M5 and APB-43, qualify Claude Code (M6.9, APB-64) and Codex CLI (M6.10, APB-65) independently against local mocks.
2. Require APB-45, the corresponding CLI pass and [separate authorization](VEIL.md#before-any-live-request) before each owner-operated evaluation. Exercise Veil with synthetic data against Anthropic Claude Messages (M6.11, APB-66) and OpenAI Responses (M6.12, APB-67).
3. Record both redacted results in APB-50. Require independent verification for the release candidate or a documented equivalent, requalification of affected paths and [written owner approval](VEIL.md#m7-real-data-decision) before real-data use.

### M6 extension — Production crypto and optional native mounted vault
- Implement FR-038–040: transactional key rewrap/re-encrypt, restore/rotation and rollback tests; hybrid authenticated transport where broker controls both endpoints (remote feature remains disabled until separate review); actual handshake status; policy blocks required hybrid if unsupported; ML-DSA + conventional artifact manifest verification and native code signing.
- Implement FR-046–048: evaluate WinFsp, macFUSE/FSKit and FUSE3 with signed/legal distribution feasibility; owner-only read-only mount prototype then safe write/rename/lock, native Explorer/Finder/Linux test, cache/thumbnail/index testing, crash-open-handle and disk-full recovery. Consent for runtime dependencies, no silent installs. Explicitly warn unlocked volumes may be read by same-user processes; require verified separate agent identity/sandbox for stronger protection. Disable mount on unverified platforms; continue broker-only mode. Review cryptographic file format and filesystem integration independently.
- M7 includes PQC, crypto agility and file-vault threat review, penetration test and platform evidence; no real-data release or "quantum-proof" claim before approval.

## 3. Test plan and traceability

| Suite | Cases | Requirements |
|---|---|---|
| [Contribution review](../CONTRIBUTING.md) | Compare LICENSE with [ADR-008](adr/008-license.md), resolve local links, inspect issue and PR warnings, check private disclosure and release claims | NFR-08/09/10 (governance only) |
| vault unit/integration | unique nonce generation, tamper, wrong password, lock/unlock, CRUD versioning, DB/WAL scan | FR-001/002; NFR-01/02 |
| identity/policy | unpaired/revoked client, cross-client poll, forbidden ref, wildcard reject, expiry, rate cap | FR-003–008/013 |
| transactional | concurrent grants, consume before effect, restart/unknown, stale policy, duplicate request | FR-006/008/013 |
| browser | origin/frame/target mutation, redirects, form action changes, no agent debug/session access, fixture receipt | FR-009/011; NFR-03 |
| API | path/host/method abuse, SSRF, DNS change, redirect, echoed headers/malicious body, bounded error handling | FR-010/011 |
| leakage | scan tool traffic, logs, captured intentional test artifacts, DB/WAL, crash reports, UI test snapshots for synthetic unique canaries; raw/encoded variants | NFR-01; FR-012 |
| desktop | screen reader labels, keyboard, read-only pending status, lock on idle/session, native UI smoke | FR-014; NFR-06/07 |
| transport | malformed/oversized MCP messages, status-only schema, no debug stdout, pairing challenge replay | FR-015; NFR-02 |
| post-quantum | AEAD/KEM/signature vectors, hybrid TLS peer/group verification, downgrade, suite tamper, migration and provider absence | FR-034–041; NFR-13 |
| folder vault | native picker/context action, hierarchy/Unicode, symlink/junction, disk-full/cancel, plaintext scan, encrypted restore, mount/lock/open handles | FR-042–048; NFR-14 |
| [Veil fixtures and CLI checks](VEIL.md#m4c-exit-gate) | Two-turn task, alias isolation, exact preview, protocol replay, bypass denial, display and leakage controls. Use local mocks for APB-64 and APB-65. | FR-049–058, NFR-12, NFR-15 |
| [Owner-operated Veil evaluation](VEIL.md#what-each-live-run-must-demonstrate) | APB-66 and APB-67 each require approved request equality, zero protected marker disclosures, correct two-turn results and genuine provider completion. APB-50 verifies both. | FR-007/008/016, FR-054–058, NFR-01/12/15 |
| recovery & supply chain | restore/tamper, signed update refusal, migration, dependency audit, SBOM, release verification | FR-017/018/022; NFR-08/09/11 |

Add tests first for trust boundaries, property/fuzz tests for parsers and state machine, fixture-only end-to-end test, redacted security test report. CI: rustfmt/clippy/cargo test; UI lint/typecheck/test; schema validation; dependency audit, license scan, secret scanning; pinned CI steps with least permissions and no release secrets on PRs. Use OS native runners, manual VM/device follow-up. Security scans help but do not establish confidentiality.

## 4. Definition of done

Each ticket has code, requirement ID, test results, updated docs, security impact assessment, no new unapproved dependencies, no plaintext exposure or broad permissions. Review by separate human for crypto, auth, browser, API and release changes; no self-approval of security-critical PRs. Required test failures block merge. Record untested platform behavior honestly.

## 5. First Codex prompt

"Read AGENTS.md and all four design docs. Implement M0 only. Before editing, inspect repository state and current supported toolchains; propose ADR-001 and platform CI plan. Scaffold a cross-platform Tauri/Rust workspace, minimal React owner UI showing design preview status, synthetic local fixture and mock API with no real-data entry, public request/receipt schemas, canary scan harness and contract tests. No secret storage, actual credential injection, arbitrary shell or browser tools, or remote service in M0. Implement format/lint/typechecks and native Windows/Ubuntu/macOS CI. Run available local tests, list exact commands and results, mark unverified OS runs; update SRD traceability and ADRs. Stop at M0 gate and provide next PR plan. Do not publish, enable release signing, or invent security guarantees."

Subsequent prompt: implement one ticket/milestone against approved ADRs; report requirement coverage, exact tests, threat impact, unresolved decisions and rollback; stop for review if a security assumption fails.
