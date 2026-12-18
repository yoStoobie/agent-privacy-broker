# Agent Privacy Broker (working title)

**Let agents use private data without handing it to the model.**

Status: design-stage, experimental; no implementation, audit, or production-security claim yet. Do not enter real credentials or personal data into prototypes.

Agent Privacy Broker is proposed as a standalone, local-first desktop application for Windows, Linux and macOS. AI clients request a constrained operation against an opaque reference; the broker checks policy, obtains user approval and executes the operation through a trusted adapter. The model receives an outcome, not the underlying value. The design now requires cryptographic agility, post-quantum hybrid key-establishment testing, and a managed encrypted folder vault with native Windows File Explorer, macOS Finder and Linux file-manager integration (optional unlocked native mount after review). These are planned features, not implemented assurances. Planned local document ingestion extracts candidate private fields from PDFs, images, Markdown, text and DOCX for owner review and encrypted vault storage; no raw documents enter model context.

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

Design review, threat modeling and cross-platform test contributions welcome. Start with the requirements and open a public issue for non-sensitive design discussion. Do not post credentials, personal data, exploit payloads containing secrets, or unredacted diagnostic logs.

License selection pending maintainer confirmation; Apache-2.0 is proposed. Until a license is added, do not assume permission to redistribute or modify the project.

