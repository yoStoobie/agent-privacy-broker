# Software requirements document — v0.2 design baseline

Date: 2026-12-18 | Working title: Agent Privacy Broker (APB) | Status: M0 scaffold under review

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
| FR-007 | P0 | Approve or deny via a trusted owner control in the originating chat. Ignore chat text as authority. Fail closed without that control. Display verified destination origin, operation, item label/category, client, session, expiry and consequences. Never ask model to approve itself. | No MCP approval method; mismatch and spoof tests. |
| FR-008 | P0 | Enforce deny-first policy and exact single-use grant; atomic consumption; revalidate immediately before execution. | Double use, revocation, rebind and TOCTOU tests. |
| FR-009 | P0 | Broker-owned browser fixture fills only registered field, validates browser-observed document, frame and destination, performs defined operation; isolate from other clients. | Wrong host, frame, redirect, field and session denied. |
| FR-010 | P0 | Broker-owned fixture API adapter injects credentials into registered request with method/path/schema bounds; sends only to approved endpoint. | Redirect, SSRF, injection and response echo cases. |
| FR-011 | P0 | Expose request status, cancellation and receipts only, using strict output schema. No arbitrary downstream response body. | Canary not in any agent outputs including failures. |
| FR-012 | P0 | Record audit metadata: event ID, time, opaque client/record/operation IDs, destination registration ID, decision and status. | Logs contain no field values, credentials, query strings or residual error content. |
| FR-013 | P0 | Revoke client or grant; cancel pending operations; close or invalidate managed session where supported; disclose irreversible completed effects. | Revocation race and recovery tests. |
| FR-014 | P0 | Provide keyboard-accessible Overview, Setup, Vault, Clients, Audit, Policy and Settings. Overview shows vault status, connected clients, pending approval count and recent activity. Decisions stay in chat. | UI/manual test on all three OS families. |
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
| NFR-07 UX/accessibility | Keyboard focus, accessible labels, screen reader/manual test, high-contrast state, unmistakable in-chat owner control and clear deny/cancel. No secret in notifications. |
| NFR-08 Maintainability | Versioned protocol/schema, documented ADRs, lock files, reproducible test commands, migration rollback strategy, license and dependency checks. |
| NFR-09 Supply chain | Protected releases, pinned CI actions, SBOM, vulnerability reviews, signatures and notarization where applicable; fail closed on update verification. |
| NFR-10 Privacy | No cloud telemetry by default; minimize metadata, configurable retention; privacy policy before distribution; no claim of HIPAA, PCI, GDPR or tax compliance without formal review. |
| NFR-11 Recovery | No default plaintext export. Backup restore validated; loss of master password/recovery key may make vault unrecoverable. No hidden recovery key. |
| NFR-12 Development | All integration tests use synthetic data, test environment isolation, no real endpoints. Release gates documented. |

## 6. Data dictionary / interface behavior

Owner record: id, opaque alias, kind (password, API token, identifier, text, future structured item), classification, ciphertext, nonce, key version, record version, created/updated timestamps. Metadata may reveal sensitive associations; encrypt private labels or minimize metadata at rest. Agent discovery only returns approved opaque ref and allowed operation, not masked digits, hints, length or unrelated labels.

Client identity: internal client ID, credential fingerprint, pairing and revoke time, scope, state. Request: id, client, operation reference/version, target registration/version, session/document binding, data ref/version, purpose, deadline, digest, state. Grant: request digest, client/session binding, allowed operation, expiry, policy version, atomic consumed/revoked status. Receipt: request ID, terminal outcome, reason enum, audit correlation ID; never echo arbitrary user input or service error. Audit: identifiers only, seven-day synthetic retention with logical expiry on access ([APB-12](../changes/APB-12.md)). Owner may delete audit; do not claim immutability.

MCP verbs: discover_capabilities, request_operation, get_operation_status, cancel_operation. Optional registered observation after beta separate from secret use. No read_secret or arbitrary fill/HTTP tool. The desktop handles pairing and administration. Only the authenticated owner control in chat can approve an operation. MCP cannot approve.

