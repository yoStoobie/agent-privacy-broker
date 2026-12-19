# ADR-015 · Veil protects context before and after CLI assembly

## Status, date and owner

Proposed on 2026-12-19 for APB-54. Project owner decision and independent security review pending. This proposal authorizes no external connection or installation.

## Context and affected requirements

[FR-049–058 and NFR-15](../SRD.md#6d-veil--local-control-of-model-context) extend the broker from private operations to private context. A coding client can persist a prompt before inference, add repository instructions or contact other services. The owner needs to know what the provider would receive. The model needs stable references across a task. FR-007/008 still require a trusted decision in the originating chat, and FR-011 still limits MCP replies to receipts.

## Options, decision and rationale

- Teaching a remote model to reverse a cipher discloses the very information the owner wants to keep local.
- A prompt hook or MCP tool sees only part of the conversation. A gateway can inspect assembled inference requests but cannot prevent earlier reads, local writes or independent traffic.
- Local-only execution avoids remote disclosure when the task itself is private. Some tasks will be unavailable without a suitable local processor.

Propose a [two-stage design](../ARCHITECTURE.md#11d-veil-context-boundary). First, the broker constructs a reduced task for an isolated client. Second, the broker validates the final provider-specific request and binds it to one owner decision. Keep mappings local and restore labels only for inert owner display. Use separate Messages and Responses adapters so unsupported protocol features fail explicitly. Default to Strict and offer Local Only whenever relationships themselves are sensitive.

## Security consequences and residual risks

The trusted computing base includes the chat control, local transformation and display paths, process confinement and outbound validator. A false negative in free text or distinctive facts may reveal identity. An untrusted reply can also misattribute a valid alias. Show the sanitized original alongside the restored view on request. Neither a label nor generated text grants permission to execute anything.

## Verification, platform gaps and review

Require the [synthetic exit gate](../VEIL.md#m4c-exit-gate) before M5. All actual client and OS combinations remain unverified. Before any M6 qualification, review the pinned client, local peer binding, owner control, dependency provenance, provider authentication model, isolation and independent egress evidence. If a stock CLI cannot meet these conditions, keep it disabled. A different approval surface or weaker isolation requires a new decision.

The [M6 evaluation](../VEIL.md#m6-provider-qualification) separates local CLI qualification (APB-64 and APB-65) from owner-operated live synthetic testing (APB-66 and APB-67). A mock can demonstrate local containment but cannot establish what the actual provider accepts or returns. A direct API test bypasses the client and approval path. Require the qualified client, APB-45 transport controls, independent security review and written authorization before any live evaluation. Existing network and credential restrictions remain in force.

For [M7](../VEIL.md#m7-real-data-decision), APB-50 requires independently verified passes through Veil for both Anthropic Claude Messages and OpenAI Responses. A disabled profile cannot satisfy the real-data gate. Written owner approval remains separate.

## Rollback

Withdraw the proposal by removing the M4C plan and its references. For a future implementation, disable the affected profile, cancel pending sends, revoke grants, stop isolated clients and discard session state. Preserve ordinary broker operations. Never replay a protected task through an unprotected client. Already disclosed content cannot be recovered.
