# Agent Privacy Broker (working title)

**Can an agent request an operation while the owner keeps the underlying value out of the conversation?**

**M0 is awaiting owner review. Use synthetic data only.** There is no supported release or independent audit. Never enter real credentials, identifiers or documents in a prototype.

The proposed desktop broker would check policy and ask the owner to approve a specific action through a trusted control in the originating chat. The [M0 dashboard](changes/APB-51.md) shows synthetic status only. An agent would refer to a field by an opaque ID and receive a status receipt. The first milestone covers a development preview, local fixtures and contract tests. The vault, approvals, managed browser, API adapters, document extraction and encrypted folders are planned work.

| Native target | Foundation evidence |
|---|---|
| Windows x64 | Windows Server 2025 build and native smoke passed with Tab, Shift+Tab, Enter and Space. Windows 11 startup also exercised under simulated connectivity loss. |
| Ubuntu 24.04 x64 | Native window and WebKit startup passed under X11 and Wayland with only loopback available. |
| macOS 15 on Apple Silicon | Native build and on-screen window stability passed. The socket sample covers the app process only. |

Other platforms remain unverified. See the [M0 review and reproduction steps](changes/APB-8.md), [roadmap](ROADMAP.md) and [changelog](CHANGELOG.md).

## Start here

- [Software requirements](docs/SRD.md)
- [Local document ingestion and OCR](docs/DOCUMENT-INGESTION.md)
- [Veil · planned privacy controls for Claude Code and Codex](docs/VEIL.md)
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

