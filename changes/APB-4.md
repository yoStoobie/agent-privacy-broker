# APB-4 · Offline desktop preview

The owner can inspect eight views without entering data. FR-014 lists seven screens. Overview is the proposed eighth view. All planned operations remain disabled. [ADR-001](../docs/adr/001-desktop-stack-and-native-ci.md) is pending owner review.

## Verification

| Requirement | Check | Evidence |
| --- | --- | --- |
| FR-014 | Six React tests cover navigation structure, focus, preview copy, disabled operations and absent inputs | 6 passed on Windows |
| FR-014, NFR-07 | Windows UI Automation checks Tab order, Enter on Settings and focus movement in the preview | All eight buttons reached in order. Enter moved focus to Settings. |
| FR-016, NFR-04 | Restrictive CSP, bundled assets, remote reference check, WebView2 startup under simulated connectivity loss and sampled TCP | Window and WebView2 present. No non-loopback TCP in the six-second sample. |
| NFR-03 | No registered commands or plugins. Local generated capabilities were empty. Same-user process access remains outside this preview. | Static inspection only |
| NFR-06 | Native debug build on Windows. Linux QA lacks required tooling. No macOS evidence yet. | Windows passed |
| NFR-08 | Exact pins, frozen install, formatting, Clippy, type checks, lint and 400,000-byte frontend limit | Passed on Windows |

Windows QA job `q-c5ded865-90be-44cf-bba5-bdeb8e164c59` ran on a signed-in desktop on 2026-12-18 with Node 24.21.0, pnpm 11.29.1 and Rust 1.99.0. The bundle was 221,400 bytes. The first job on another worker lost contact and supplied no usable evidence. The native check also verifies that packaged HTML contains no remote origins. A separate reachability check passed for `apps/desktop/src` after declaring the browser entry used by Vite.

Screen readers, high contrast, Space activation and a fully disconnected startup require separate verification. The Windows test observes TCP at intervals and can miss short connections, DNS and UDP. A passing Windows run gives no Linux or macOS assurance.

## Setup

Use Node 24 or newer with Corepack and a Rust toolchain with rustfmt and Clippy. On a prepared build host run the following from the repository root.

```sh
corepack pnpm install --frozen-lockfile --ignore-scripts
corepack pnpm --filter @apb/desktop build
cargo run --locked -p apb-desktop
```

For the ticket check, set `APB_QA_TICKET=APB-4` in the local process environment and run `node scripts/verify.mjs ticket`. Git history stays in the checkout. The native step submits `node scripts/native-check.mjs && node scripts/native-smoke.mjs` to the Windows QA desktop queue and waits. Optionally set `APB_QA_WORKER` to the admitted Windows worker ID. If monitoring loses contact, keep the ticket variable and run `node scripts/native-check.mjs --wait <request-id>` to check the original result. Compare the source snapshot with the current inputs before reusing it. Without the ticket variable, the native step runs on the current host.

## Dependency review on 2026-12-18

- Cargo pins Tauri 2.13.1 and tauri-build 2.8.1. All 377 crates.io archive hashes matched. The review screened 55 cached build scripts. OSV returned no matches for these pins.
- The desktop manifest pins React 19.3.1, Vite 8.4.4, TypeScript 6.0.3 and Vitest 5.1.2. The pnpm audit and OSV returned no matches for 325 npm dependencies. Review covered 260 cached package indexes and 7,050 file hashes plus 65 registry archive hashes. Publishing scripts and workflow definitions accounted for references to tokens. ESLint 9.39.5 is deprecated.
- Corepack pins pnpm 11.29.1 by SHA-512. The npm signature and archive hash matched. OSV returned no matches for its 22 packaged manifests. Avoid the runner default pnpm 10.28.1 ([advisory](https://github.com/advisories/GHSA-c59q-g84q-2gj5)) and the initial pnpm 11.28.10 whose bundled tar 7.5.22 has a [high-severity advisory](https://github.com/advisories/GHSA-25mm-r35j-6hgm).
- The editor started a local Cargo check during preparation. It was stopped and excluded from verification. Static screening cannot establish the behaviour of every binary. Refresh advisory checks before installation.

| Input | SHA-256 of the reviewed Windows file |
| --- | --- |
| Cargo.lock | `4B4BA73FAEE9EF707E33456CEF66E9AA591831369C3F4DDAF47A1117CF1D3025` |
| pnpm-lock.yaml | `59D37CC71963234239A814EEE3624CFB9B61134B3B3A055B38CF88FD7C2CEF62` |
