# Synthetic demo site fixture

From the repository root, run `node fixtures/demo-site/server.mjs` with Node.js 26.2.0. It opens an ephemeral IPv4 loopback port, requests the form, makes the one fixed submission, prints only `succeeded` on success and shuts down. It needs no arguments, configuration, credentials or external services. Use synthetic data only.

The test harness calls `startDemoSite(log)` for an isolated instance and `close()` when finished. `GET /` serves one visibly fictional tax form whose fields are read-only and hold a generated in-memory synthetic marker. The page has no scripts, no remote content and a local-only CSP (`default-src 'none'; form-action 'self'`). `POST /submit` accepts only `application/x-www-form-urlencoded`, the exact loopback Host and port, an `Origin` equal to that loopback origin, and the exact fixed field names, order, values and Content-Length. There are no query parameters.

The page uses a same-origin referrer policy to retain the loopback Origin on form submission. The [Fetch standard](https://fetch.spec.whatwg.org/#append-a-request-origin-header) specifies when a browser sends a null origin. The fixture rejects null origins.

Rejected submissions return HTTP 403 with the fixed [v1 denied receipt](../../schemas/v1/examples.json). Success returns HTTP 200 with the fixed succeeded receipt. Only the receipt state is logged. The HTTP parser may close malformed or oversized connections without a receipt.

## Limitations and threat impact

- The marker is fictional, grants no authority and must never be replaced with real data. The fixture provides no authentication or production isolation.
- Other local processes can reach the loopback port while it runs, and any local client can read the page and replay the fixed submission. The Origin check protects only against browser cross-site posts.
- Nothing is persisted, forwarded or logged beyond fixed receipt states. Real browser automation, redirects and frame checks remain M3 work.

## Verification

Run `node scripts/verify.mjs ticket` for changes here. It runs [the fixture tests](test.mjs).

| Requirement | Fixture evidence |
|---|---|
| FR-009 | Build the submission from the served fields. Reject incorrect host, origin, method, path, field and size. Real browser adapter work remains in M3. |
| FR-011, NFR-01 | Responses equal validated receipts. Generated canaries stay out of headers, receipts and logs. The fictional marker is visible in the form itself. |
| FR-016, NFR-12 | Standalone rehearsal, loopback address, no external dependencies, synthetic data, idle socket closure and refusal after shutdown. |
