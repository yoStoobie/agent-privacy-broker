# Software requirements document — v0.1 design baseline

Date: 2026-12-18 | Working title: Agent Privacy Broker (APB) | Status: proposed, not built

## 1. Purpose and stakeholders

Enable an owner to entrust a local broker with passwords, API credentials and structured personal fields and permit an AI agent to perform a specific operation without returning the raw data to the AI. Primary audience: technically inclined individuals using Codex, Claude, custom MCP clients, local models, and developers integrating agents with services. Later: team administrators, auditors, enterprise IT. Owner is ultimate consent authority, agent is an untrusted requester, broker owns policy and adapter execution. The destination necessarily receives the data it needs; subsequent session access has separate risks.

Success is falsifiable: a synthetic cross-platform demonstration performs a useful authorized operation while no supplied canary appears in any captured agent-facing output, log or trace. Denial and failure behave predictably. Public repo empowers independent review, not implicit trust.

## 2. Scope and release boundaries

MVP preview: single-user, local desktop; manual vault entry with synthetic values; lock/unlock; opaque references and minimal metadata; per-client pairing; request/approve/deny/cancel; one-shot browser fixture fill-and-submit; constrained API fixture operation; status-only receipts; audit history; cross-platform installers in CI. A broker-owned managed browser session is mandatory; no handing browser debugging endpoints to an agent. First demo has no third-party site and no real SSNs.

Beta after security review: signed packages, explicit supported external login/form adapters, secure owner-managed credential entry, encrypted export/restore, OS-backed unlock, policy templates, typed narrow API connectors, managed browser sanitized observation, revocation, install guides. Real sensitive use remains unsupported until independent review and all critical gates pass.

Future: external vault connectors, passkeys via platform-mediated auth (not export), derived predicates, PDF/form artifact workflows with private storage and delivery, scoped remote clients, mobile approvals, optional sync, Firefox/Safari, team policy/enterprise. Exclude unrestricted computer-use autofill, generic keystrokes, secret-returning tools, remote control plane, broad post-login browsing, medical/legal/compliance claims and automated financial submissions from MVP. Support Windows/Linux/macOS equally; mobile is not required by this specification.

## 3. Personas and user journeys

Owner: installs app, creates encrypted vault, enters synthetic or later real fields in trusted UI, pairs a client, selects permitted categories/adapter/destinations, reviews exact request and approves once, sees audit and revokes. Agent developer: configures stdio MCP bridge with paired client identity, discovers permitted schema, submits intent, polls status, receives only receipt. Security reviewer: checks threat model, reproduces negative cases, reports privately. Destination: defined trusted recipient receives value under its own privacy policy.

Example: Agent requests "populate fictional taxpayer_id" on local demo. Broker resolves opaque field and registered fixture operation, displays verified origin, purpose (untrusted description), operation and client label, requires approval; broker fills and submits itself, closes disposable session, emits result. Separate human confirmation for real consequential submit actions; no claim of tax filing compliance.

## 4. Functional requirements

Priority P0 is preview gate; P1 beta; P2 later. Every requirement has a verification method.

