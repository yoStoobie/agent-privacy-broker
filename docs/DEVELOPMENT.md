# Development and review

Use fictional data only. Never put private diagnostics or credentials in a plan, change or journal.

## Ticket plan

Record the ticket, requirement IDs, expected behavior, excluded work, affected files and downstream tests in the Lyra session. Identify trust boundaries, conflicts, protected changes and rollback before editing. Follow [AGENTS.md](../AGENTS.md) and use [the ADR template](adr/template.md) for design decisions.

The repository owner reviews changes. Delivery configuration, hooks, workflows, ownership, dependencies, trust boundaries and release policy require explicit review. Request a separate human reviewer for security-critical changes. CODEOWNERS requests review where supported. Branch protection and required approvals must be verified independently.

## Verification

Use Node.js with Git from the ticket root. Check `lyra project current`, `lyra repo config`, and `git branch -vv`. Confirm the project binding and both branches on origin. Run `codebaseiq diff-impact --base origin/dev --json` for changed symbols. If no language project is available, use the ticket command's changed paths and record the coverage gap.

| Command | Scope |
|---|---|
| `node scripts/verify.mjs ticket` | Compare the ticket to its merge base with origin/dev, including untracked inputs. Check delivery settings, required files, ignored outputs and affected suites. |
| `node scripts/verify.mjs full` | At sprint validation, require governance, contracts, both local fixtures, leakage checks and native verification. |
| `node scripts/verify.mjs smoke` | Require fixture exercises and desktop startup checks on each target. |

Missing inputs fail the corresponding check. The foundation alone cannot pass sprint validation. Run heavy checks on the approved runners. Never install tools automatically to satisfy a check.

Keep the existing Lyra commit-msg and pre-push guards. Inspect `git config --get core.hooksPath` and `git rev-parse --git-path hooks` before adding hooks. Preserve managed blocks and chain other checks so any failure stops the operation. Do not replace the hook directory.

Finalize tickets to `dev`. Reserve `main` for owner-approved sprint promotion after full and smoke evidence for the same revision. Hotfix delivery is blocked. The missing hotfix commands intentionally keep the Lyra flow check open until a reviewed verification, release and deployment procedure exists.

## Journal entry

Record the ticket, revision, decisions, changed inputs, check commands and results, runner versions, evidence locations, threat impact, platform gaps, rollback and next owner action in the session. Add an unreleased entry in `changes/<ticket>.md` for consolidation at review.

For APB-1 the ticket check covers NFR-08 configuration and missing inputs, NFR-09 branch separation and review ownership, and NFR-12 separation of local output from synthetic tests. Verify binding and hook installation on each checkout. This evidence covers development controls only.
