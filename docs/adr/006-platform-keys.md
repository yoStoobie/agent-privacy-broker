# ADR-006 — Owner entry, platform keys and locking

## Status, date and owner

Owner-approved synthetic design, 2026-12-19, APB-53 with [ADR-002](002-vault.md) and review addendum 1. No native readiness, signing or packaging approval.

## Context and affected requirements

[FR-001, FR-002, FR-016, FR-018 and NFR-01/02/04](../SRD.md) require a local, owner-only path. The M0 dashboard has no authority to unlock or accept values. Native smoke results do not establish store security or reliable lock detection.

## Options, decision and rationale

Propose explicit enrollment of a local OS-protected item holding only the password-wrapped master envelope. A random vault binding identifies one exact item. Require successful read-back and authentication before activating a new vault. Never overwrite or recreate an existing item on error. A password-only copy would bypass store failure. OS-only unlock would let possession of an unlocked session substitute for the password. Neither is a fallback. The owner must accept that losing either requirement can permanently prevent access.

Use a trusted native form for synthetic setup and edits. Keep values out of React, web storage, generic Tauri commands, chat, MCP, clipboard, autocomplete, diagnostics and notifications. Authenticate the owner surface by the native process and transport, never by a supplied name. Restrict IPC to the enrolled owner and verified application identity, with bounded typed requests. If isolation cannot be established, disable the operation. Validate type, length, classification, version and ownership inside the broker. Outside trusted entry return only opaque references and safe status. Do not add a read-value operation. Clear drafts on cancel, lock, navigation and process exit.

Clear pending input and composition on failure, cancellation or lock. Reset idle time only for deliberate input in the authenticated foreground native form before expiry. Exclude focus alone, webview events, timers, background activity and agent traffic.

### Proposed native matrix

