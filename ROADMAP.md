# Roadmap

M0 is active. All milestones use synthetic data until a separate real-data decision. The project owner reviews the evidence before advancing. There are no promised release dates.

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
| M5 · Synthetic preview | Native install and smoke evidence, limitations and a separate publication decision |
| M6 · Beta | Recovery, stronger isolation, signed updates and platform-specific reviews |
| M7 · Release review | Independent assessment, remediation, incident drills and explicit owner sign-off |

See the [implementation plan](docs/IMPLEMENTATION.md) for scope and the [security policy](SECURITY.md) for current support.
