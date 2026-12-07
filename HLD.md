# High-Level Design: ResearchLens

Reviewed 7 December 2026. ResearchLens is a single-process personal workspace using React/Vite and Express. Upload, extraction, keyword retrieval and original-source inspection work without AI or databases. Optional integrations add cited AI drafts, MongoDB metadata CRUD and PostgreSQL research-session history.

## Components and boundaries

| Component | Source | Responsibility |
| --- | --- | --- |
| Persistent application shell | src/App.jsx | useState, uploads, retrieval, AI consent/results, evidence drawer |
| Browser routes | src/main.jsx; src/App.jsx Routes | / workspace, /library, /viva, not-found; shared state survives navigation |
| Library and viva views | src/ProjectPages.jsx | Metadata inspection, service status, joined session history, concept explanations |
| Fetch boundary | src/api.js | async/await, JSON parsing, HTTP status checking, timeout/error propagation |
| Express API | server/app.js | Validation, local state, upload/processing queues, analysis endpoint |
| Passage pipeline | server/pipeline.js | PDF/TXT extraction, exact overlapping slices, lexical ranking |
| AI adapter | server/analysis.js | Prompt, structured Responses request, citation/quote validation |
| Optional persistence | server/integrations.js | Status and graceful degradation; credentials never returned |
| MongoDB projection | server/mongo.js | Validated workspace/document collections; metadata CRUD |
| Relational history | server/postgres.js; server/sessions.sql | Transactional session/activity writes and parameterized LEFT JOIN |

The browser calls only same-origin /api endpoints. Vite proxies to Express in development. Only the server talks to OpenAI, MongoDB and PostgreSQL. Production hosting needs an API reverse proxy, durable data directory and index.html fallback for client routes; the frontend build alone supplies none of these services.

## Local-first persistence

workspace.json remains authoritative for workspace ID, question, documents, passages, latest retrieval and the last 100 lifecycle events. Originals stay in uploads/. Writes are serialized and replaced through a temporary file. Version-1 workspaces re-extract originals; interrupted extraction resumes; ready passage IDs survive ordinary restarts. Latest retrieval clears on restart and source/question changes. AI drafts are transient client state, not saved research reports.

MongoDB is an optional, rebuildable metadata projection, not a silent storage replacement. A successful local save queues an ordered projection of that snapshot. Workspaces and documents live in separate collections linked by workspaceId. Large extraction units, passage text and originals remain local, avoiding MongoDB's per-document size limit. A document upload creates metadata, extraction updates its state, /api/metadata reads MongoDB, and deletion removes projected metadata after the local commit. MongoDB does not enforce foreign keys; application-scoped synchronization maintains references.

Projection writes span multiple records and are eventually consistent, not cross-store transactions. On failure, local work succeeds and health shows unavailable. A later successful save or restart reconciles the complete snapshot; the explicit migration command does the same. A connection unavailable at startup needs a server restart after repair. Restoring data requires the entire local directory; MongoDB alone cannot restore originals/passages.

PostgreSQL independently records each completed retrieval/analysis as a research session plus an activity row. The two inserts use one transaction. Sessions reference the local workspace UUID logically; activities reference their session through an enforced foreign key. A LEFT JOIN returns up to 20 recent sessions, including sessions without activity. A history failure never invalidates successful retrieval/analysis: the response reports history.saved=false. Failed history writes are not replayed. Historical questions remain after document deletion; no passages or original files are stored in PostgreSQL.

## AI and trust

Analyze requires both server environment variables and explicit browser consent to send a question and at most eight retrieved excerpts to OpenAI. The server performs retrieval itself; it ignores any client-supplied evidence list. The prompt treats uploaded text and the question as untrusted data, forbids outside claims, demands verbatim support and distinguishes fictional samples. Structured output constrains the shape. Server validation checks every claim has citations, every citation belongs to the retrieved set, and each quote occurs exactly in its passage. The UI labels drafts and synthetic evidence and opens citations in the original evidence drawer.

These safeguards do not verify entailment, establish truth, or eliminate prompt injection. A model can produce a misleading claim alongside a valid quote; human review remains necessary. No matches returns empty claims without calling the provider. Refusals, partial output, timeout, malformed JSON and invalid citations fail closed. The server allows one analysis at a time and rejects results if their sources were removed while awaiting the provider. Model choice remains explicit in server configuration.

## Limits and deployment

8 documents, 10 MiB per file, 4,000-character questions. PDF pages retain physical numbering; TXT uses paragraph references. Scanned PDF OCR, embeddings, structured comparison, dedicated gap assessment, report export, accounts and multi-user operation remain unimplemented. Local origin checks are not authentication. CPU-heavy extraction and retrieval can block the event loop; promises do not move that work to another thread. Only one server process may own a data directory.

Keep secrets in ignored .env files or deployment secret stores. Never use VITE_ for secrets. Custom data directories must remain outside Git. Optional remote databases receive metadata/questions; OpenAI receives selected excerpts only after Analyze consent. store:false disables response storage for this request but is not a promise of zero provider retention. See VIVA.md for code mappings and README.md for setup and verification.
