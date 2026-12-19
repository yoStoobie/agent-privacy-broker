# Roadmap

All milestones use synthetic data until a separate real-data decision. The project owner reviews the evidence before advancing. There are no promised release dates.

| Stage | Evidence needed to advance |
|---|---|
| M0 · Foundation | Offline development preview, synthetic form and API, contract and leakage tests, native builds and smoke evidence, threat review |
| M1 · Local vault | Synthetic record lifecycle, lock behavior, encrypted storage and key store tests |
| M1A · Cryptography | Reviewed provider, versioned formats and isolated interoperability tests |
| M2 · Pairing and policy | Client binding, owner consent, replay resistance and status-only receipts |
| M3 · Browser | Isolated fixture submission and wrong-target rejection |
| M4 · API | Fixed fixture operation, destination controls and response filtering |
| M4A · Documents | Local worker isolation, owner review and discarded candidate cleanup |
| M4B · Folders | Bounded native import that preserves originals, encrypted hierarchy and traversal rejection |
| M4C · [Veil](docs/VEIL.md) | Review exactly what leaves the machine, keep aliases local to a session and demonstrate a useful two-turn task through both Claude Code and Codex protocol fixtures with no protected canary disclosure |
| M5 · Synthetic preview | Native install and smoke evidence, limitations and a separate publication decision |
| M6 · Beta | Recovery, stronger isolation, signed updates, platform reviews and [Veil qualification](docs/VEIL.md#m6-provider-qualification) through both live APIs using synthetic data |
| M7 · Release review | Independent assessment, remediation, incident drills, [verified results from both providers](docs/VEIL.md#m7-real-data-decision) and written owner approval before any real-data use |

M4C uses local protocol fixtures. In M6, Claude Code (APB-64) and Codex CLI (APB-65) first run against a local mock. Separate authorization is required for the owner to test Veil with synthetic inputs against the live Anthropic Claude Messages API (APB-66) and OpenAI Responses API (APB-67).

M7 (APB-50) stays blocked until an independent reviewer verifies both live passes for the release candidate or a documented equivalent. Passing the tests does not authorize real data. See the [implementation plan](docs/IMPLEMENTATION.md) and [security policy](SECURITY.md).
