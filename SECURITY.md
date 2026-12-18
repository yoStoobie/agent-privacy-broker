# Security policy (design stage)

No version is supported for production or real data. All prototypes are experimental and unaudited. Use synthetic data only.

## Report a vulnerability privately

1. In the repository's Security tab, use **Report a vulnerability** if available. Otherwise ask a maintainer privately to agree on a secure channel. If no private route is available, withhold the details until one is arranged. Keep vulnerabilities out of public issues, discussions and pull requests.
2. Provide the affected revision, platform, minimal synthetic reproduction, expected and actual outcomes, and likely impact. Omit real data, credentials, personal information, screenshots, raw logs, dumps and exploit artifacts, even in private.
3. Coordinate disclosure with the maintainer. The targets are acknowledgement within 72 hours and triage within seven days. These are goals, with no guaranteed response time.

Supported versions will be listed after the first audited release. Experimental builds are unsupported for real data. No bug bounty is promised.

Release blockers include secret exposure to agent output, auth bypass, wrong-target injection, replay, approval substitution, unrestricted access to browser sessions, insecure key storage and unsigned/mismatched update artifacts. Suspend affected release, revoke affected grants, investigate with redacted evidence, publish advisory and provide upgrade guidance.

See the [threat model](docs/ARCHITECTURE.md) for trust boundaries, limitations and planned controls.
