# M0 review · APB-8

**Owner review pending. Synthetic data only.** The desktop preview, tax form and API are independent demonstrations. No vault, live adapter, agent channel or release is enabled.

The [smoke candidate](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50371731074) passed both full and smoke checks on all three hosts. Confirm the [integrated run on dev](https://github.com/yoStoobie/agent-privacy-broker/actions/workflows/native.yml?query=branch%3Adev) for the revision under review.

## Reproduce the boundary checks

1. Use a clean checkout with Node 24 and PowerShell 7.5 or newer. Run `pwsh -NoProfile -File tests/contract/verify.ps1` to check the three v1 schemas. The APB-3 run passed 369 cases.
2. Run `node --test fixtures/demo-site/test.mjs fixtures/mock-api/test.mjs tests/security/test.mjs`. Each fixture binds loopback and closes after its checks. The leakage probes use new fictional values, eight variants across seven channels, two live submission paths, a refused connection and both standalone commands. Keep captured output private.
3. On a reviewed native build host, run `node scripts/verify.mjs full`. It includes the above checks, governance, source screening, dependency checks, quality tests, frontend verification and the unsigned desktop build. Dependency retrieval and advisory checks require network access. See [development setup](../docs/DEVELOPMENT.md).
4. Run `node scripts/verify.mjs smoke` against that build in the [native test environment](../docs/DEVELOPMENT.md#native-smoke-checks). On Linux use the workflow's private network namespace and display setup. On Windows leave the test window in the foreground.
5. For an owner walkthrough on Windows, start `target/debug/apb-desktop.exe`. In the [updated dashboard](APB-51.md), expect seven navigation buttons, no value entry and no desktop approval action. Filter activity by Atlas and restore All clients. Tab to Settings and press Enter. From its heading press Shift+Tab twice and Space. Verify that Policy appears and its heading receives focus.

## Evidence for review

| Input | Result and limit |
|---|---|
| Integrated baseline | [Full checks on 9619928](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50367558348) passed on all three hosts. The smoke extension leaves app code, schemas, fixtures and dependency pins unchanged. |
| [Windows Server 2025 x64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50371731074/job/155400160321) | Full and smoke passed at `0a8f8c0`. The combined lane ran 369 schema checks, both fixture suites and the native probe. WebView2 opened. All eight buttons were reachable, Shift+Tab reversed direction, and Enter and Space moved focus to the expected headings. |
| [Ubuntu 24.04 x64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50371731074/job/155400159885) | Full and smoke passed at `0a8f8c0`. The only network interface was loopback. Both Xvfb and Weston showed a mapped preview window and a WebKit web process. The Wayland check ran with no X display and required buffer attachment and commit on the titled surface. |
| [macOS 15 arm64](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50371731074/job/155400160378) | Full and smoke passed at `0a8f8c0`. The preview owned a visible window stable over five samples. The app process had no sampled IP sockets. Separate WebKit services and short connections are outside that evidence. |
| Windows 11 interactive QA | Request `q-714671d4-99e2-490c-8ce3-335c853ffb52` passed the native build, startup, Tab, Shift+Tab, Enter and Space on a signed-in desktop. The probe uses simulated connectivity loss and 12 TCP samples spaced at least 500 ms apart. The reported 6000 ms counts scheduled waits only. Short connections, DNS and UDP could be missed. |
| Second Windows 11 worker | Request `q-231619ed-836c-4826-86a1-e871843432b7` built successfully but Windows did not give the preview foreground focus. The same binary reproduced the failure. No navigation keys were sent. The cause remains unresolved on that worker. Require a foreground-capable desktop before relying on it for input verification. |
| Reachability and drift | The desktop entry and browser mount are unchanged since the [reachability check](APB-4.md). [APB-7](APB-7.md) records the partial compiler index. The ticket and full lanes invoke the new harness. Both fixture entry points run independently. The planned broker crates remain absent. |
| Limits | The Linux test removes external interfaces for the smoke processes. The host stays online. No physical adapter was disconnected. These historical runs predate the [APB-52 accessibility and security review](APB-52.md). Use the latest integrated candidate for the decision. |

On [the first integrated run](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50378268555), Windows checkout timed out and macOS reported a reset while closing an idle connection. Both fixture tests now require a successful connection followed by an actual close. They allow a clean close or a single connection reset during shutdown. A new connection must still be refused.

## Owner decision

1. Confirm the [desktop stack and proposed Overview](../docs/adr/001-desktop-stack-and-native-ci.md) with seven sections and read-only approval status. The earlier three-host results predate APB-51.
2. Review the [license](../docs/adr/008-license.md), [protocol](../docs/adr/013-fixture-contract.md) and [leakage limits](../docs/adr/014-m0-leakage.md), including the intentional fictional field on the form.
3. Check the [requirement map](../docs/SRD.md#m0-verification-map) and [threat register and codemap](../docs/ARCHITECTURE.md). Review the conflicting Windows worker results and obtain independent security review. Record the M0 decision against the reviewed revision. Keep M0 open for failed checks or missing required evidence.

No platform support or protection of real data is claimed.

Only after explicit M0 acceptance, the next proposed PR is a review of the M1 record envelope, key-store feasibility and synthetic corruption tests. Keep signing, publication, production secrets and promotion to main disabled.
