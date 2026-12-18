# Implementation plan and Codex handoff

Design-only baseline, 2026-12-18. Estimates for one experienced developer using Codex plus reviewer support; not commitments. Run phases sequentially. Security review is a release dependency, not a cosmetic milestone.

## 1. Repository layout

```
agent-privacy-broker/
  README.md  AGENTS.md  SECURITY.md  LICENSE (after decision)
  docs/ SRD.md ARCHITECTURE.md IMPLEMENTATION.md RESEARCH-AND-LAUNCH.md adr/
  apps/desktop/                 # Tauri + React
  crates/
    protocol/ broker/ policy/ vault/ platform/ audit/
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
| M2 pairing/policy/MCP | 2 weeks | End-to-end approval and status-only synthetic mock operation; race/replay tests |
| M3 managed browser | 2–3 weeks | Controlled demo fixture fill-and-submit, target binding, no agent browser access, leakage tests |
| M4 API adapter | 1–2 weeks | Fixed operation fixture, credential injection, typed receipt, SSRF and echo tests |
| M4A document ingestion & OCR | 2–4 weeks | Local synthetic file imports, candidate review, encrypted promotion and security tests |
| M5 preview distribution | 2 weeks | 3 OS smoke tests, test-only packages, public demo, docs and known limitations |
| M6 beta hardening | 4–8+ weeks | Backup/recovery, vetted external adapters, isolation validation, signed builds, review |
| M7 real-data release | TBD | Independent assessment, remediation, incident drills, maintainer sign-off |

Preview ~12–16 weeks, subject to platform and reviewer availability. Parallelizable UI/testing work can reduce elapsed time but not security gates. Independent review and signing arrangements may extend beta.

### M0 — Foundation
- M0.1 Ratify project name, license, repo ownership, governance; create public main branch with README, SECURITY, AGENTS, docs; use issue templates with no-secret warning.
- M0.2 Scaffold Rust and Tauri desktop; metadata-only demo screen; lockfiles and formatter/linter. Native CI on Windows, Ubuntu, macOS. Document dependencies and setup; record versions.
- M0.3 Implement synthetic local fixture: clearly fake taxpayer ID field and test-only submit receipt; separate test server logging only status; fixture API fake credential flow.
- M0.4 Define public schemas/fixtures and negative contract tests, canary scanner, threat register and ADRs. Confirm no real data or network needed.
- Exit: CI installs/builds/tests across native OS runners; mock fixture works; no real-data claims.

### M1 — Vault and owner UI
- M1.1 Define record schema and encrypted envelope with reviewed crates, authenticated metadata, migrations. KDF benchmark per OS. Reject damaged ciphertext.
- M1.2 Implement lock/unlock, synthetic add/edit/delete, platform key interfaces, runtime key lifecycle and safe failure for missing store. Do not store plaintext.
- M1.3 UI: onboarding, vault list/form, lock indicator, queue empty state, accessibility labels; no value preview by default, no secret in notifications.
- M1.4 Add privacy-safe audit and retention. Test restart, wrong password, tamper, locked and crash path; scan DB/WAL/temp/logs.
- Exit: FR-001/002/012/014, NFR-01/02/04; reviewed vault ADR; synthetic only.

### M2 — Identity, policy, approvals, MCP
- M2.1 Distinct IPC endpoints; per-client pairing/revocation; ACL/peer checks, anti-replay and rate limiter.
- M2.2 Typed registry (fixture only), deny-first evaluation; digest canonicalization; one-use transactional grants and statuses; invalidation on lock/version change.
- M2.3 Approval queue with verified metadata, user decision, cancel/expiry; owner-only management. Pairing/approval cannot be triggered by agent.
- M2.4 MCP stdio tools and mock client; strict return types and sanitized error handling; register tested clients only.
- Exit: FR-003–008/011/013/015/016; concurrent duplicate requests, grant replay and approval-substitution tests pass.

### M3 — Browser executor
- M3.1 Broker-owned disposable Chromium fixture runner; no debug access exposed; use local network rules.
- M3.2 Bind session/document/field/operation versions; live pre-fill target check; atomic consume; fixed fixture submit; close profile.
- M3.3 Show exact destination and operation in approval screen; test deny/cancel, stale page, wrong frame, selector ambiguity, navigation/redirect, echo and screenshots policy.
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

## 3. Test plan and traceability

| Suite | Cases | Requirements |
|---|---|---|
| vault unit/integration | unique nonce generation, tamper, wrong password, lock/unlock, CRUD versioning, DB/WAL scan | FR-001/002; NFR-01/02 |
| identity/policy | unpaired/revoked client, cross-client poll, forbidden ref, wildcard reject, expiry, rate cap | FR-003–008/013 |
| transactional | concurrent grants, consume before effect, restart/unknown, stale policy, duplicate request | FR-006/008/013 |
| browser | origin/frame/target mutation, redirects, form action changes, no agent debug/session access, fixture receipt | FR-009/011; NFR-03 |
| API | path/host/method abuse, SSRF, DNS change, redirect, echoed headers/malicious body, bounded error handling | FR-010/011 |
| leakage | scan tool traffic, logs, captured intentional test artifacts, DB/WAL, crash reports, UI test snapshots for synthetic unique canaries; raw/encoded variants | NFR-01; FR-012 |
| desktop | screen reader labels, keyboard, deny and cancel, lock on idle/session, native UI smoke | FR-014; NFR-06/07 |
| transport | malformed/oversized MCP messages, status-only schema, no debug stdout, pairing challenge replay | FR-015; NFR-02 |
| recovery & supply chain | restore/tamper, signed update refusal, migration, dependency audit, SBOM, release verification | FR-017/018/022; NFR-08/09/11 |

Add tests first for trust boundaries, property/fuzz tests for parsers and state machine, fixture-only end-to-end test, redacted security test report. CI: rustfmt/clippy/cargo test; UI lint/typecheck/test; schema validation; dependency audit, license scan, secret scanning; pinned CI steps with least permissions and no release secrets on PRs. Use OS native runners, manual VM/device follow-up. Security scans help but do not establish confidentiality.

## 4. Definition of done

Each ticket has code, requirement ID, test results, updated docs, security impact assessment, no new unapproved dependencies, no plaintext exposure or broad permissions. Review by separate human for crypto, auth, browser, API and release changes; no self-approval of security-critical PRs. Required test failures block merge. Record untested platform behavior honestly.

## 5. First Codex prompt

"Read AGENTS.md and all four design docs. Implement M0 only. Before editing, inspect repository state and current supported toolchains; propose ADR-001 and platform CI plan. Scaffold a cross-platform Tauri/Rust workspace, minimal React owner UI showing design preview status, synthetic local fixture and mock API with no real-data entry, public request/receipt schemas, canary scan harness and contract tests. No secret storage, actual credential injection, arbitrary shell or browser tools, or remote service in M0. Implement format/lint/typechecks and native Windows/Ubuntu/macOS CI. Run available local tests, list exact commands and results, mark unverified OS runs; update SRD traceability and ADRs. Stop at M0 gate and provide next PR plan. Do not publish, enable release signing, or invent security guarantees."

Subsequent prompt: implement one ticket/milestone against approved ADRs; report requirement coverage, exact tests, threat impact, unresolved decisions and rollback; stop for review if a security assumption fails.