## 6A. Local ingestion and OCR (scope addition)

[Document ingestion and OCR requirements](DOCUMENT-INGESTION.md) are normative for preview (FR-025–031) and beta (FR-032–033). Owner-only local import supports digital/scanned/mixed PDF, PNG/JPEG/TIFF, Markdown/TXT, and DOCX text/tables. Extract candidate typed fields with provenance and require explicit owner review before encrypting selected values; no file or raw OCR output exposed via agent protocols. The preview remains synthetic-only; real documents require the same M7 independent assessment. M4A is required before M5. This is a scope expansion, not a completed capability.

## 6B. Post-quantum cryptography and migration (normative)

The system shall protect long-lived information against anticipated quantum threats and support replacing obsolete algorithms without changing application-level records. Distinguish key establishment (ML-KEM), signatures (ML-DSA), symmetric authenticated data encryption (AES-256-GCM) and password derivation (Argon2id). PQC is not protection against compromised hosts, weak master passwords or approved destinations. Use standardized library implementations and verify versions/errata; no custom cryptography, no blanket "quantum-proof" or FIPS-validated claim.

| ID | P | Requirement and acceptance |
|---|---|---|
| FR-034 | P0 | Version encrypted records, chunks, metadata, vault/backup envelopes, key IDs and cryptographic suites in an authenticated format; strict allowlist and no implicit fallback. Reject unknown, tampered or deprecated suite metadata. |
| FR-035 | P0 | AES-256-GCM with fresh unique nonce per key, CSPRNG-generated data keys, distinct key purposes, authenticated associated data; version and calibrate Argon2id; OS key store does not by itself provide a PQ public-key claim. Validate vectors, nonce discipline and offline password threat model. |
| FR-036 | P0 | Build a synthetic-only authenticated loopback interoperability harness using standardized TLS 1.3 hybrid X25519MLKEM768 (RFC 10024) and vetted ML-KEM-768 (FIPS 203); test both roles, negotiated group, malformed ciphertext, peer verification, downgrade refusal, size/time limits and all supported OS builds. No new exposed listener or live secret transport in preview. |
| FR-037 | P0 | Provide software crypto inventory, policy minimums, suite status/actual negotiation display, migration design and known limitations; agent cannot change policy or obtain keys. |
| FR-038 | P1 | Implement audited key rotation/rewrapping/re-encryption, migration journal, crash-safe resume, authenticated version checks and encrypted backup/restore. Test interruption, tamper, rollback and old key retirement; acknowledge copied old backups cannot be retroactively protected. |
| FR-039 | P1 | For broker-controlled remote links, require authenticated TLS 1.3 hybrid X25519MLKEM768 by default before any remote real-data feature may be enabled; consider ML-KEM-1024 hybrid only via a standardized compatible profile. No silent downgrade. External destinations are not under broker control; policy may block non-PQ transport, and clearly distinguish verified hybrid from conventional TLS. Never represent legacy destinations as PQ-protected. |
| FR-040 | P1 | Evaluate and implement ML-DSA-65 (FIPS 204) signatures for broker-owned signed release/adapter manifests, with conventional signatures retained for ecosystem compatibility. Verify both under hybrid-required policy, including version/digest/expiry, trusted key rotation and anti-rollback. Native OS signing/notarization still required. Evaluate SLH-DSA for offline recovery roots later. |
| FR-041 | P2 | Future remote pairing, encrypted sync/sharing and mobile approval use reviewed PQ/hybrid authenticated protocols; separate threat model, replay and proof-of-possession, device revocation and secure recovery. No custom KEM combiner or standalone unauthenticated KEM. |
| NFR-13 | P0/P1 | Publish tested crypto provider/algorithm/parameter/version inventory, supported platform matrix, benchmark operation latency/memory/key/ciphertext sizes, KAT/interoperability results, and residual security limits. No claims beyond actual tested protection; review current NIST errata and dependencies at every release. |

