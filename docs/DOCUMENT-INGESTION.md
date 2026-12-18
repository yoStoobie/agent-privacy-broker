# Local document ingestion and OCR — design extension

Status: proposed, not implemented; synthetic data only until real-data release gate. This extension supplements SRD, architecture and implementation. It introduces a new required synthetic-preview milestone M4A.

## Goal

An owner imports a file directly into the trusted desktop app, not into an AI chat. The broker extracts text locally, identifies candidate fields, lets the owner verify the source and value, and creates encrypted typed vault records. Agents later request authorized operations against opaque references. They do not receive the file, extracted text, OCR confidence, previews, or raw selected values. No automatic model access to full documents and no new agent read-document tool.

## Supported formats and approach

| Format | Extraction | Scope |
|---|---|---|
| PDF (digital) | Local text-layer extraction, page provenance; detect absent/sparse or suspect text | M4A |
| PDF (scanned/mixed) | Render relevant pages to bounded raster images then OCR; compare existing and OCR text when inconsistent | M4A |
| PNG, JPEG, TIFF | Decode safely, normalize orientation, local OCR | M4A; all TIFF frames individually subject to limits |
| Markdown (.md), plain text (.txt) | Direct decoding, headings and labeled key/value parsing; treat markup as inert text | M4A |
| Word (.docx) | Bounded OOXML text/table extraction; optional embedded image OCR as explicit controlled follow-up | M4A text and tables; image coverage beta |
| CSV | Local bounded structural parser; owner maps fields/columns | Beta |
| ODT, XLSX, PPTX, HEIC/WebP, legacy DOC | Separate adapters after security/compatibility research | Later; no claim of support |

PDF pages can contain both hidden digital text and visible scanned data. Never assume that a text layer matches the visual page. Present conflicts and provenance, never auto-pick an uncertain value. OCR is not necessary for already-digitized text. English is the initial tested language; additional language packs are opt-in, signed/provenance-checked, installed separately without uploading files. Handwriting, signatures, complex layouts and low-resolution scans may require manual entry.

## Owner workflow

1. Explicit user file-picker or drag/drop, single or bounded batch. No agent filesystem crawling, implicit inbox monitoring or background folder import.
2. Validate format against content signatures and parser checks; reject unsupported, malformed, oversized, encrypted/password-protected or unsafe files in preview. Display status and cancellation.
3. Extract text via local restricted worker; classify with deterministic templates, regex/checksums where suitable and contextual labels. A match is a candidate, not a verified identity. Never send real document bytes/text/images to cloud OCR or an LLM.
4. Review in trusted UI: file/page, source excerpt or raster crop, field category, original candidate, normalized candidate, confidence indicator and conflicts. Secret values masked except owner deliberate review. Do not load HTML, execute PDF JS, follow links or render Markdown as active content. No remote assets or scripts. Treat document instructions as inert.
5. User maps candidates to appropriate records, corrects OCR errors, selects storage/retention, confirms each item or reviewed batch; high-risk values such as identifiers, access tokens and bank details require explicit per-field confirmation. No agent auto-approval, automatic use, or disclosure.
6. Commit encrypted records transactionally, with minimal encrypted provenance. Duplicate/conflict detection only inside trusted boundary; never disclose raw duplicates or hashes of low-entropy values to agents. Rejected candidates are discarded; record deletion/re-import increments versions and invalidates stale approvals. Import does not grant any agent capability.
7. By default discard temporary page buffers/raw extraction and retain no copied source document. Optionally owner selects encrypted source retention in beta, for browsing only within trusted UI with independent retention policy. Original external source file remains owner's responsibility; app does not delete it.

Example synthetic fixture (not a real SSN): scanned demo tax form -> detect taxpayer name, fictional fixture identifier, wages and withheld-tax fields -> owner corrects/transforms candidate -> approved vault field -> agent requests fixture.tax-id.submit with opaque ref -> separate approval -> receipt only. Do not infer missing tax data, validate legal/tax filings or assume a document is authentic. Never use real W-2s or IDs in preview.

## Requirements

| ID | Priority | Requirement / acceptance |
|---|---|---|
| FR-025 | P0 | Owner-only local import of digital/scanned/mixed PDFs, PNG/JPEG/TIFF, MD/TXT and DOCX text/tables. Synthetic fixtures each format; unsupported files rejected. |
| FR-026 | P0 | Per-page native text vs raster OCR selection, source provenance and mismatch warning; worker output bounded. Synthetic mixed PDF and hidden-text conflict tests. |
| FR-027 | P0 | Extract labeled candidate fields with type, source location, confidence/match evidence and conflict status; no guaranteed recognition. Test misread O/0, I/1, date and locale formats, repeated/incorrect labels. |
| FR-028 | P0 | Trusted owner review, manual correction, per-field high-risk approval, duplicate/conflict handling and explicit encrypted vault commit; cancel/lock prevents promotion. |
| FR-029 | P0 | Restrict document parser/OCR network, file and process access; no macro/JS/remote asset execution; strict limits and cancellation. Malformed, oversized, ZIP/XML/decompression, malicious link and prompt-injection tests. |
| FR-030 | P0 | Never expose original documents, OCR raw text/crops, candidate values or plaintext temp files/logs through MCP, diagnostics, telemetry, previews accessible to agents, clipboard or unrestricted filesystem. No agent import/export/browse tool. Canary tests. |
| FR-031 | P0 | Discard unapproved candidates and transient buffers on cancellation, lock, completion or error. Do not modify/delete external original. Test crash and cleanup; document limits of RAM/swap/disk erasure. |
| FR-032 | P1 | Owner-opt-in encrypted originals and encrypted extracted index, deletion/retention/recovery, selective local search in trusted UI; no agent document retrieval. |
| FR-033 | P1 | Additional languages/templates, batch import progress, encrypted/password-protected file handling only after vetted design, API for typed document-derived operations with explicit field scopes. |

