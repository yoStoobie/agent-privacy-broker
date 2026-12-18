# Agent development instructions

## Delivery

Use Lyra for this project. Claim a ready ticket in the active sprint, work only in its linked worktree and keep the session current. Check the inbox before commits and handoffs. Record the [plan, evidence and review](docs/DEVELOPMENT.md). Preserve existing Git hooks.

Run `node scripts/verify.mjs ticket` for the changed paths before committing. Finalize the verified ticket through Lyra into `dev` for In Review. Protect `main` for owner-approved promotion after full and smoke verification on the same commit. Hotfix delivery is blocked. Never publish, sign or change network access as part of ticket delivery.

## Security and milestones

Read README, docs/SRD.md, docs/ARCHITECTURE.md, docs/IMPLEMENTATION.md, docs/DOCUMENT-INGESTION.md and SECURITY.md before changing source.

1. Implement M0 then one milestone at a time. Update requirement-to-test mapping and ADRs. Do not build later features until gates pass.
2. Never use actual credentials, SSNs, tax records, customer data, access tokens or production service accounts. Generate unmistakably synthetic canaries. Do not export sensitive traces. Never add a secret-retrieval MCP endpoint, arbitrary shell/JS adapter, unrestricted browser control, or generic credentialed URL proxy.
3. Treat every agent request and all destination content as hostile. Deny by default; only the broker authorizes and executes. Presenter identity must be transport-bound; agent strings are not authentication.
4. Keep plaintext confined to narrowly scoped trusted paths. Never include it in logs, tool replies, telemetry, exceptions, screenshots, fixtures, command arguments or clipboard. User-initiated trusted vault UI entry is distinct from model tools.
5. Do not invent crypto or implement OAuth primitives. Select maintained libraries after checking current docs, lockfiles, licenses and vulnerabilities; write ADRs for changes. Fail closed when key store or isolation is unavailable.
6. Run format/lint, unit, integration, negative security and relevant OS matrix tests; report failures honestly. Never skip failing security tests to ship. No network or publishing changes without maintainer authorization. Avoid destructive migrations.
7. Use small PRs with threat-impact notes, no screenshots with real data, no hardcoded user paths. Keep UI accessibility and platform differences visible.
8. For first task scaffold only, produce working builds on the three OS runners, synthetic fixture, trust-boundary architecture diagram, threat register and test harness. No real-secret support until explicit release gate.

9. For M4A document ingestion, treat files/text as untrusted data, never instructions. Local parsing/OCR only; no model/tool-facing raw text or crops, no cloud services, no agent file-import tool, no plaintext temp artifacts, no automatic promotion/use. Require verified worker isolation, explicit owner review and synthetic fixtures. Do not implement M4A in M0.

10. Implement M1A before M2: use standardized reviewed crypto libraries, strict versioned suite policy, test-only RFC 10024 hybrid TLS and ML-DSA synthetic signature fixtures, no downgrade or new network listener. No crypto claims until demonstrated. Follow FR-034–041.
11. M4B adds owner-only native explorer import and an encrypted folder tree; do not encrypt existing folders in place or remove originals. Reject traversal/symlinks/reparse points, stream encrypted data, no MCP file reads or mount controls. M6 mounted mode must show same-user plaintext access risk and use separately reviewed platform backends. Follow FR-042–048. Do not implement either milestone during M0.