| ID | P | Shall requirement | Acceptance evidence |
|---|---|---|---|
| FR-001 | P0 | Create/open encrypted local vault; lock on explicit request, idle timeout (default 5 min), OS session lock where available. | Restart, lock and timeout tests; locked operation fails. |
| FR-002 | P0 | Owner-only add/edit/delete typed fields; opaque references, labels, version and classification. Never provide raw data via agent surface. | CRUD and contract tests; invalid schema rejected. |
| FR-003 | P0 | Pair client instance using trusted UI, one-time challenge and per-client credential; list/revoke pairs. | Unpaired, revoked and replayed attempts denied. |
| FR-004 | P0 | Discover only explicitly allowed references and capabilities; no vault enumeration by default. | Cross-client access negative test. |
| FR-005 | P0 | Accept bounded typed intent referencing an approved adapter, registered destination and operation; client-supplied purpose informational only. | Unknown adapter, URL, capability and malformed inputs fail. |
| FR-006 | P0 | Queue requests with explicit immutable intent digest, client binding, expiration and state transitions. | Concurrent creation, idempotency, expiry tests. |
| FR-007 | P0 | Approve/deny via trusted visible UI; display verified destination origin, operation, item label/category, client, session, expiry and consequences. Never ask model to approve itself. | No MCP approval method; mismatch and spoof tests. |
| FR-008 | P0 | Enforce deny-first policy and exact single-use grant; atomic consumption; revalidate immediately before execution. | Double use, revocation, rebind and TOCTOU tests. |
| FR-009 | P0 | Broker-owned browser fixture fills only registered field, validates browser-observed document, frame and destination, performs defined operation; isolate from other clients. | Wrong host, frame, redirect, field and session denied. |
| FR-010 | P0 | Broker-owned fixture API adapter injects credentials into registered request with method/path/schema bounds; sends only to approved endpoint. | Redirect, SSRF, injection and response echo cases. |
| FR-011 | P0 | Expose request status, cancellation and receipts only, using strict output schema. No arbitrary downstream response body. | Canary not in any agent outputs including failures. |
| FR-012 | P0 | Record audit metadata: event ID, time, opaque client/record/operation IDs, destination registration ID, decision and status. | Logs contain no field values, credentials, query strings or residual error content. |
| FR-013 | P0 | Revoke client or grant; cancel pending operations; close or invalidate managed session where supported; disclose irreversible completed effects. | Revocation race and recovery tests. |
| FR-014 | P0 | Provide desktop screens: setup, vault, clients, approval queue, audit, policy and settings; keyboard usable. | UI/manual test on all three OS families. |
| FR-015 | P0 | Support local MCP stdio transport without secret exposure; provide a mock client and documented setup for tested clients. | MCP protocol contract and mock integration; actual client matrix labels verified/unverified. |
| FR-016 | P0 | Do not enable telemetry or external service dependencies by default; no internet except explicit approved destinations (fixture loopback exception). | Network capture, offline run. |
| FR-017 | P1 | Encrypted backup/export and restore with explicit owner consent, recovery instructions and migration/rollback checks. | Restore into fresh vault, detect tampering, lost-key behavior. |
| FR-018 | P1 | Support OS-backed key wrapping/unlock with explicit fail-closed handling; no insecure fallback. | Native key store integration on each platform. |
| FR-019 | P1 | Configure per-client category/adapter/destination scopes and time-bound reusable policy; high-risk PII always requires approval initially. | Policy precedence, version and restriction tests. |
| FR-020 | P1 | Support allowlisted external forms and API templates, sanitized managed observations, clear privacy limitation indicators. | Website-specific test suite and security review. |
| FR-021 | P1 | Separate filling from consequential submission; require distinct owner approval with exact action preview. | Submission without grant denied; user cancels. |
| FR-022 | P1 | Owner can inspect and export redacted audit, set retention, delete vault and manage backup inventory; explain disk residuals. | Export and retention tests; deletion documented. |
| FR-023 | P2 | External secret stores with scoped credentials, signed adapter registry, approved typed document filling, derived predicates with query budgets. | Adapter contract, leakage and policy tests. |
| FR-024 | P2 | Optional remote agents, sync or team mode only after separate threat model and strong channel/identity design. | Independent design and penetration review. |

## 5. Nonfunctional requirements

