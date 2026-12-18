# Competitive landscape, positioning and public launch

Research snapshot: 2026-12-18. Based on vendor documentation and public repositories, not hands-on testing, exhaustive market search, license audit or patent analysis. Vendor claims do not establish security guarantees.

| Existing solution | What's similar | Implication |
|---|---|---|
| 1Password for Agents / Secure Agentic Autofill | Agent requests login; human approves; password/OTP injected directly in browser; supported integrations | Closest match to original login concept; do not claim novelty. Broader structured private-data operations and transparent open-source design are proposed differentiators. |
| Infisical Agent Vault / Agent Proxy | Credentialed service proxy with scoped rules; open-source Agent Vault repository MIT except enterprise folder; vendor recommends hosted/current offering | Direct competition for API credential brokering; focus on desktop consent and private personal fields, not merely proxy. |
| Wundervault Agent Vault | Local broker for API/SSH/wallet operations, MCP clients, secrets not returned to model | Local-first MCP pattern already exists; investigate differences before claiming uniqueness. |
| Browser Use sensitive_data / Pydantic harness | Placeholder substitution at action time; domain scoping, documented vision/extraction caveats | Useful baseline, but not a standalone independent approval/policy broker. |
| Traditional vaults and OS key storage | Encryption, managed secrets and key wrapping | Potential backends, not replacement for purpose-specific agent operation policy. |

## Primary sources

- 1Password for Agents: https://1password.com/personal-ai-agent-integrations
- 1Password Secure Agentic Autofill: https://1password.com/blog/closing-the-credential-risk-gap-for-browser-use-ai-agents
- Infisical Agent Vault: https://infisical.com/platform/agent-vault
- Infisical Agent Proxy: https://infisical.com/blog/agent-proxy
- Infisical open-source repo: https://github.com/Infisical/agent-vault
- Wundervault: https://www.wundervault.com/for-agents
- Browser Use examples: https://github.com/browser-use/skills/blob/main/open-source/references/examples.md
- Pydantic browser-use secrets and caveats: https://pydantic.dev/docs/ai/harness/browser-use/
- OWASP secret management: https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html
- MCP security best practices: https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/docs/2026-07-28/tutorials/security/security_best_practices.mdx
- Tauri distribution: https://v2.tauri.app/distribute/
- Chrome native messaging: https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging

## Proposed differentiation

Build an openly reviewable privacy operation broker rather than another generalized password manager. Structured personal data (identifier, date, private field) and credential operations share a consistent consent pattern. Local-first with no mandatory cloud; same public protocol across Windows/Linux/macOS and different model vendors; narrow trusted adapters and status-only receipts; published leakage tests and honest threat boundaries. The value proposition is about controlled use, not claiming a novel cryptographic primitive or guaranteed secrecy after a destination receives data.

Potential product name: Agent Privacy Broker (working title); repo slug agent-privacy-broker. Name, domain, trademark and repository availability not verified. Avoid "zero-knowledge" label since trusted adapter sees plaintext. Brand ownership proposal: personal GitHub account, optionally link Auptim if user approves. Do not include employer, customer or personal data.

## Open-source governance

Recommend Apache-2.0 for permissive contribution with express patent grant; MIT simpler alternative; AGPL-3.0 if hosted modifications must remain available (seek license advice if needed). Choose before accepting contributions/releasing code and include full canonical text, copyright/NOTICE if appropriate. Do not imply open-source license until selected. Public repository visibility alone does not grant an open-source license. Use DCO or lightweight contributor process after decision.

README front page: one sentence, demo, architecture, platform matrix, status, limitations, quickstart after real code exists, roadmap, security policy, contribution instructions. Avoid badges for unverified tests/security. Enable issues, discussions, private security reporting, branch protection, reviewed PRs, secret scanning and dependency updates. Label good-first-issue, security-review, platform, adapter, documentation, roadmap. Never store real secrets, vaults, local configs, personal screenshots, signing keys, unpublished vulnerability details or customer data in Git. Pre-commit and CI scans; if secret leaks rotate immediately, then clean history as needed.

## Launch strategy

Week 0: public design-only repo and founding post. Ask for threat-model review, cross-platform knowledge and feedback. Do not promise release dates or benchmark results.
Week 1–2: show synthetic vault setup and architecture decisions; weekly build-in-public posts with tested progress and failure notes.
After working preview: 60–90s screen recording with fake ID, exact approval dialog, receipt and redacted trace; link repo and reproduction instructions. Include security limitations in post and README.
After independent review: publish review summary with permission, addressed findings, verified platform matrix and signed release procedures.

Draft LinkedIn/X post (do not publish automatically):

"I'm starting an open-source project to explore a safer way to give AI agents access to private information. Instead of pasting an API key or ID into a prompt, the agent asks a local broker to perform a specific operation. I approve it, the broker does the work, and the agent receives a receipt. The first prototype will use synthetic data and target Windows, Linux, and macOS. Similar ideas already exist in credential brokering; I'm interested in broader private-data workflows, transparent threat models and reproducible privacy tests. I'd love feedback from security engineers and agent developers. [Repository link when created]"

Track opt-in metrics: GitHub stars, unique contributors, issues closed, reproducible demo installs (no telemetry by default), security review participation. Avoid vanity numbers or claiming protection against compromised machines. No paid service or personal branding posts automatically published.

## Decision log

Proposed working name, Tauri/Rust stack, Apache-2.0 recommendation, and local-first synthetic-only preview are design decisions made for this package, not confirmed user decisions. External real-data readiness must be separately approved and reviewed.
