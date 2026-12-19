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
- No Tauri plugins and no custom commands. An empty capability set grants the webview no IPC permissions. The CSP in `tauri.conf.json` is `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Tauri may append nonces or hashes to script and style sources at build time, which is not yet inspected. No remote assets, fonts or application telemetry. The system webview has its own network behavior. No storage and no data-entry fields. Unavailable operations are labelled and inert.
- APB-51 reflects owner feedback on FR-014. Seven sections remain keyboard accessible. Overview shows synthetic vault, client and pending counts plus a filterable event table. Setup, Vault, Clients, Audit, Policy and Settings are inert previews. Each section shows a synthetic data label and receives heading focus on navigation. Operation decisions belong in a trusted owner control in chat. M0 has no such connection.
- The Tauri crates are used directly through `cargo`; `@tauri-apps/cli` and `@tauri-apps/api` are not needed because the preview has no IPC and no `tauri build` bundling.
- Dependencies are limited to the stack plus test and lint tooling: vitest with jsdom and Testing Library, eslint with typescript-eslint and the jsx-a11y plugin. Each addition needs lockfile review and an advisory check before install. Release builds, signing and installers stay out of scope.
- `scripts/native-check.mjs` runs formatting, type checking, lint, unit tests, the frontend build and size check, Clippy and the native debug build. The [smoke lane](../DEVELOPMENT.md#native-smoke-checks) uses a platform-specific window check. Process lifetime alone cannot satisfy the gate.

### Native CI and smoke scope

| Target | Native signal | Connectivity check |
| --- | --- | --- |
| Windows x64 | Titled WebView2 window, all seven navigation buttons in Tab order, Enter on Settings, Shift+Tab and Space on Policy. Require the preview in the foreground before every key. | Sample TCP across the process tree. Hosted CI also blocks outbound connections for the app and private runtime during smoke |
| Ubuntu 24.04 x64 on X11 | Viewable Xvfb window with expected PID, size and title plus WebKit web process | Run the app and fixture lane in a network namespace with only loopback |
| Ubuntu 24.04 x64 on Wayland | Match the titled top-level surface to a configure acknowledgement, buffer attachment and commit under Weston with no X display. Require a WebKit web process. | Same isolated namespace as X11 |
| macOS 15 arm64 | Match the executable and PID to a stable on-screen window. Compare title when available. [Apple documents title redaction](https://developer.apple.com/videos/play/wwdc2019/701/). | Sample IP descriptors for the preview process |

Use the [hosted runner matrix](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) and check [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) on each target. Pin any third-party actions to reviewed commit hashes. Keep build jobs free of signing credentials and release steps. Record Wayland and X11 coverage separately. See APB-7 for CI implementation.

The Windows [preview configuration](../../apps/desktop/src-tauri/tauri.conf.json) passes `--disable-background-networking` and `--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost"` through [Tauri's Windows browser arguments](https://v2.tauri.app/reference/config/#additionalbrowserargs). The preview uses bundled content and has no need for external DNS. The loopback proxy stays in the smoke harness. Shipping a proxy setting would risk passing traffic to a local listener. The app does not change firewall or user settings.

The smoke check verifies both switches on the browser process. [WebView2 flags](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/webview-features-flags) are development controls. Runtime updates can change their behavior. They cannot enforce isolation against IP literals, system services or a compromised host. Do not rely on them for a real-data release.

## Security consequences and residual risks

The webview has no configured IPC capabilities. CSP restricts content and connections. A Windows run observed an unattributed peer with only resolver and proxy restrictions. Hosted CI now applies outbound firewall rules only to the preview and a private runtime copy, verifies the child image path and removes the rules after the smoke test. Both proxy-simulated and ordinary startup run under the same blocks with separate profiles. Existing Windows Filtering Platform drop records are checked by application ID without changing audit policy. Neither the finite event history nor TCP sampling establishes that unrestricted launches are silent. The Windows probe can miss short connections, UDP and DNS. macOS WebKit services run separately and fall outside the descriptor sample. Linux isolation applies to network interfaces in the test namespace. The host stays online. These checks do not simulate unplugging a physical adapter. Wayland protocol events are evaluated in memory and discarded. No screenshots, raw window lists or traces are published.

## Verification, platform gaps and review

Review the [M0 evidence](../../changes/APB-8.md) and exact revision before signing off. [APB-52](../../changes/APB-52.md) adds X11 keyboard and Orca checks in a private session, plus a separate macOS keyboard probe after ordinary startup. Only the disposable macOS runner links the AppKit test object. It sends events to the preview window and checks focus with fixed expressions. The macOS probe adds no input permission, runtime switch or bridge to the delivered app. Manual assistive technology review and the wider release matrix remain separate.

## Rollback

For the Windows network restriction, revert the browser arguments and matching startup assertions together. No machine settings require removal.

Revert the APB-4 change and its generated-output ignore rule. Retain unrelated application and tooling changes.
