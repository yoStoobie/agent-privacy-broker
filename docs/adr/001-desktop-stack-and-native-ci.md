# ADR-001: Desktop stack and native CI plan

## Status, date and owner

Claude Code proposed this decision for APB-4 (M0.2a) on 2026-12-18. Owner review is pending.

## Context and affected requirements

The design has no runnable owner surface. M0.2a needs an offline, keyboard-accessible desktop preview with no private data. It must show scope only. Affected: FR-014, FR-016, NFR-03, NFR-04, NFR-06, NFR-07, NFR-08.

The workspace targets Tauri 2.13.1 and React 19.3.1. The [change record](../../changes/APB-4.md) lists toolchain versions, security checks and platform coverage. TypeScript 6.0.3 satisfies typescript-eslint 8.76.0. The accessibility plugin supports ESLint through version 9, so its deprecated 9.39.5 release remains a maintenance risk.

## Options, decision and rationale

1. Tauri 2 with React, TypeScript and Vite, in Cargo and pnpm workspaces (chosen). Matches the ticket and docs/IMPLEMENTATION.md. Native webview, small bundle, capability-based permissions.
2. Electron. Rejected: larger bundle and a broader default attack surface.
3. Tauri 3 alpha. Rejected: pre-release.

Decisions:

- `Cargo.toml` and `pnpm-workspace.yaml` at the root. The app lives in `apps/desktop` (UI) with the Rust shell in `apps/desktop/src-tauri`.
- Pin direct dependencies and commit both lockfiles. Corepack verifies the SHA-512 pin for pnpm 11.29.1. Use frozen installs with lifecycle scripts disabled. See the change record for the two superseded toolchains.
- No Tauri plugins and no custom commands. An empty capability set grants the webview no IPC permissions. The CSP in `tauri.conf.json` is `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Tauri may append nonces or hashes to script and style sources at build time, which is not yet inspected. No remote assets, fonts or telemetry. No storage and no data-entry fields. Unavailable operations are labelled and inert.
- Eight views: an overview plus the seven FR-014 screens (setup, vault, clients, approval queue, audit, policy, settings). The sources do not name an eighth view, so the overview is an assumption for the owner to confirm. Each view carries a "Preview, unavailable" status. Selecting one changes content and moves focus to its heading.
- The Tauri crates are used directly through `cargo`; `@tauri-apps/cli` and `@tauri-apps/api` are not needed because the preview has no IPC and no `tauri build` bundling.
- Dependencies are limited to the stack plus test and lint tooling: vitest with jsdom and Testing Library, eslint with typescript-eslint and the jsx-a11y plugin. Each addition needs lockfile review and an advisory check before install. Release builds, signing and installers stay out of scope.
- `scripts/native-check.mjs` runs formatting, type checking, lint, unit tests, the frontend build and size check, Clippy and the native debug build. On Windows `scripts/native-smoke.mjs` launches the binary with child-only resolver and proxy restrictions, checks its titled window and WebView2 helper, and samples non-loopback TCP connections. `scripts/native-keyboard.ps1` checks traversal of all eight buttons and focus after Enter on Settings. The probe requires an interactive desktop and stops if the preview loses the foreground. Space, screen reader use and high contrast require separate checks.

### Native CI plan

| Job | Runner | Command | Status |
| --- | --- | --- | --- |
| native-check | windows-2025 (x64) | `node scripts/native-check.mjs` | planned |
| native-check | ubuntu-24.04 with GTK and WebKit 4.1 | same | planned |
| native-check | macos-15 (Apple Silicon) | same | planned |
| native-smoke | Windows interactive desktop | `node scripts/native-smoke.mjs` | QA |
| native-smoke | Ubuntu and macOS | Require platform-specific UI and connectivity checks | open |

Use the [hosted runner matrix](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) and check [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) on each target. Pin any third-party actions to reviewed commit hashes. Keep build jobs free of signing credentials and release steps. Record Wayland and X11 coverage separately. See APB-7 for CI implementation.

## Security consequences and residual risks

The webview has no configured IPC capabilities. CSP restricts content and connections. Neither CSP nor simulated connectivity loss isolates the process. The Windows probe can miss short connections, UDP and DNS. Verify physical disconnection separately. Other platforms can report process lifetime only when explicitly requested.

## Verification, platform gaps and review

Run the Windows checks on a signed-in desktop worker. Ubuntu needs GTK, WebKit and a display. Apple Silicon requires a separate macOS runner. Require independent evidence for each claimed platform.

## Rollback

Revert the APB-4 change and its generated-output ignore rule. Retain unrelated application and tooling changes.
