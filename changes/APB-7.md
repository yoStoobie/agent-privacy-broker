APB-7 · Added staged and tracked source checks, dependency and license review, negative controls, a local CodeBaseIQ configuration and native CI. The [development guide](../docs/DEVELOPMENT.md) covers setup and rollback.

| Requirement | Evidence |
| --- | --- |
| NFR-06 | The matrix targets Windows x64, Ubuntu 24.04 x64 and macOS 15 arm64. Require separate run results before claiming platform support. |
| NFR-08 | File digests and license declarations cover 325 npm packages and 377 crates. Presence checks do not establish license compatibility. |
| NFR-09 | CI requests no token permissions, uses no external actions and checks advisory results before frozen installation. The hook keeps a reviewed copy of the scanner outside branch content. |
| NFR-12 | Synthetic negative tests cover credential markers, path redaction, line endings, lock drift, alternate sources and missing license evidence. |

Windows QA `q-b07bea58-0cd3-4881-a521-6bff8a480811` ran 23 quality tests on Node 24.21.0. Line coverage was 97.03% across the two scanners against an 80% threshold. Six React tests, the debug build and keyboard smoke passed. The frontend measured 221,400 bytes. Review CI results independently.

CodeBaseIQ 0.4.0 indexed seven documents and 51 symbols. It found Rust entry points and React application and test references. No cycles, dead or isolated symbols were reported in that subset. The 13-path impact report missed changed JavaScript symbols. Four deeper health analyses timed out. The local Git diff and ticket planner supply path coverage. Rust indexing started compile-time Cargo work, which was stopped and excluded from verification.