M1A crypto-agility/hybrid test gate required before M2. M6 must verify real key lifecycle and release-manifest design; M7 requires independent review of any shipped cryptographic path. Local offline vault operation must not depend on external networking. NIST FIPS 203/204/205, SP 800-227 and RFC 10024 form the standards baseline (see architecture).

## 6C. Managed encrypted folders and native file explorer integration (normative)

Owner may select whole folders or files via native Windows File Explorer, macOS Finder or supported Linux file manager and import them into a managed encrypted vault. Design distinct modes: (A) locked broker-only vault with native import entry points; (B) optional explicitly unlocked native mounted volume for owner workflows. Mode B is NOT confidential from arbitrary same-user agents or applications while mounted; the owner sees a warning, no agent access by default, and any claim of protection against arbitrary code requires verified separate identity/sandbox. No transparent in-place encryption of arbitrary system directories, background ransomware-like behavior, silently deleting originals, or global interception of OS file access.

| ID | P | Requirement and acceptance |
|---|---|---|
| FR-042 | P0 | Import owner-selected files/directories via picker, drag/drop and recursive native selection, preserving relative hierarchy; encrypted content and filenames/metadata, per-item status and cancellation. Test nested directories, duplicate names, Unicode, large files, empty folders and interrupted copies. Original files unchanged by default. |
| FR-043 | P0 | Reject unsafe paths, symlinks/junctions/reparse points, traversal, special files, device/system paths and unsupported cloud placeholders; enforce source containment, identity recheck, quotas and bounded streaming. No unauthorized folder crawl. |
| FR-044 | P0 | Show vault folders and locked/unlocked status in trusted UI; explicit folder/file versioning, owner-controlled rename, move, remove, backup and export. Never expose path listings, filenames or file contents through general MCP access. Deletion of original requires separate explicit confirmation after encrypted copy integrity/restore verification; secure physical erasure not guaranteed. |
| FR-045 | P0 | Native explorer integration for import: Windows Explorer context action, Finder Services/Quick Action, and at least one supported Linux manager (GNOME Files/Nautilus initially; Dolphin/Thunar later). If extension unavailable, native picker and drag/drop remain functional, and support matrix marks missing integration; no silent installation of privileged driver. Test invocation, cancellation, lock status and no shell injection on each OS. |
| FR-046 | P1 | Optional mounted private volume exposed in native file explorer after owner unlock/approval, with scoped per-user mount, safe read/write, rename/atomic save, lock/unmount, open-handle failure behavior and crash recovery. Driver/provider approval, cache/indexing policy and native integration tests mandatory. Mounted mode must be separately activated and visibly indicated; no claim of preventing other same-user processes reading it. |
| FR-047 | P1 | Gate agent use through opaque folder/file/field refs, policy-bound operations and explicit owner approval. No unrestricted file tree enumeration, read-file, download, export, mounted path or filesystem handle exposed to agent. Existing OCR ingestion can extract selected files without copying whole folder into agent context. Revocation/version invalidation verified. |
| FR-048 | P1 | Large-file encrypted streaming, integrity verification, crash-safe journal/transactions, authenticated hierarchy metadata, encrypted backup/restore and storage quotas. Test corruption, disk-full, concurrent access, rollback limitations, recovery and no plaintext intermediates. |
| NFR-14 | P0/P1 | Measure import throughput/memory/file counts and mount usability on Windows 11, Ubuntu 24.04 and supported macOS CPU/OS matrix; prevent data loss in tests, preserve originals, and clearly report cache/preview/indexing/same-user limits. |

M4B required for synthetic preview and integration; M6 adds vetted mounted mode. Secure broker-only mode remains default. Files dropped into a native mount while unlocked are encrypted at rest by the supported backend, but host applications may cache plaintext, copy data, create backups or access it with same-user privileges. Explicitly exclude OS-wide protection, full disk encryption, and protection of originals outside the encrypted store.

## 6D. Veil — local control of model context

