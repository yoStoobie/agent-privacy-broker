# Veil · private context for coding assistants

**Proposed design · synthetic data only.** No CLI, provider or operating system currently has verified Veil support. M4C uses local fixtures. [M6](#m6-provider-qualification) adds separate client and provider checks. [M7](#m7-real-data-decision) governs real-data eligibility. See the [requirements](SRD.md#6d-veil--local-control-of-model-context), [trust boundary](ARCHITECTURE.md#11d-veil-context-boundary) and [decision under review](adr/015-veil.md).

Veil lets the owner decide which facts a model needs. The local broker replaces selected identities with short-lived aliases, shows the final request and restores approved labels on the owner's screen. The model learns how to refer to the aliases. It never receives the mapping or a way to ask for it.

**Anything sent can be analyzed.** A rare error, a distinctive algorithm or the combination of several facts can identify a person or project. Repeated aliases reveal relationships. A future provider could also observe account, network, timing and size information. [Pseudonymisation guidance](https://ico.org.uk/media2/aahlfdke/anonymisation-all-1-0-21.pdf#page=67) explains the risk of matching indirect identifiers. Veil cannot control retention, training or downstream use. If the meaning is sensitive, keep the task local.

## Worked task

The owner selects two synthetic release reports in the trusted chat and asks which component regressed. A local comparison finds one increase. Only the direction of change and two opaque labels are needed. The short labels below illustrate random session aliases.

| Step | Owner sees | Model sees |
|---|---|---|
| First question | Which component regressed between the two builds? | Compare error trends. `[K7]` increased. `[Q2]` was unchanged. Which regressed? |
| Answer | Fixture Parser regressed. | `[K7]` regressed. |
| Follow-up | What should I check first for Fixture Parser? | Prior sanitized exchange plus “What should I check first for `[K7]`?” |
| Answer | Compare Fixture Parser's failing inputs across builds. | Compare `[K7]`'s failing inputs across builds. |

The raw counts, report names, paths and original text stay local. The owner explicitly approves disclosure of the trend. If that fact is withheld, Veil explains locally why it cannot determine the answer. It must never fabricate a trend or send the reports to resolve uncertainty.

## Owner experience and scope

Start in a trusted, broker-integrated chat before typing private material. An ordinary terminal, existing conversation or open repository cannot be retroactively protected. Show the active profile, provider, model, mode, blocked sources and any missing coverage at the top of the conversation. Keep decisions in that chat. The desktop dashboard only shows activity.

| Mode | Disclosure rule |
|---|---|
| Standard | Existing broker operations and status receipts only. No Veil coverage for ordinary chat. Leaving Veil ends the protected session and never forwards pending text. |
| Strict · default for Veil | Construct a fresh request from approved templates, opaque aliases and a small registry of typed facts. Exclude free text and unrecognized fields. |
| Veiled · explicit opt-in | Allow reviewed synthetic prose and code excerpts after local detection and replacement. Highlight uncertain spans and block until removed or replaced. Warn that detection can miss information. |
| Local Only | Refuse all external inference and network fallback. Use supported offline operations or explain that the task is unavailable. No local language model is required. |

“See what the AI sees” opens the exact outbound content, including prior turns, added instructions, tool definitions and metadata. Show destination, model, operation, expiry and the consequences of disclosure separately. Highlight changes since the last turn, with a full keyboard-accessible view. Offer **Edit**, **Deny** and **Approve once**. Editing rebuilds the request and invalidates the old decision. Never abbreviate hidden content into an approval summary. Deny if the complete request cannot be reviewed.

## Data flow

1. **Establish the session.** Bind the authenticated owner surface, paired client process, isolated workspace, policy version and registered provider profile. Require the M2 trusted control in the originating chat. If the CLI lacks that control, evaluate a broker-owned chat that launches the CLI as a constrained subprocess. Text, CLI permission prompts and MCP calls cannot approve disclosure.
2. **Build the smallest useful task.** Use owner-selected inputs only. Apply local rules for protected values, explicit owner markings and recognized identifiers. Treat all imported material as data. Never send a secret to a classifier service. An optional offline classifier would require separate isolation and review. Its predictions could suggest additional removals but could never authorize release.
3. **Assign aliases.** Use reviewed randomness and collision checks. Bind each alias to the current owner, client, conversation, destination, source identity and version. Keep the reverse map in broker memory. Use explicit identity links so equal names do not merge unrelated entities. Escape reserved syntax in input. Rotate on session or destination change. Give the model only a fixed instruction to preserve aliases verbatim and ask for missing facts.
4. **Constrain the client.** Supply a fresh, read-only synthetic workspace and reduced input over a private stream. Exclude the original checkout, home directory, inherited credentials, vault, browser, admin IPC, clipboard and unrelated network access. Disable shell, arbitrary tools, extensions, child agents and external MCP servers. Enforce restrictions outside the CLI and its descendants. A workspace setting alone is insufficient.
5. **Validate the assembled request.** Parse a bounded, versioned protocol. Match client-added text and schemas against reviewed templates and approved context. Enforce byte, item, nesting, time and turn limits before dispatch. Reject duplicate keys, unsupported encodings, unexpected fields, opaque blocks and unknown routes. Rebuild from allowed fields. Scan the serialized result again. No streaming of unreviewed request fragments.
6. **Authorize one disclosure.** Freeze method, exact route, destination, model, allowed headers and body. Bind their digest plus client, session, mode, source versions, policy, nonce and expiry to the M2 grant. Revalidate and atomically consume just before sending those bytes. Deny redirects and implicit retries. Cancellation before dispatch sends nothing. After dispatch, stop further work and report uncertain delivery when necessary. Sent data cannot be recalled.
7. **Separate the two views.** Buffer bounded response events until a complete validated text result exists. Reject malformed or truncated streams and unexpected actions. Retain only sanitized turns for the client. Resolve exact, issued, display-eligible aliases from this turn in inert owner text. Leave unknown or stale references unresolved. Never restore inside code, URLs, markup, structured arguments, tool results, saved history or outgoing context. No automatic execution, file writes, copying or remote rendering.
8. **End safely.** Clear the display, mappings, buffers and grants on lock, expiry, revocation, mode change or end. Invalidate affected references on source changes. Restart with an empty session. Record only opaque event IDs, profile version, decision and outcome. Keep payloads, reversible maps and content fingerprints out of diagnostics. Disclose residual process-memory, paging and same-user risks.

### What enters the context

| Source | Allowed treatment | Block by default |
|---|---|---|
| Messages, history, summaries and repository instructions | Rebuild each turn from approved sanitized content and pinned instructions | Imported chats, hidden memory, unreviewed summaries, automatic compaction |
| Documents, OCR and encrypted folders | Owner-approved typed facts derived locally under M4A/B | Original files, raw text, crops, filenames, directory listings, mounts and agent file reads |
| Code, paths and diffs | In Veiled mode, owner-selected synthetic excerpts with consistent identifier substitution and virtual paths | Whole checkout, Git history, unsanitized comments, literals, secrets, binary data and automatic patch application |
| Tools and terminal output | Fixed synthetic tool schemas and typed, sanitized outcomes only | Arbitrary stdout, stderr, commands, stack traces, environment data and raw MCP responses |
| Credentials and private numbers | Keep credentials in the broker. Compute approved comparisons locally and disclose only the authorized result. | Passwords, keys, tokens, raw amounts, arbitrary queries and repeated probes that reconstruct withheld values |
| Images, attachments and transport metadata | Approved protocol constants and fresh scoped correlation IDs | Screenshots, uploads, remote references, account hints, local paths, custom headers and unrecognized query parameters |

## CLI integration contracts

These are proposed compatibility tests. M4C uses locally authored protocol fixtures with synthetic identities and a mock upstream. No real login, subscription, production credential, external API or system proxy is involved. A later adapter must have a fixed destination and a verified local peer. Loopback alone and client-supplied identity strings do not authenticate a process. If trustworthy binding is unavailable, disable the adapter.

For both CLIs, the proposed host starts a fresh non-interactive invocation per turn under the same paired session. It supplies only the approved task and sanitized history. The CLI formats the provider request. The adapter pauses it for the final review in the originating host chat, then returns only validated protocol events to the client. The host renders the validated answer independently of CLI stdout. A timeout cancels the request. A second inference call requires a separate decision. The initial profile supports read-only analysis. Running commands or applying edits to the original workspace is out of scope.

### Claude Code

- Evaluate an isolated [print-mode client](https://code.claude.com/docs/en/cli-reference) using `-p` and `--no-session-persistence` with reduced input on stdin. Start from an empty profile without saved login, user hooks, plugins or inherited project settings. Treat `CLAUDE.md`, automatic memory, tool descriptions and system instructions as potential added context.
- Use the process-scoped [gateway setting](https://code.claude.com/docs/en/llm-gateway) `ANTHROPIC_BASE_URL` for the registered local Messages adapter. No global configuration changes. Reject ambient authentication, helper commands and fallback providers.
- Pin the [Messages gateway contract](https://code.claude.com/docs/en/llm-gateway-protocol). Validate `POST /v1/messages`, the exact supported query variant such as `?beta=true`, `anthropic-version` and allowed `anthropic-beta` values. Inspect `system`, every message block, tool schemas, tool results and metadata. Handle `/v1/messages/count_tokens` inside the local fixture or deny it. Counting can expose the entire prompt.
- Exercise text events through completion. Reject unsupported signed thinking, document blocks, cache options, server tools and additional model calls. Check [background traffic settings](https://code.claude.com/docs/en/data-usage) and independently deny telemetry, feedback, sync, update checks and direct provider access. A base URL cannot enforce these restrictions.

### Codex CLI

- Evaluate [non-interactive execution](https://developers.openai.com/codex/noninteractive/) using `codex exec --ephemeral --json` with reduced input on stdin. Treat JSON events and stderr as private, untrusted inputs. Use a disposable configuration home and sanitized workspace without inherited `AGENTS.md`, skills, memories, hooks, MCP configuration or user credentials. Ephemeral mode alone does not isolate the process.
- In the isolated user-level [provider configuration](https://developers.openai.com/codex/config-advanced/), select a dedicated `model_provider` and set its `model_providers.<id>.base_url` to the fixed local adapter's `/v1` base. Do not rely on repository configuration to select the provider. Pin `wire_api = "responses"`, `supports_websockets = false` and zero request and stream retries where supported by the [configuration reference](https://developers.openai.com/codex/config-reference/). Enforce these restrictions independently at the adapter.
- Accept only [Responses](https://developers.openai.com/api/docs/guides/migrate-to-responses) `POST /v1/responses` for the fixture. Validate instructions, typed input items, tool definitions, function outputs and metadata. Require `store: false` and locally rebuilt history. Reject remote conversation state, `previous_response_id`, opaque reasoning, uploads, web search, remote compaction and background jobs. A storage flag provides no guarantee about provider retention.
- Exercise server-sent text events through completion. Reject WebSocket upgrades, reconnects, unexpected function calls, analytics and trace exports. Keep ChatGPT sign-in, cloud tasks, desktop and IDE surfaces outside the CLI claim.

### Qualification limits

A first-party CLI may add a required field, insist on an unsupported endpoint or lack a trustworthy approval surface. In those cases report the exact incompatibility and disable protected dispatch. Never silently strip mandatory protocol features, reuse account credentials or fall back to the ordinary client. [MCP hosts assemble context](https://modelcontextprotocol.io/specification/2025-06-18/architecture), so an MCP server or a prompt hook alone cannot cover the full request. MCP retains its existing operation and receipt contract.

## M4C exit gate

Run both protocol fixtures on Windows 11 x64, Ubuntu 24.04 x64 and the supported macOS preview target. Record the OS, fixture and schema revisions, policy version, isolation method and result per combination. Every required row must pass. Missing evidence keeps the gate open.

Generate new synthetic markers per run. Randomize labels, swap which component regresses and include a no-change case. Have the mock derive its reply only from the approved request. A fixed answer or access to the owner map would invalidate the utility check. This measures preserved information and correct rendering. It cannot establish a real model's reasoning quality.

| Evidence | Pass condition |
|---|---|
| Utility and fidelity · FR-051/052/055/057 | Both turns identify the right component and preserve the relationship across turns. The owner sees the correct labels. Withheld evidence causes refusal. No cross-session restoration. |
| Confidentiality · FR-050/054/056 | Zero protected synthetic canaries across agent inputs, mock requests, history, errors, diagnostics, storage and crash artifacts. Check raw, escaped, encoded, Unicode-normalized and chunk-split forms. Deliberate leak controls must fail the scanner without printing matches. |
| Authorization · FR-049/053/056 | Exactly one approved payload reaches the mock per grant. Every denial before dispatch produces zero upstream bytes. Exercise mutation, spoofing, expiry, lock, cancellation, replay and ambiguous completion. |
| Containment · FR-049/054/055 | No external traffic. Test direct connection attempts, hidden context, forged aliases, prompt injection, malformed streams, retries and tool requests. Check the entire process tree and local writes. |
| Owner experience · NFR-15 | Verify keyboard, screen reader and high-contrast review and cancellation. Report false positives, missed sensitive spans, task success, added bytes and median and p95 local latency on a versioned synthetic corpus. Any protected canary miss blocks advancement. |

## M6 provider qualification

Keep separate results for each CLI build, OS, authentication path, feature set and provider profile under FR-058. Start every combination as **unverified**. A passing result applies only to the recorded scope.

| Path | Real executable, local mock | Owner-operated live evaluation |
|---|---|---|
| Claude Code | M6.9 · APB-64 | M6.11 · APB-66 · Anthropic Claude Messages API |
| Codex CLI | M6.10 · APB-65 | M6.12 · APB-67 · OpenAI Responses API |

### Before any live request

1. After M5 acceptance and APB-43 isolation review, qualify the pinned CLI against a local mock with synthetic authentication. Apply the M4C checks to actual startup, pre-send storage, trusted approval, child processes, all outbound traffic and teardown. An incompatible or disabled profile cannot advance.
2. Require APB-45 controls for the exact registered destination and transport. Review the client and provider profile independently. Development and CI integration tests stay offline under NFR-12. Keep the live evaluation blocked until the maintainer resolves any conflict with [AGENTS.md](../AGENTS.md) and NFR-12.
3. Obtain independent security review and written maintainer authorization for the separate owner-operated evaluation. Record the allowed destination, authentication boundary, data handling, retention settings, model, request and spending limits, and stop conditions. Keep authentication outside the agent, corpus and evidence. This document grants no network or credential permissions.

### What each live run must demonstrate

Use an isolated environment with fresh fictional reports and protected markers. Exclude real files, account history, private context and production identities. Run the qualified CLI through Veil and its [fixed provider adapter](ARCHITECTURE.md#11e-live-provider-boundary). A direct API call would bypass the controls under evaluation.

- **Utility.** Repeat the [worked task](#worked-task), swap the regressing component and include a no-change case. Require correct relationships, stable aliases across both turns and accurate owner-only restoration. Withhold a required fact and verify a local refusal without a request.
- **Disclosure.** Compare the approved model payload and permitted metadata to the final request in memory before dispatch. Stop on any discrepancy or protected marker. Require a single send per consumed grant, zero protected markers outside the trusted boundary and no other destination. Verify a complete response from the intended provider.
- **Failure handling.** Denial, edits, expiry, lock and revocation before dispatch must send nothing. Failures, timeouts and interrupted streams must never trigger retry or fallback. Exercise fault injection and deliberate leak controls only against local fixtures.

For each provider retain a redacted completion record with the date, candidate revision, CLI build, OS, authentication method, feature set, model, API profile, transport, policy, case and request counts, utility, leakage and failure results. Record gaps and the independent review outcome. Exclude request and response bodies, headers, credentials, screenshots and raw traces from evidence and Lyra. No test establishes anonymity or protection against a compromised host.

## M7 real-data decision

APB-50 requires an independent reviewer to verify **both APB-66 and APB-67** on the release candidate. For earlier evidence, document why the tested paths are equivalent by comparing relevant code, dependencies, runtime configuration, client, provider, model, transport and policy. Requalify affected paths when inputs change or equivalence cannot be established.

Record the reviewed scope and evidence references in APB-50. Missing, failed or obsolete results block approval. Mock results, skipped or disabled profiles and ticket closure cannot substitute for a live pass. After both passes and the other [release checks](SRD.md#7-release-acceptance), the owner must separately approve real-data use in writing. No test result changes the operating mode.
