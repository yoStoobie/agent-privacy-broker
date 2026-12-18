# Software architecture and threat model

Version 0.1 | Proposed | Not independently reviewed

## 1. Architectural decision

Local-first modular Rust core with Tauri 2 desktop UI (React/TypeScript/Vite); SQLite record store containing authenticated ciphertext, not an unencrypted password database. A separate least-privileged broker daemon owns queue, policy, crypto and adapters; desktop UI has narrow owner-admin IPC. MCP bridge exposes a small tool contract to clients via stdio. The broker-controlled adapter runs separately where feasible. No agent gets direct execution handles, database access or secret-bearing network responses. Avoid implementing crypto protocols ourselves.

Why Rust: memory safety and explicit privilege interfaces, not a guarantee of confidentiality. Tauri fits a shared desktop codebase but platform packaging, native consent and isolation must be tested independently. TypeScript UI treats the native backend as authoritative, with no remote content or broad Tauri permissions.

## 2. Logical view

```mermaid
flowchart LR
  A[Untrusted AI / MCP host] -->|opaque intent| M[MCP stdio bridge]
  M -->|authenticated request IPC| B[Broker daemon]
  U[Owner desktop UI] <-->|admin IPC / approvals| B
  B --> P[Policy + request state]
  B --> V[Vault + key provider]
  V --> S[(Encrypted records)]
  B --> L[(Redacted audit)]
  B -->|bound one-time instruction| E[Trusted executor]
  E -->|approved operation + value| D[Registered destination]
  E -->|typed receipt| B
  B -->|status only| M
```

Trust boundaries: model/client, broker TCB, UI/admin channel, adapter process, operating system, destination. Destination and its scripts necessarily see submitted data; no control over their retention. The browser observation surface is part of the TCB if it returns data to agents. Network, OS kernel, browser vendor and cryptographic libraries are trusted within their stated scope.

## 3. Modules and interfaces

| Component | Responsibility | Forbidden behavior |
|---|---|---|
| apb-protocol | Versioned serde request/receipt types, size caps, canonical intent representation | Plaintext field type in public schema |
| apb-broker | Lifecycle, IPC auth, pairing, queue, transactional state | Accept agent claimed identity as authority |
| apb-policy | Deterministic scope, deny rules, policy version, approval digest | Permit wildcard host or unconstrained action |
| apb-vault | Ciphertext persistence, unlock, key wrapping, typed secret access internal only | Secret serialization across agent-facing code |
| apb-platform | OS paths, private ACLs, secure storage, lock notifications, sandbox feasibility | Silent fallback to plaintext or weak isolation |
| apb-audit | Allowlisted typed events, rotation, retention | Request dumps, URLs with queries or values |
| apb-mcp | MCP handshake/tools, client pairing bootstrap, receipt | Generic read, fill, HTTP, shell or JS |
| apb-executor | Grant-bound adapter execution; output allowlist | Accept arbitrary destinations, response echo, or remote scripts as instructions |
| apb-browser-worker | Owned ephemeral browser profile, validated element binding, constrained navigation and action | Expose CDP/DevTools or arbitrary screenshot/DOM to agent |
| desktop | Trusted consent, local owner entry, policies, audit, lock | Remote webview content, agent-accessible privileged commands |

## 4. Storage and key hierarchy

Generate random 256-bit vault master key via OS CSPRNG. Proposed reviewed-library suite: Argon2id password KDF (calibrated per device, versioned parameters, unique random salt; benchmark and document minimums), AES-256-GCM authenticated record encryption with fresh nonces and record identity/type/version as associated data. Authenticate wrapped keys; never reuse nonces. Store ciphertext, salt, nonces and encrypted key envelope. Separate keys per purpose via standard HKDF with domain separation or independently generated keys; document in ADR. OS store wraps/unlocks a key if available and specifically authorized; a password recovery envelope may be designed independently. Windows DPAPI or platform credential store, macOS Keychain, Linux Secret Service (not guaranteed in headless setups). No TPM assumption and no silent fallback.

No plaintext on disk, temp files, clipboard, environment variables, process arguments or logs. Owner typed value may transiently exist in trusted UI/webview and IPC; prefer isolated native entry where practical, no react persistence, debugging or autocomplete. Native app/user and broker see values in controlled paths; do not label this zero knowledge. Secret types should avoid Debug/Display/serde by default, use zeroization where possible, bounded lifetime, disable dumps in supported release configuration, acknowledge paging, crash and copying limitations. Lock zeroizes keys, invalidates outstanding grants and closes unsafe sessions. SQLite transactional consistency for requests, migrations and usage; ensure no plaintext buffers reach WAL or backup. Disk secure deletion not guaranteed; backup inventory and crypto-erasure limits documented.

Minimal tables: vault_envelope, records, clients, targets, operations, policies, requests, grants, audit_events, schema_migrations. Use foreign keys, unique constraints for idempotency and grant use, monotonic state transitions, transactional writes. Encrypt sensitive metadata; clear index contains only opaque IDs/types required for access. Audit integrity via protected local storage; optional chained MAC can detect some tampering but not deletion/rollback without external checkpoint; never claim tamper-proof.

