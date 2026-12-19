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
| M6 · Beta | Recovery, stronger isolation, signed updates and platform-specific reviews |
| M7 · Release review | Independent assessment, remediation, incident drills and explicit owner sign-off |

M4C covers synthetic requests to a local mock provider. Live CLI compatibility, external inference and real data each need separate review. See the [implementation plan](docs/IMPLEMENTATION.md) for scope and the [security policy](SECURITY.md) for current support.
