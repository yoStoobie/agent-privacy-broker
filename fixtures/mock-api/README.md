# Synthetic API fixture

From the repository root, run `node fixtures/mock-api/server.mjs` with Node.js 26.2.0. It opens an ephemeral IPv4 loopback port, makes one local request, prints only `succeeded` on success and shuts down. It needs no arguments, configuration, credentials or external services. Use synthetic data only.

The test harness calls `startMockApi(log)` for an isolated instance. Send one `POST /fixture/check` per connection using the exact loopback Host and port, `text/plain`, and the generated marker as the entire body with its exact Content-Length. There are no query parameters. The marker is fictional and grants no authority. Keep it in memory and call `close()` when finished.

The fixture returns HTTP 200 or 403 with a fixed [v1 example receipt](../../schemas/v1/examples.json). Receipt IDs are reused in this simulation. The HTTP parser may close malformed connections without a receipt. No request headers, bodies or errors are forwarded or logged. Other local processes may reach the port during a test. This fixture provides no authentication, credential handling or production isolation.

## Verification

Run `node scripts/verify.mjs ticket` for changes here. It validates the contract examples and runs [the fixture tests](test.mjs).

| Requirement | Fixture evidence |
|---|---|
| FR-010 | Fixed method, route, host and body. Reject missing, wrong or oversized markers, parameters and unexpected headers. Real adapter work remains in M4. |
| FR-011, NFR-01 | Compare responses to validated receipts, check generated canaries against headers, and allow only fixed status logs. |
| FR-016, NFR-12 | Exercise the standalone rehearsal, loopback address, idle socket closure and refusal after shutdown. |