## 5. Local identity and transport

MCP transport local stdio; bridge is invoked by client, but stdout only protocol, stderr sanitized. First-run pairing is out-of-band in owner UI, generated per-client proof/key credential stored in native store or restricted bridge configuration. Client binding uses validated credential and channel, never model argument. Pairing code single-use, short TTL, rate limited. Broker endpoint: Unix domain socket in 0700 owner-only runtime dir with peer credentials on macOS/Linux; Windows named pipe with specific ACL and client token verification. Admin IPC distinct from agent IPC; OS account alone cannot authenticate logical agents. Validate protocol version, size, rate, and deadlines. Require local owner presence for administrative actions as appropriate.

Important: generic Codex/Claude agents with same-user arbitrary shell, file, debugger or computer control may bypass logical separation, extract session data or interfere with approvals. A per-client credential accessible to the same OS account is not hardware isolation. Supported security model is protocol-only untrusted model with trusted host and isolated executor; for untrusted arbitrary code, require a separate OS identity/sandbox/VM with denied vault, process, IPC, browser, network and screen access. Implement and verify per platform before claiming stronger isolation. Initial preview uses mock protocol-only client. Remote MCP is disabled; future OAuth uses exact audience, issuer, scopes, client consent and no token passthrough.

## 6. Policy and state machine

Deny overrides allow. Evaluation: authenticated active client, unlocked vault, explicit allowed ref(s), registered target/operation versions, request digest, policy version, risk, live destination binding, expiry and rate/usage limits. Human approvals always required in preview. Intent displayed from trusted registry and browser-observed metadata, purpose separately labeled agent-provided. Grant binds immutable digest over client identity, reference + version, adapter/version, target/version, exact origin, method/action/field registration, session/document/frame, nonce, expiration and policy version. Use deterministic encoding with published test vectors; no ad hoc string concatenation.

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Approved
  Pending --> Denied
  Pending --> Expired
  Pending --> Cancelled
  Approved --> Executing: atomic grant consume + revalidation
  Approved --> Revoked
  Approved --> Expired
  Executing --> Succeeded
  Executing --> Failed
  Executing --> Unknown: crash or ambiguous side effect
