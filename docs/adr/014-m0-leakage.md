# ADR-014 · M0 synthetic leakage boundary

## Status, date and owner

Proposed on 2026-12-18 for APB-8. Project owner decision and independent security review pending.

## Context and affected requirements

FR-011, FR-012, NFR-01 and NFR-12 require bounded outputs and safe diagnostics. M0 has two [loopback fixtures](../ARCHITECTURE.md#2a-m0-as-built-view) with fixed [v1 receipts](013-fixture-contract.md). The preview has no broker, vault, MCP bridge or executor.

## Options, decision and rationale

Per-fixture checks already constrain response shapes. They miss transformed values across channels. Deferring the check until the broker exists would leave those regressions undetected. Use a shared [test harness](../../tests/security/test.mjs) with Node built-ins.

- Generate new synthetic markers for every run. Use only ephemeral ports on 127.0.0.1.
- Check exact HTTP status and callback states. Scan success and denial bodies, headers, log entries and connection error diagnostics. Require the fictional form to contain exactly one raw marker in its designated readonly input. Scan the remaining markup too.
- Detect the raw value, changes in letter case, punctuation-separated text, fully percent-encoded bytes, hex, Base64 and Base64url fragments, and reversed text. Seed each form independently in each test channel and require a redacted failure. Include a clean control.
- Run each probe in a child process. Require an exact success line and empty stderr. The parent reports a fixed category on failure and never forwards captured bytes. Apply the same exact-output policy to the standalone fixture commands.

## Security consequences and residual risks

A pass covers these representations and observations only. Mixed or repeated encodings, compression, memory, crash dumps, OS caches, timing and covert channels remain unassessed. The [source check](../../scripts/source-check.mjs) separately screens tracked files for credential patterns. Other local processes can reach the fixture. The public fictional form would be unsafe for private input.

## Verification, platform gaps and review

Run `node scripts/verify.mjs ticket` for changes to fixtures, schemas or security tests. The full lane also runs the harness. The smoke lane targets startup. Review [evidence and gaps](../../changes/APB-8.md) before accepting the form exception and the list of transformations. Future audit, client and adapter paths will need their own tests.

## Rollback

Revert APB-8 together with the CI and verification changes. Keep the M0 gate open until equivalent evidence exists.
