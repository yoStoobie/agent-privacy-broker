# Contributing

**Use synthetic data only.** Never include real data, credentials, personal identifiers, documents, screenshots, raw logs or private diagnostics in an issue, patch, test or review. Report suspected vulnerabilities [privately](SECURITY.md).

## Propose a change

Use the bug or design template for public discussion. Give a minimal fictional example and identify the affected [requirement](docs/SRD.md). Describe what a reviewer should observe and which information should stay private. The project owner decides scope, milestone progression and publication.

## Open a pull request

1. Start from `dev` and target `dev`. Keep one ticket per change. Reserve `main` for owner-approved promotion.
2. Include only work you have the right to contribute under [Apache-2.0](LICENSE). Identify third-party sources, versions, licensing and required notices. Review dependency changes and their lockfiles before execution.
3. Update the requirement mapping, relevant design decisions and [changelog](CHANGELOG.md). Explain any change to permissions, trust boundaries, metadata exposure and rollback.
4. Report the scoped checks, revision and platforms exercised. List failures and missing evidence explicitly. Required failures block integration.
5. Request maintainer review. Security-critical changes to authentication, cryptography, browser or API execution and releases require a separate human reviewer. Authors cannot approve their own security-critical changes.

## Review public documentation

Compare the license bytes and SHA-256 with [ADR-008](docs/adr/008-license.md). Follow each relative link and inspect both issue templates and the pull request template for the synthetic-data warning and private reporting route. Check that the README, roadmap and security policy agree about supported releases and verified platforms. These checks cover the governance portion of NFR-08, NFR-09 and NFR-10. Dependency scanning, signing and a distribution privacy policy remain separate work.
