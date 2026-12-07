# Product Requirements Document: ResearchLens

Reviewed 7 December 2026. ResearchLens helps a student/researcher inspect evidence in a small personal document collection and optionally draft cited analysis. It is not a research truth verifier or a multi-user service.

## Requirements and acceptance criteria

| Feature | Implemented behavior and acceptance |
| --- | --- |
| Upload/library | PDF or UTF-8 TXT; eight documents, 10 MiB each; reject unsupported/empty/oversized/excess uploads. Failed extraction stays visible with a useful error. |
| Extraction | Exact overlapping passages; physical PDF pages including blank-page numbering; TXT paragraph references. Scanned PDFs explain OCR is unsupported. |
| Retrieval | Nonempty question <=4,000 characters; up to eight positively matching lexical passages with source diversity. No matching terms means no inferred answer. |
| Evidence inspection | Citation/document opens exact stored passage, filename, synthetic label, reference and original download. Drawer supports keyboard navigation and Escape. |
| Local durability | Original files and JSON state survive restarts; interrupted processing resumes; stable passage IDs retained for ready documents. Delete clears source passages/results. |
| Optional AI | Missing key or model gives honest unavailable state. Consent is required to transmit question/excerpts. Retrieved evidence is selected on server. Accept only structurally valid claims citing retrieved IDs with exact quotes. Label output as an unverified AI draft; show limitations and synthetic evidence. Provider failures do not invent fallback analysis. |
| Navigation | Workspace /, document library /library, project/viva /viva; browser history and direct route navigation work; unknown paths show not-found. |
| MongoDB | Optional schema-validated metadata CRUD projection with explicit migration/rebuild path. Local work remains available on outage; status and read errors are visible. |
| PostgreSQL | Optional session/activity transaction per completed search/analysis; parameterized LEFT JOIN powers history. Failed history save is reported separately from successful research action. |
| Learning/explanation | VIVA.md maps all requested topics to implementation or explicitly labeled demonstrations. Event-loop and hoisting explanations do not add artificial app behavior. |
| Git/secrets | Feature branch, ignored environment/local documents, reviewed file list and reproducible checks. No secret is exposed through client code or returned by API. |

## User journey

1. Open the workspace and upload sources or explicitly load three synthetic demos.
2. Wait for ready status; enter a question and find passages.
3. Inspect passages and original references in the evidence viewer or library route.
4. If configured, grant excerpt-sharing consent and select Analyze. Review each generated claim against its citation; do not treat valid citations as proof.
5. Use the viva route to inspect service status, JavaScript explanations and optional PostgreSQL history.
6. Restart without losing local source content; remove unwanted documents when processing is complete.

## Privacy and limitations

The default workflow requires no credentials or database services and processes documents locally on the server. Enabling AI transmits the question and selected excerpts to OpenAI only on explicit analysis requests. Optional remote MongoDB receives document/workspace metadata, and PostgreSQL retains research questions and action counts. Historical activity/questions can remain after document deletion. Disabling an integration stops future use; it does not erase existing remote records.

Keyword search misses synonyms; PDF layout extraction may differ from its visual page. Prompt injection and unsupported semantic claims remain possible despite prompt and citation validation. Synthetic examples must never be presented as empirical research. No authentication, collaboration, OCR, web search, embeddings, structured comparison, dedicated evidence-gap assessment, or report export is implemented. Public deployment needs separate access-control and durable-hosting work.

## Verification

Acceptance is demonstrated by automated pipeline/API tests, provider-contract mocks, opt-in real database tests, browser tests and frontend build. VIVA.md records the actual checks performed and remaining unverified external calls. A configured health flag is not a claim that credentials or a model request succeeded.
