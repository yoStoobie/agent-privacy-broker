# Agent Privacy Broker (working title)

**Can an agent request an operation while the owner keeps the underlying value out of the conversation?**

**M0 foundation work is underway. Use synthetic data only.** There is no supported release or independent audit. Never enter real credentials, identifiers or documents in a prototype.

The proposed desktop broker would check policy and ask the owner to approve a specific action. An agent would refer to a field by an opaque ID and receive a status receipt. The first milestone covers a development preview, local fixtures and contract tests. The vault, approvals, managed browser, API adapters, document extraction and encrypted folders are planned work.

| Native target | Foundation evidence |
|---|---|
| Windows 11 x64 | Build and smoke checks pending |
| Ubuntu 24.04 x64 | Build and Wayland/X11 checks pending |
| macOS on Apple Silicon | Build and smoke checks pending |

Other platforms remain unverified. See the [roadmap](ROADMAP.md) for each review gate and the [changelog](CHANGELOG.md) for changes.

## Start here

- [Software requirements](docs/SRD.md)
- [Local document ingestion and OCR](docs/DOCUMENT-INGESTION.md)
- [Architecture and threat model](docs/ARCHITECTURE.md)
- [Implementation and release plan](docs/IMPLEMENTATION.md)
- [Competitive research and community launch](docs/RESEARCH-AND-LAUNCH.md)
- [Agent development instructions](AGENTS.md)
- [Security policy](SECURITY.md)

## Proposed first demo

A local synthetic tax-form site requests a fictional taxpayer ID. A mock AI or MCP client asks to populate the approved field. The user approves the exact operation in the desktop app. A broker-controlled adapter fills and submits to a fixture; the client sees a receipt. Tests demonstrate that supplied canary data is absent from the agent-facing channel.

This protects the agent-facing interface, not an arbitrary compromised host, browser, destination or authenticated session. No assertion of zero knowledge or absolute prevention of data exfiltration.

## Contribute

Read the [contribution guide](CONTRIBUTING.md) before opening an issue or pull request. Use fictional examples only. Never post real data, credentials, raw diagnostics or vulnerability details. Follow the [private reporting process](SECURITY.md) for security concerns.

Licensed under the [Apache License, Version 2.0](LICENSE). See [ADR-008](docs/adr/008-license.md) for the decision.

