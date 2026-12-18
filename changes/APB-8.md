# M0 review · APB-8

**Owner review pending. Synthetic data only.** The desktop preview, tax form and API are independent demonstrations. No vault, live adapter, agent channel or release is enabled.

## Reproduce the boundary checks

1. Use a clean checkout with Node 24 and PowerShell 7.5 or newer. Run `pwsh -NoProfile -File tests/contract/verify.ps1` to check the three v1 schemas. The APB-3 run passed 369 cases.
2. Run `node --test fixtures/demo-site/test.mjs fixtures/mock-api/test.mjs tests/security/test.mjs`. Each fixture binds loopback and closes after its checks. The leakage probes use new fictional values, eight variants across seven channels, two live submission paths, a refused connection and both standalone commands. Keep captured output private.
3. On a reviewed native build host, run `node scripts/verify.mjs full`. It includes the above checks, governance, source screening, dependency checks, quality tests, frontend verification and the unsigned desktop build. Dependency retrieval and advisory checks require network access. See [development setup](../docs/DEVELOPMENT.md).
4. On a prepared interactive Windows 11 desktop, run `node scripts/verify.mjs smoke` against that build. To inspect the app locally, start `target/debug/apb-desktop.exe`. Expect a design preview with eight navigation buttons, no value entry and disabled operations. Tab through the buttons and press Enter on Settings. Focus should move to its heading.

## Evidence for review

| Input | Result and limit |
|---|---|
| Native builds on dev at `60d3c6b` | [Hosted matrix](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50364269382) passed Windows Server 2025 x64, Ubuntu 24.04 x64 and macOS 15 arm64. This establishes the build baseline before the new leakage checks. Review the full lane on the [candidate revision](https://github.com/yoStoobie/agent-privacy-broker/actions/workflows/native.yml?query=branch%3Adev) separately. |
| Windows 11 interactive QA | [APB-4](APB-4.md) and [APB-7](APB-7.md) record the unchanged app and native probes. The window, WebView2, Tab order and Enter focus passed. No remote TCP was observed in a six-second sample with simulated connectivity loss. Short connections, DNS and UDP could be missed. |
| Reachability and drift | The desktop entry and browser mount are unchanged since the [reachability check](APB-4.md). [APB-7](APB-7.md) records the partial compiler index. The ticket and full lanes invoke the new harness. Both fixture entry points run independently. The planned broker crates remain absent. |
| Residual verification | No complete physical disconnection test, screen-reader signoff, Ubuntu Wayland or X11 smoke, macOS interactive smoke, or release matrix. The Windows worker lacks PowerShell 7 for the combined smoke command. Component evidence alone cannot authorize promotion. |

## Owner decision

Review the [requirement map](../docs/SRD.md#m0-verification-map), [threat register and codemap](../docs/ARCHITECTURE.md), [desktop stack and proposed Overview](../docs/adr/001-desktop-stack-and-native-ci.md), [license](../docs/adr/008-license.md), [protocol](../docs/adr/013-fixture-contract.md) and [leakage limits](../docs/adr/014-m0-leakage.md). Obtain independent review of the security boundary. Keep M0 open for failed checks or missing required evidence. No platform support or protection of real data is claimed.

Only after explicit M0 acceptance, the next proposed PR is a review of the M1 record envelope, key-store feasibility and synthetic corruption tests. Keep signing, publication, production secrets and promotion to main disabled.