```

Cancellation/revoke stops not-yet-started work; in-flight stop best effort with explicit uncertainty. One use consumed before any external effect using transaction compare-and-swap. No automatic retry after execution starts; crash means unknown, reconcile by owner. Expiration uses consistent monotonic time within a process and conservative restart behavior. Restart invalidates pending grants and sessions; no auto-resume. Update record/target/policy invalidates old approvals. Preview proposal: pending 5 min, grant 60 s, 10 requests/min/client, max 10 pending; tune via threat review.

## 7. MCP contract examples

request_operation inputs only: protocol_version, operation_id, reference_id, target_id, session_handle (only if broker supplied and needed), purpose (short untrusted), idempotency_key. Strict enum/length validations; reject extra fields, URLs, arbitrary selectors, raw headers, data values. The target is registered by owner or signed adapter, not formed from agent URL. Return request_id, state, reason enum. Poll only same authenticated client; no approval token returned. Example:

```json
{"operation_id":"fixture.tax-id.submit","reference_id":"ref_demo_1","target_id":"fixture.local","purpose":"Fill fictional taxpayer ID","idempotency_key":"demo-001"}
```

```json
{"request_id":"req_01","state":"pending"}
```

```json
{"request_id":"req_01","state":"succeeded","receipt_id":"audit_01"}
```

Error enums: UNAUTHORIZED, LOCKED, DENIED, EXPIRED, REVOKED, TARGET_CHANGED, VALIDATION_FAILED, ADAPTER_UNAVAILABLE, FAILED, UNKNOWN. Do not return downstream error body, user value, diagnostic stack or headers. Fixed output types do not eliminate covert channels; rate limit, minimize status granularity and response variability.

## 8. Browser design

MVP: broker owns Playwright-compatible worker or vetted browser-control library, isolated disposable Chromium profile, local fixture site, exact registered origin (loopback exception only in demo), registered field/action and controlled submit. No raw browser control supplied to model. Worker discovers and binds document/session/frame internally; rechecks live origin, top-frame and target frame, expected field type/selector, form action/method, navigation and redirect before use. Deny cross-origin frames, unexpected redirects, ambiguous selectors, hidden/overlay fields, downloads and arbitrary scripts. Block unexpected network destinations/subresources in controlled fixture; do not assume DOM checks secure a malicious website, script or third-party resource. No browser traces, screenshots or video during secret operations. Never hand back cookie/session credentials or debugging port. Return only receipt and dispose session. Real login continuation needs sanitized observations and action policy, not unrestricted signed-in browser access.

Later extension: Chrome/Edge Manifest V3 + native messaging host registered per OS; use explicit extension IDs, optional host permissions, message sender validation, challenge and session binding, isolated world, no arbitrary web-page messaging, no externally_connectable wildcard. Native messaging itself does not protect from same-user compromised host. Extension secrets transiently in browser memory; page may read values. Validate policy and target immediately before fill; no clipboard/key injection. Firefox and Safari require separate packaging and compatibility tests. Browser-specific target adapters needed; generic forms are out of scope until secure design review. During sensitive operation disable agent screenshots/DOM/accessibility tree, raw CDP, clipboard, page evaluation and extraction. After operation only allowlisted typed observations; redaction is defense-in-depth, not the main boundary. Agent could exploit signed-in session without knowing password, so restrict actions, session lifetime and egress separately.

## 9. API adapter design

Owner registers schema-controlled operation, fixed HTTPS host/port/path/method, allowed parameters, request size, credential placement and response schema. Adapter builds request internally using trusted client library; never accepts arbitrary headers, URL fragments, shell or arbitrary body expressions. Enforce canonical host, deny private/link-local/metadata endpoints except exact loopback demo, verify DNS/IP on connect and TLS server name/cert, reject redirects, proxies/environment override and path traversal. No raw response or reflected data to MCP; map response to typed receipt. Query response support later requires structural allowlist plus leakage controls, no unconstrained LLM summarization of secret-bearing bodies. No MITM proxy or arbitrary CONNECT in MVP. Consequential operations separately approved. Use scoped/short-lived credentials and OAuth delegated tokens where supported rather than static secrets.

## 10. Threat register

| Threat | Controls | Residual / gate |
|---|---|---|
| Prompt injection / confused deputy | Model untrusted, exact scoped registry, verified approval, no raw tool | User may approve malicious legitimate request; UX and risk warning |
| Whole-host/same-user malware | Separate process/identity, OS ACLs, sandbox/VM for untrusted code | Root/admin, kernel, debugger/screen compromises not solved; explicit non-goal |
| Replay/race | Digest binding, atomic consume, live version recheck, short TTL | In-flight side effects not reversible |
| Phishing/redirect/iframe | Trusted registry, exact canonical origin, live frame/action checks, no redirects | Legitimate destination script still sees plaintext |
| Browser/session theft | No shared browser profile/CDP, ephemeral session, typed observations | Signed-in account grants valuable rights; no arbitrary session resume |
| Secret echo/logging | Typed output allowlist, sanitized events, disabled traces, canary scanning | Transformations and covert channels cannot all be proven absent |
| Vault theft | AEAD, KDF, native key wrapping, lock, encrypted backups | Weak passphrase, unlocked host or stolen recovery key |
| IPC spoofing | Pairing + transport auth, ACLs, distinct admin channel, rate limits | Same-user credential theft requires isolation |
| Injection/SSRF | Strict schema and registered destinations, DNS/TLS checks, block private destinations | Approved site itself may exfiltrate; risk review |
| Dependency/installer compromise | Pinned dependencies, SBOM, CI review, signed packages, update verification | Upstream trust remains |
| Approval fatigue | Short, specific prompts, queue/rate cap; high-risk manual | Social engineering remains |
| Audit metadata leakage | No values, minimize IDs/retention, restricted export | Metadata can still reveal workflows |
| Backup/rollback | Authenticated format, restore tests, invalidate grants, backup docs | Old valid backups may reintroduce old values; rotate applicable credentials |

## 11. Platform strategy

| Platform | Desktop bundle | Key/IPC | Isolation notes |
|---|---|---|---|
| Windows 11 x64 | Signed MSI or NSIS; WebView2 | DPAPI/credential store; named pipes + ACL | Separate restricted process/account; evaluate AppContainer/VM; no claim until tested |
| Ubuntu 24.04 x64 | deb + AppImage, WebKitGTK | Secret Service; Unix socket + peer credentials | Wayland/X11 differ; sandbox/namespace or dedicated user; X11 screen/input weaker |
| macOS Apple Silicon + Intel where supported | signed + notarized DMG | Keychain; Unix socket + peer credentials | Hardened runtime and sandbox feasibility; separate identity for hostile code |

Do native CI jobs and install/uninstall tests, not just cross-compile. Lock handling, file permissions, keyring availability and native messaging paths vary. ARM64 Windows/Linux later, clearly tracked. No global accessibility hooks or arbitrary OS input injection in MVP.

## 11A. Document ingestion boundary

See [Document ingestion and OCR](DOCUMENT-INGESTION.md) for normative dataflow, format support, isolated local parser/renderer/OCR workers, candidate review, encrypted storage, resource caps and leakage/security tests. Import is an owner-only trust surface; workers have no network or vault keys. No raw document text, images, snippets or candidate values reach MCP. Add ADR-010 for parser/OCR dependencies, sandbox feasibility and cross-platform native distribution. Restrict or disable unsafe format handling if isolation fails. Do not confuse direct text parsing with OCR.

## 12. Architecture decision records to ratify

ADR-001 Tauri/Rust and workspace layout; ADR-002 vetted crypto/KDF/record format and review; ADR-003 transport/pairing and threat boundaries; ADR-004 managed browser vs extension; ADR-005 status-only API adapters; ADR-006 cross-platform key store/packaging; ADR-007 release and code signing; ADR-008 license; ADR-009 future stronger agent isolation. Each includes options, rationale, security consequences, status, rollback and owner. Dependency versions and exact library selections must be reviewed at kickoff; no invented claims of compatibility.