| Native target | Enrollment and availability | Lock probes and negative cases |
|---|---|---|
| Windows 11 x64, interactive user | [DPAPI](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata) current-user protection, never machine scope. Keep only the protected blob in an owner-restricted local path. Check profile, owner and ACL. | Register for [WTS session changes](https://learn.microsoft.com/en-us/windows/win32/termserv/wm-wtssession-change) for the correct session. Test lock, disconnect, switch, suspend, missing profile, different user, corrupt blob, changed ACL and failed registration. Server smoke cannot substitute. |
| macOS current and prior, Apple Silicon and supported Intel | Evaluate the [data protection Keychain](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains) with private app access group, synchronization disabled and [device-only unlocked access](https://developer.apple.com/documentation/security/ksecattraccessiblewhenunlockedthisdeviceonly). Verify actual identity and entitlement requirements on each build. | Test sleep, [session deactivation](https://developer.apple.com/documentation/appkit/nsworkspace/sessiondidresignactivenotification), screen lock separately, denied prompt, locked keychain, unsigned or changed identity, deleted item and unavailable entitlement. Session deactivation alone cannot demonstrate screen lock. |
| Ubuntu 24.04 x64, Wayland and X11 separately | Evaluate a local [Secret Service](https://specifications.freedesktop.org/secret-service/latest/) implementation on the owner session bus. Require verified service identity, encrypted transfer and private persistent collection. Use only opaque lookup attributes. | Verify actual desktop lock alongside [logind session signals](https://www.freedesktop.org/software/systemd/man/latest/org.freedesktop.login1.html), inactivity and suspend. A hint alone is insufficient. Test headless login, missing bus or service, replacement, locked collection, dismissed prompt, duplicate items and X11 input exposure. |

Use only disposable synthetic accounts and isolated test stores. Check create, restart locked, intentional unlock, edit, relock, reopen and removal on every target. Verify that another user and an untrusted same-user client cannot act as the owner. Treat missing isolation, unsupported packaging, unverified lock coverage or ambiguous store identity as unavailable on that configuration. No service startup, package installation, permission relaxation or alternate storage to rescue a failed test.

### Lock behavior

Start locked on every launch. Check store and session health before opening and before protected use. Deny on missing, denied, locked, deleted, corrupt, timed-out or unavailable items. On failure or loss of the event source enter the locked state. Require new deliberate owner unlock after recovery. OS unlock and wake never unlock the vault.

Use a monotonic five-minute default idle deadline. Only verified owner activity while unlocked can reset it. Check expiry before accepting activity. At explicit lock, expiry, supported OS lock, session loss or suspend, close admission and invalidate the unlock epoch under the same barrier as commit. Cancel pending work, invalidate outstanding access, clear views and drafts, release handles and zeroize owned keys and buffers. Reject late completions including unlock callbacks. A commit already completed stays committed. Reconcile an unknown outcome on authenticated reopen without replay.

## Security consequences and residual risks

Same-user malware, accessibility tools, screen capture, compromised native services, swap and memory copies remain risks. Store access alone cannot prove owner presence. Keep signed package identity, upgrades, uninstall behavior and native binding dependencies open for review. Do not remove a store item automatically during uninstall.

**FR-016 stays open.** The [M0 investigation](../../changes/APB-52.md#windows-connection-investigation) did not attribute the original Windows peer. WebView2 flags and CI-only blocks cannot establish offline behavior in deployment. macOS sampling omitted separate WebKit services. For each native target exercise setup through relock offline, then assess attributed network attempts from the app, helpers, webview and store services in an authorized isolated environment. Retain counts and coverage gaps only. No new egress, telemetry or listener is requested.

## Verification, platform gaps and review

APB-10 must run controlled-clock cases at 299, 300 and 301 seconds, with and without owner activity, including agent traffic, lock during edit, delayed store replies, process death and no replay after restart. APB-11 must check keyboard flow, named controls, forced colors, focus on lock, back navigation and reader announcements for leaks. APB-12 must correlate redacted results with OS, architecture, display session, package identity, store backend and build revision. Mark unsupported combinations and automation gaps explicitly. No target has passed these tests yet.

### APB-10 verification plan

See the [APB-10 evidence map](../../changes/APB-10.md). This verification work does not enable a native owner surface or a real store for the desktop.

For the isolated Windows probe, the item contains the 62 bytes of ADR-002 wrap context followed by its 107-byte sealed wrap. Reject any other size, profile or context. Retain the binding and a SHA-256 digest in process to check exact item continuity. A new process needs separately authenticated enrollment state. The fixed synthetic text probe uses an ASCII type and classification prefix followed by a colon-delimited label and synthetic value, entirely inside the schema 2 plaintext. The encrypted index and suite stay unchanged.

The starting revision is [APB-9](../../changes/APB-9.md), merged as `2c9796c`. Its synthetic provider and migration probe establishes no owner identity. Keep external callers outside the owner path. A successful store read alone cannot authorize an edit.

Before enrollment or unlock, subscribe to the session events below, then recheck the current session to catch a change during registration. Require the enrolled user, interactive session and verified application identity together. Bind the native form to the process and window that created it. Reject a second same-user process, a recycled process ID, webview input and caller-supplied identity. Invalidate outstanding work on subscription loss or identity change. Recheck after every asynchronous reply and before protected use.

| Target | Identity to verify | Events and negative control |
|---|---|---|
| Windows 11 | Match the process token user SID and logon session to the enrolled profile and the native window's owning process. Check the protected file owner and ACL independently. | Register [WTS notifications for this session](https://learn.microsoft.com/en-us/windows/win32/api/wtsapi32/nf-wtsapi32-wtsregistersessionnotification) and observe suspend through [power broadcasts](https://learn.microsoft.com/en-us/windows/win32/power/wm-powerbroadcast). Exercise lock and disconnect with the store still readable. |
| macOS | Check the active console user, app signing identity and effective Keychain access group. Test the unsigned build as a denial case. | Observe workspace sleep and session deactivation. Require separate evidence of actual screen lock. Leave the target unavailable if that signal cannot be verified. |
| Ubuntu | Resolve the session bus service to its unique owner and verify its credentials and expected application identity. A matching UID alone is insufficient. | Watch service owner changes, logind session removal, activity and preparation for sleep. Verify the desktop's actual lock independently on Wayland and X11. Replace the service during a pending read and reject its reply. |

| Requirement | Controlled sequence | Required result |
|---|---|---|
| FR-001 | In separate runs advance a monotonic clock from unlock to 299, 300 and 301 seconds. Repeat with agent traffic and with deliberate owner input at 299. | Only the owner input before expiry moves the deadline to 599. At the exact deadline, expire before processing input. A wall-clock change never extends access. |
| FR-002 | Begin an edit, pause before commit, lock, unlock deliberately, then release the old edit. Repeat with stale versions, malformed fields and deleted references. | Reject the old operation even after unlock. Reopen and verify the last committed snapshot. A valid edit advances its version once. Expose only opaque references and safe status. |
| FR-018 | Delay a store reply across lock, a newer unlock attempt or item replacement. Repeat with denied, missing and unavailable stores. | Discard stale results and clear transient material. A failed current attempt stays locked. Never create an item during recovery. |
| NFR-04 | Terminate before commit and after commit but before acknowledgment. Restart and deliver a prior completion. | Start locked, authenticate again and reconcile the persisted generation. Do not replay either request. |

Record pass, fail or unavailable separately per configuration. A disabled target earns no pass. APB-10 and APB-11 must exercise offline setup through lock. Unexpected external activity fails and incomplete attribution stays open.

## Rollback

Withdraw the draft or disable enrollment and access for an affected platform. Preserve existing protected items and ciphertext for explicit owner recovery. Never switch to plaintext or a weaker unlock mode.

Keep destructive removal separate from lock and uninstall. Test removal and re-enrollment only in disposable stores with explicit confirmation and fresh identities.
