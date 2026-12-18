# Security policy (design stage)

This project is unimplemented and unaudited. No production or real-data use is supported. Security is an architectural objective, not a guarantee.

Report vulnerabilities privately through GitHub Private Vulnerability Reporting when enabled; until then contact the maintainer privately to arrange a secure reporting channel. Do not publish raw secrets, personal information or exploit artifacts. Include version, platform, reproducible synthetic scenario, expected/actual behavior and impact. Acknowledgement target: 72 hours; triage target: 7 days (maintainer goals, not SLAs). Coordinate disclosure and redact evidence.

Supported versions will be listed after the first audited release. Experimental builds are unsupported for real data. No bug bounty is promised.

Release blockers include secret exposure to agent output, auth bypass, wrong-target injection, replay, approval substitution, unrestricted access to browser sessions, insecure key storage and unsigned/mismatched update artifacts. Suspend affected release, revoke affected grants, investigate with redacted evidence, publish advisory and provide upgrade guidance.

See docs/ARCHITECTURE.md for trust boundaries, limitations and planned controls.
