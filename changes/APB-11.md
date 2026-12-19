# APB-11 — Owner guidance and lock state

[ADR-006](../docs/adr/006-platform-keys.md) requires a verified native owner surface. The webview stays locked and cannot accept a draft, unlock the vault, approve a request or retrieve a record. The overview shows a fictional empty chat queue. Its status comes from local fixtures and does not assert the health of a device store.

| Requirement | Check | Limit |
|---|---|---|
| FR-001 / FR-002 | [Desktop tests](../apps/desktop/src/App.test.tsx) navigate away and reopen Setup and Vault. Both describe the locked state, with no editable controls. | No enrollment or editing through the webview. |
| FR-014 | Check seven named sections, a zero count independent of the activity filter and no approval buttons. | No live client or chat transport. |
| NFR-07 | Focus moves to the section heading with a lock description. The native preview checks retain their [existing limits](APB-52.md). | Automated focus checks cannot establish actual screen-reader speech or high-contrast usability. |

## Hosted Windows verification

The [native controls](../scripts/native-owner-windows.c) use system buttons and fixed status text in the disposable Windows test only. The [driver](../crates/vault/src/native.rs) checks the expected control activation before continuing with APB-10 operations. It exercises an empty vault, add, edit, delete, cancellation, explicit lock, controlled idle expiry, an injected session lock during editing and a fresh unlock. The driver checks focus, the dialog tab sequence and targeted Space messages. The UI never receives the fictional field or password. No text draft exists to recover on cancel or reopen.

The harness scripts the choices and uses generated or fixed synthetic data. It does not prove free-form input handling, composition cleanup, trusted human identity, physical key delivery, real OS lock delivery, or a persistent owner workflow. Window messages confer no authority in the shipping preview. The macOS and Linux owner surfaces remain unavailable. Keep unavailable stores disabled. No signing, policy changes, new dependency, notifications or storage migration. Rollback restores the prior preview and removes the matching checks without touching stored data.