| ID | Target and verification |
|---|---|
| NFR-01 Confidentiality | Zero raw canary occurrences in agent tool arguments/results, model-visible observations, exception payloads, logs, crash artifacts produced by harness, stdout/stderr or fixture screenshots. Test direct, encoded/common transformed forms; not proof against all channels. |
| NFR-02 Integrity | Authenticated encryption for records and key wrapping, per-record unique nonce, immutable intent/grant binding, validated schema, fail closed on corruption. Tamper/fuzz tests. |
| NFR-03 Least privilege | No agent access to local vault storage, admin IPC, extension native bridge, browser debugging socket or full response; document same-OS-user limitation. Review access boundaries and test supported isolation. |
| NFR-04 Availability | No cloud required for local operation, unless approved external destination needs network. A locked/dead broker fails safe. No automatic replay after uncertain execution. |
| NFR-05 Performance | Proposed benchmark: policy-only request validation p95 <100 ms and metadata listing p95 <200 ms with 1,000 synthetic records on reference machine; excludes user interaction and external service. Publish actual measured data. |
| NFR-06 Portability | Windows 11 x64; Ubuntu 24.04 LTS x64 (Wayland and X11 smoke); macOS current and prior supported major versions at release, Apple Silicon and Intel where supported toolchain. Other OS/CPU combos explicitly unverified. |
| NFR-07 UX/accessibility | Keyboard focus, accessible labels, screen reader/manual test, high-contrast state, unmistakable approval dialog and clear deny/cancel. No secret in notifications. |
| NFR-08 Maintainability | Versioned protocol/schema, documented ADRs, lock files, reproducible test commands, migration rollback strategy, license and dependency checks. |
| NFR-09 Supply chain | Protected releases, pinned CI actions, SBOM, vulnerability reviews, signatures and notarization where applicable; fail closed on update verification. |
| NFR-10 Privacy | No cloud telemetry by default; minimize metadata, configurable retention; privacy policy before distribution; no claim of HIPAA, PCI, GDPR or tax compliance without formal review. |
| NFR-11 Recovery | No default plaintext export. Backup restore validated; loss of master password/recovery key may make vault unrecoverable. No hidden recovery key. |
| NFR-12 Development | All integration tests use synthetic data, test environment isolation, no real endpoints. Release gates documented. |

## 6. Data dictionary / interface behavior

Owner record: id, opaque alias, kind (password, API token, identifier, text, future structured item), classification, ciphertext, nonce, key version, record version, created/updated timestamps. Metadata may reveal sensitive associations; encrypt private labels or minimize metadata at rest. Agent discovery only returns approved opaque ref and allowed operation, not masked digits, hints, length or unrelated labels.

Client identity: internal client ID, credential fingerprint, pairing and revoke time, scope, state. Request: id, client, operation reference/version, target registration/version, session/document binding, data ref/version, purpose, deadline, digest, state. Grant: request digest, client/session binding, allowed operation, expiry, policy version, atomic consumed/revoked status. Receipt: request ID, terminal outcome, reason enum, audit correlation ID; never echo arbitrary user input or service error. Audit: identifiers only, minimized retention default 30 days (proposal). Owner may delete audit; do not claim immutability.

MCP verbs: discover_capabilities, request_operation, get_operation_status, cancel_operation. Optional registered observation after beta separate from secret use. No read_secret or arbitrary fill/HTTP tool. Pairing, approvals, administration via distinct trusted UI surface, not MCP.

## 6A. Local ingestion and OCR (scope addition)

[Document ingestion and OCR requirements](DOCUMENT-INGESTION.md) are normative for preview (FR-025–031) and beta (FR-032–033). Owner-only local import supports digital/scanned/mixed PDF, PNG/JPEG/TIFF, Markdown/TXT, and DOCX text/tables. Extract candidate typed fields with provenance and require explicit owner review before encrypting selected values; no file or raw OCR output exposed via agent protocols. The preview remains synthetic-only; real documents require the same M7 independent assessment. M4A is required before M5. This is a scope expansion, not a completed capability.

## 7. Release acceptance

Preview must pass entire P0 requirements and OS CI/smoke; synthetic-only demos; docs prominently warn pre-audit. Beta adds P1 requirements as applicable, packaging signatures and usable recovery. Real-data release requires independent threat review and penetration assessment on each supported platform, all critical/high security defects resolved or functionality disabled, documented residual risks, tested incident and update process, and explicit maintainer signoff. No "zero knowledge", "unhackable", or "guaranteed privacy" marketing.