[Veil](VEIL.md) covers the M4C synthetic preview, M6 provider qualification and M7 release evidence. The owner should be able to ask a question about private material, inspect the exact proposed disclosure and read a useful answer locally. A provider can analyze everything it receives, including the relationships between aliases. If the task itself is confidential, keep it local. FR-007/008, FR-011, FR-016, FR-030 and FR-047 still apply.

| ID | P | Requirement | Acceptance evidence |
|---|---|---|---|
| FR-049 | P0 | Start only from a paired, isolated session with a trusted originating chat. Show provider, mode and coverage before input. Deny unsupported configurations. | Unpaired client, missing control, changed profile and failed isolation produce no send. |
| FR-050 | P0 | Build context locally from owner input and approved, typed facts. Account for every instruction, turn, file reference, tool field and metadata field. Block unknown or opaque inputs. | Seed every channel including filenames, hidden instructions, tool errors and summaries. Reject unsupported attachments and overflow before sending bytes. |
| FR-051 | P0 | Issue random per-session aliases for selected entities. Keep the mapping in trusted memory. Exclude credentials from substitution and restoration. | Reuse across turns, distinguish homonyms, rotate across clients and sessions, reject collisions and forged aliases. |
| FR-052 | P0 | Default to Strict. Require explicit selection of Veiled. Local Only forbids remote processing. Never silently weaken the policy. | Compare the same task across modes, including uncertain text, unavailable local processing and a mid-turn mode change. |
| FR-053 | P0 | Show the final model request in the trusted chat and require a single-use decision bound to its bytes and destination. | Compare approved and captured fixture bytes. Mutate history, headers, model, tool schema, source version or target. Deny changes, replay and expired grants. |
| FR-054 | P0 | Pin each adapter to its registered protocol and destination. M4C, development, CI and M6 CLI integration tests use local fixtures only. No alternate endpoint, background upload, passthrough credential or generic proxy. | Exercise Messages and Responses independently. Deny unexpected paths, redirects, retries, side channels and unsupported transports. |
| FR-055 | P0 | Keep agent history sanitized. Restore only approved display labels in inert owner text. No executable output or reverse lookup. | Split aliases across stream chunks. Try links, code, tool calls, foreign aliases and incomplete replies. Inspect the next turn for restored data. |
| FR-056 | P0 | Invalidate mappings, grants and pending work on session end, lock, revocation, timeout or restart. Minimize audit under FR-012. | Race cancel with dispatch, simulate disconnect and crash, verify no automatic resume, stale display or payload in storage or diagnostics. |
| FR-057 | P0 | Preserve useful relationships across turns and explain when a task requires withheld facts. Keep calculations local or decline. | Complete the [worked task](VEIL.md#worked-task) with both fixtures. Withhold a required comparison and verify a clear refusal without invented values. |
| FR-058 | P1 | Qualify each actual CLI version, OS, authentication path and feature set independently. Require separate live synthetic evidence for each provider before M7 approval. | APB-64 and APB-65 verify confinement, pre-send storage, approval identity and outbound traffic against local mocks. APB-66 and APB-67 require the [M6 provider checks](VEIL.md#m6-provider-qualification). Unknown combinations remain disabled. |
| NFR-15 | P0 | Measure leakage, utility, accessibility and cost of local processing separately for each profile and platform. | Apply the [M4C exit gate](VEIL.md#m4c-exit-gate) and publish only aggregate synthetic results and gaps. |

### M6 live evaluation requirements

NFR-12 remains in force. Development and CI integration tests use no real endpoints. The proposed live evaluation is a separate owner-operated activity. It stays blocked until independent security review, written maintainer authorization and resolution of any conflict with [AGENTS.md](../AGENTS.md) and NFR-12. Neither a ticket nor this specification grants credential or network access.

| Live evidence required | Prerequisites | Acceptance |
|---|---|---|
| APB-66 · Anthropic Claude Messages API | APB-64 Claude Code pass for the exact profile and APB-45 destination and transport controls | Exercise the reviewed Messages path through Veil. Validate system content, blocks, tools, query, version headers and complete text events. Keep token counting local or deny it. |
| APB-67 · OpenAI Responses API | APB-65 Codex CLI pass for the exact profile and APB-45 destination and transport controls | Exercise the reviewed Responses path through Veil. Validate instructions, typed items, tools, metadata and complete text events. Require `store: false` and local history. Reject remote state and reconnects. |

Both paths must pass the [two-turn task](VEIL.md#worked-task) with synthetic inputs, correct alias relationships and owner-only restoration. Require zero protected marker disclosures, one exact approved request per grant, zero sends on pre-dispatch denial and no automatic retry or fallback. Retain only redacted evidence of provider completion and outcomes.

## M0 verification map

The [review record](../changes/APB-8.md) links build and startup evidence. Each row describes partial evidence for a future product requirement. No real data is permitted.

| Requirement | M0 check | Remaining boundary |
|---|---|---|
| FR-005 | [Contract cases](../tests/contract/verify.ps1) reject unlisted fields, malformed intents and unsupported versions | No authenticated policy engine |
| FR-011 | [Form](../fixtures/demo-site/test.mjs) and [API](../fixtures/mock-api/test.mjs) compare success and denial replies with fixed receipts | No client channel or cancellation engine |
| FR-012 | [Leakage probes](../tests/security/test.mjs) check callback states, errors and process output | No persistent audit store |
| FR-014 | [Dashboard checks](../changes/APB-51.md) cover synthetic status, client filtering and seven sections. Windows checks exercise keyboard navigation and heading focus | No live chat, approval or record operations. See [accessibility scope](../changes/APB-52.md) for platform limits |
| FR-016 | Loopback binding, restrictive CSP, bundled assets and [native probes](../scripts/native-smoke.mjs). Linux runs the smoke lane with loopback as its only network interface | [Windows CI](../changes/APB-52.md#windows-connection-investigation) checks the preview’s WebView2 flags and reported firewall drops with and without a test proxy. The original peer is unattributed. Flags do not guarantee offline operation. macOS socket sampling excludes separate WebKit services |
| NFR-01 | [Seeded controls](../tests/security/test.mjs) require clean channels to pass and raw and transformed leaks to fail without disclosing matches | [ADR-014](adr/014-m0-leakage.md) lists tested forms and exclusions |
| NFR-03 | [Boundary review](ARCHITECTURE.md#2a-m0-as-built-view) and static inspection of the empty command surface | Same-user isolation untested |
| NFR-07 | [Keyboard, screen reader and contrast checks](../changes/APB-52.md) target seven sections and heading focus | Manual usability, other screen readers and Wayland keyboard input remain unverified |
| NFR-06 | [Native matrix](../.github/workflows/native.yml), Windows interactive QA, X11 and Wayland window mapping, and macOS on-screen window stability | The release OS matrix remains open |
| NFR-12 | [Verification lanes](DEVELOPMENT.md) use synthetic fixtures with ephemeral loopback ports | Dependency acquisition and advisory checks need network access. Runtime fixtures use loopback only |

## 7. Release acceptance

**M7 real-data gate (APB-50).** Before any real-data approval, an independent reviewer must verify passing APB-66 **and** APB-67 results on the release candidate or a documented equivalent. [Requalify affected paths](VEIL.md#m7-real-data-decision) if relevant inputs change or equivalence is uncertain. Mocks, direct calls outside Veil, skipped or disabled profiles and ticket closure alone cannot satisfy this gate. Missing, failed or stale evidence blocks approval. The owner must separately approve real-data use in writing.

Preview must pass entire P0 requirements and OS CI/smoke; synthetic-only demos; docs prominently warn pre-audit. Beta adds P1 requirements as applicable, packaging signatures and usable recovery. Real-data release requires independent threat review and penetration assessment on each supported platform, all critical/high security defects resolved or functionality disabled, documented residual risks, tested incident and update process, and explicit maintainer signoff. No "zero knowledge", "unhackable", or "guaranteed privacy" marketing.
