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

## Quality checks

After reviewing the source scanner, run `node scripts/install-hook.mjs` to install the staged check in this repository. It keeps a reviewed copy under the Git hooks directory, shared by linked worktrees. It refuses to replace a different hook or scanner. Review updates before replacing the installed copy. To roll back, remove only the matching APB pre-commit hook and its adjacent `apb-source-check.mjs`. Leave the Lyra hooks intact.

Stage the intended files before the ticket lane. The scanner reads index blobs, reports only hashed file labels and line numbers, and rejects unreviewed binary content. The scanner is heuristic. Keep private inputs outside the checkout. Run `git diff --cached --check` alongside the scan.

For dependency changes, inspect the exact archives, source identities, signatures, install hooks and license terms before updating `scripts/dependency-review.json`. Its file hashes cover LF-normalized dependency inputs. Each public pin needs a matching license declaration. Only pass reviewed public dependency names and versions to OSV. Check the Corepack archive and its bundled dependencies separately. New advisories or incomplete scans require investigation before installation.

Use `APB_QA_TICKET` and optionally `APB_QA_WORKER` to send native work to Windows QA. The coverage gate in `scripts/quality.mjs` measures the source and dependency scanners with Node's built-in runner. Other scripts, React and Rust have separate tests and require separate coverage evidence. CI checks out the public Git commit by SHA with no token permissions, selects a preinstalled Node 24 toolchain and runs negative controls before the native build. No external action, signing, upload or release step is configured.

The owner approved a narrow exception for the disposable GitHub Ubuntu 24.04 runner. Its GTK and WebKit development packages, Xvfb, Weston, X11 utilities, D-Bus and required dependencies come from signed Ubuntu Noble repositories. CI records package versions. This exception excludes persistent QA workers and all application dependencies.

## Native smoke checks

Run the smoke lane against the debug build produced by the full lane. The [workflow](../.github/workflows/native.yml) records the exact environment and commands. Do not run a second instance of the preview while testing.

- On Windows use a signed-in desktop with WebView2. Leave the preview in the foreground. The check sends only navigation keys while the expected process has focus. The Windows preview requests reduced background networking and failed external hostname resolution. The harness adds a loopback proxy for the first test, checks both app switches on the browser process and samples TCP across the process tree. Only the disposable Windows CI job adds temporary per-program outbound blocks for the app and a private copy of the installed WebView2 runtime. CI repeats startup with a fresh profile and no test proxy under the same blocks. It checks for firewall drops by application ID across both launches. The check requires event collection and does not change audit policy. Local runs do not alter the firewall.
- On macOS use a GUI session with the Swift toolchain. The probe checks the executable path, owning PID and a stable on-screen window. It compares the title when macOS exposes it. No screen capture permission is required. Socket samples cover the app process only.
- On Ubuntu use the workflow's network namespace step on a disposable host. It enables only loopback, drops privileges before running project code and starts a private session bus. The smoke command refuses root or an additional network interface. It exercises X11 and Wayland separately. The X11 accessibility check requires Orca, Python GI, pyatspi, AT-SPI and Speech Dispatcher as listed in the workflow. Use only an isolated test session. Never upload raw reader output. The macOS workflow also links a test-only AppKit object after the normal smoke lane. Rebuild normally before using a local desktop binary.

Keep test traces private. A visible window alone cannot establish keyboard or screen reader support. The smoke lane has no process-only override.

Keep CodeBaseIQ local. Validate `.codebaseiq.json` and inspect `codebaseiq doctor`, `codebaseiq refs App`, `codebaseiq refs main` and `codebaseiq diff-impact --base origin/dev --json`. Rust indexing may launch Cargo compilation. Use a prepared build host for fresh indexes and deep health checks. Check changed paths directly when compiler coverage is partial.

## Journal entry

Record the ticket, revision, decisions, changed inputs, check commands and results, runner versions, evidence locations, threat impact, platform gaps, rollback and next owner action in the session. Add an unreleased entry in `changes/<ticket>.md` for consolidation at review.

For APB-1 the ticket check covers NFR-08 configuration and missing inputs, NFR-09 branch separation and review ownership, and NFR-12 separation of local output from synthetic tests. Verify binding and hook installation on each checkout. This evidence covers development controls only.