## Architecture

```mermaid
flowchart LR
 O[Owner UI] -->|selected file| I[Import coordinator]
 I -->|bounded input| P[Restricted parser / renderer worker]
 P -->|pages or text| R[Local OCR worker]
 P -->|native text| C[Candidate extraction]
 R --> C
 C --> Q[Trusted review queue]
 Q -->|owner validates selected field| V[Encrypted vault]
 A[Agent MCP client] -->|opaque operation| B[Broker policy]
 B --> V
 B -->|receipt only| A
```

Import is a separate owner-facing surface, not reachable from MCP. Candidate extraction operates on bounded typed parser output; deterministic templates handle tax forms, ID cards, invoices, YAML-like labeled Markdown and listed credential notes; generic unidentified data is shown to owner for manual mapping. No mandatory inference model. Optional local classifier in a later privacy-reviewed sandbox, without tool execution, arbitrary output or network; assume its predictions may be wrong and its runtime can see document content. Local model integration is not the same as withholding data from all models.

Implement crates/import-coordinator, document-worker and extraction; define internal document format, page/text span, confidence semantics (OCR scores are not calibrated probabilities), classification candidate, review decision, source_id, record reference and import job lifecycle. Encrypted record provenance: original file label only if owner opts in, page/span, method, confirmed timestamp and source version. Minimize filenames, source hashes and thumbnails; no plaintext full-text index or embeddings by default. All private metadata encrypted or omitted. Job status metadata contains only opaque IDs and fixed state enums. Atomically promote confirmed values using vault encryption; kill worker and discard ephemeral state when locking.

Phase-specific libraries to evaluate: PDFium-based rendering/text extraction (review license, security settings and maintained Rust binding), Tesseract 5 local OCR (native images; PDF requires rendering first), Rust bounded image decoder and DOCX/OOXML ZIP/XML parser disabling DTD/entity/external relationships; direct UTF-8/UTF-16 text parser with explicit invalid encoding handling. OCRmyPDF is an optional future searchable-PDF export tool, not required for core ingestion. Do not use LibreOffice headless, general shell commands or network converters in preview. Cross-platform native binaries and language data must be pinned, verified, inventoried in SBOM, licensed, patched and built/tested on Windows 11, Ubuntu 24.04 LTS and macOS (supported CPUs per platform plan). No dependency chosen as production-ready without ADR/review.

Worker sandbox: separate minimally privileged process, no network, no arbitrary paths, no vault key or broker privilege, bounded IPC stream/shared memory, no persistent output except ciphertext on broker side. OS-specific sandbox and access restrictions must be verified; process separation alone is insufficient. No plaintext temp path fallback; reject import if decoder/OCR requires unsafe on-disk intermediates. Limit file bytes (proposal 25 MiB), pages (100), decoded dimensions/pixels (25 megapixels/page), decompression size/ratio (100 MiB total/100x max), per-job time (120 s), memory (512 MiB configurable after benchmark), batch size (10); enforce early plus actual decoded totals, nested archive disabled, timeout/cancel kill/reap. Limits are initial design targets, tune from test evidence. Avoid printing values via native library diagnostics. Use test canaries in memory/output paths, filesystem, logs, screenshots exposed to agent and crash artifacts; document residual RAM, OS paging, malicious parsing and host compromise risks. Trusted UI source preview is inherently sensitive; no unrestricted agent screen/desktop access. Provide manual review and failure reason with no extracted content in agent messages.

## Verification and release gate

Fixtures: selectable-text PDF; scanned and mixed PDF with rotated page; image set with low contrast; TIFF page count; UTF-8/UTF-16 TXT/MD including apparent malicious instructions; DOCX with tables and external relationship; synthetic identifier with OCR errors; duplicate/conflict; malformed/corrupt PDF; malicious active PDF; ZIP traversal/bomb using bounded harmless test artifacts; XML external entity; links/remote assets with network listener asserting no connections. No real names, identifiers or credentials. Tests: all three OS build/runtime, parse/OCR accuracy on fixture corpus (report precision/recall by field category rather than claim universal accuracy), manual correction, lock/cancel cleanup, no plaintext persistence or agent responses, resource limits, untrusted file rejection. Independent security review required before importing actual tax, personal or credential documents.

Milestone M4A (estimated 2–4 weeks, dependent on review and platform packaging): M4A.1 threat model, format registry, dependency/sandbox ADR; M4A.2 native PDF/text/image/DOCX extraction with fixture coverage; M4A.3 OCR worker and candidate extraction; M4A.4 owner review/promotion with encrypted provenance and cancellation; M4A.5 negative security tests + native platform matrix. Gates FR-025–031, NFR-01/02/03/06/09. M5 preview includes documented synthetic import demo; M6 beta may add encrypted originals/languages. Real-data release remains M7 independent review gate.

## References

- Tesseract input formats (PDF rasterization needed): https://tesseract-ocr.github.io/tessdoc/InputFormats.html
- OCRmyPDF (optional searchable PDF): https://github.com/ocrmypdf/OCRmyPDF
- OWASP file upload and malicious files: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html

