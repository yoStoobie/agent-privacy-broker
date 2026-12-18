# M0 dashboard review · APB-51

1. Open Overview. Look for the synthetic data label, a locked vault with 12 records, three connected clients and two pending approvals handled in chat.
2. Filter Recent activity by Atlas. Two rows should remain and the totals should stay fixed. Select All clients to restore five events.
3. Tab through all seven sections. No approval queue or decision buttons should appear. Enter on Settings and Shift+Tab twice followed by Space should focus the Policy heading.

The dashboard uses fixed examples and local component state. It adds no persistence, external content, IPC, new dependencies or messaging. A future authenticated owner control in chat requires separate review under FR-007. No message text can grant access.

The [component checks](../apps/desktop/src/App.test.tsx) cover FR-014 and the [Windows smoke](../scripts/native-keyboard.ps1) checks keyboard navigation for NFR-07. Recheck the native matrix on the candidate before M0 sign-off.
