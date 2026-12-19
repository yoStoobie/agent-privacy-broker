# M0 accessibility and security review

Review the exact dev revision linked in Lyra APB-52 and the associated Native preview run. Require every applicable step to pass. [APB-8](APB-8.md) describes the earlier evidence and [APB-51](APB-51.md) gives the dashboard walkthrough.

## Accessibility scope

- Windows WebView2 checks Tab order, Shift+Tab, Enter and Space with a foreground guard. For the manual forced-colors check, open the synthetic preview with the WebView2 high-contrast flag scoped to a separate profile. Check the selected section, focus ring, disabled operations, status labels, filter and table.
- Ubuntu runs Xvfb and Weston in a loopback-only namespace. A separate private X11 display and session bus run the GTK HighContrast preview with Orca. Check all seven button focus states via AT-SPI and require the expected headings after activation. Check Orca's generated speech for Settings and Policy. Read speech markers through a private terminal and emit only fixed results.
- macOS checks the ordinary executable and window first. The CI-only relink sends AppKit keyboard events with tabbing to controls enabled, then reads the focused element in the actual webview. Require forward and reverse navigation plus heading focus after Enter and Space.

Generated speech does not demonstrate audio quality. These checks do not cover VoiceOver, Narrator, Wayland keyboard input, physical devices or a manual usability study.

## Owner security decision

1. Inspect [the as-built boundaries](../docs/ARCHITECTURE.md#2a-m0-as-built-view) and [desktop permissions](../apps/desktop/src-tauri/tauri.conf.json). The dashboard uses fixed records. The client filter changes local state only. Review the absence of custom commands, granted capabilities, remote resources, credential entry and actual chat approvals.
2. Inspect [the fixture contract](../docs/adr/013-fixture-contract.md) and [leakage limits](../docs/adr/014-m0-leakage.md). The fictional marker is intentionally visible on the form. Both fixtures use ephemeral IPv4 loopback ports, fixed receipts and status-only logs. The browser form allows ordinary browser headers and rejects proxy routing, cookie and authorization headers. The mock API has a stricter header allowlist. Neither fixture authenticates local callers.
3. Review the exact full and smoke results, advisory coverage, [threat register](../docs/ARCHITECTURE.md) and unresolved platform limits, including the earlier secondary Windows worker focus failure. The macOS socket sample excludes separate WebKit services. An earlier Windows sample reported one non-loopback peer without enough detail to identify its source. Review this unresolved limitation before acceptance. Temporary outbound restrictions on the CI preview and private WebView2 runtime demonstrate offline operation only. See [Microsoft’s WebView2 privacy notes](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy). No production data, release or isolation guarantee is in scope.
4. Record a human decision on the candidate revision. Automated checks and agent reviews cannot grant sign-off. Keep M0 open if a required check fails. Promotion to main requires separate approval.

## Windows connection investigation

The [first failure](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50407881738/job/155526605800) counted one distinct peer. Its output cannot distinguish an attempted connection from an established one, an inbound connection or a misattributed process. No destination or payload was retained in the report.

Three fresh profiles on win-qa-06 under the original resolver and proxy settings yielded 222 TCP snapshots over three 27-second observations without reproducing the peer. The [hosted Windows comparison](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50421798857/job/155573673368) started the preview with and without the test proxy and resolver settings under identical outbound firewall rules. Both passed keyboard and TCP checks. Neither query returned an outbound drop for the two executable paths.

The [baseline audit](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50433194254/job/155611447513) reported four TCP binds, two loopback TCP events and four UDP binds from WebView2 in each startup mode. The [restricted preview audit](https://github.com/yoStoobie/agent-privacy-broker/actions/runs/50436111349/job/155621036586) recorded four WebView2 UDP binds and no TCP activity in either mode. Neither audit recorded non-loopback outbound activity for the preview or private runtime. A bind reserves a local endpoint and does not imply a transfer. Both audits verified restoration of the prior connection audit policy. The audit ran only for this investigation on disposable Windows CI.

The [preview settings](../apps/desktop/src-tauri/tauri.conf.json) now request reduced background networking and failed hostname resolution except for localhost. The first attempt to set these switches through the environment failed the process check. Passing them through Tauri's Windows configuration passed it. See the [decision and limits](../docs/adr/001-desktop-stack-and-native-ci.md).

The [Windows probe](../scripts/native-windows-ci.ps1) reads existing [Windows Filtering Platform events](https://learn.microsoft.com/en-us/windows/win32/api/fwpmtypes/ns-fwpmtypes-fwpm_net_event_enum_template0) in memory. A reported drop for either application, disabled event collection or an unreadable query fails the check. The history is bounded and may omit events. These observations do not show that all attempts were logged, identify the original peer, cover OS services or enforce isolation outside CI. Keep FR-016 open.

Roll back the APB-52 changes together if needed. The app requires no migration or installed accessibility service.
