# Low-Level Design: ResearchLens

Reviewed 7 December 2026. See HLD.md for boundaries and README.md for setup. This document describes implemented code; live verification scope is recorded in VIVA.md.

## Stored structures

- Local workspace v2: id (UUID, assigned once), version, question, documents[], passages[], results, activity[].
- Document: UUID id, sanitized name, bytes size, generated storageName, pdf/txt type, synthetic flag, processing/ready/error status, createdAt, pageCount, paragraphCount, extraction units and optional error. Public summaries omit storageName and units and add passageCount.
- Passage: UUID id, documentId, filename, synthetic flag, exact text, startOffset/endOffset, wordCount, PDF page or TXT paragraphStart/paragraphEnd. Retrieval adds rank, score and matchedTerms.
- Activity: UUID id, message, createdAt; latest 100 retained locally.
- MongoDB validators: server/mongo.js mongoSchemas. workspaces requires string _id/question and version=2. documents requires string _id/workspaceId/name, size within upload limits, enumerated type/status and Boolean synthetic. Document _id is the local UUID. Index: workspaceId + createdAt; _id uniqueness is built in. Additional derived fields are allowed. Schema changes require explicit migration review; startup applies current validators without repairing invalid legacy records.
- PostgreSQL DDL: server/sessions.sql. research_sessions UUID PK, workspace_id UUID, nonempty question up to 4,000 characters, timestamptz. session_activity UUID PK, session_id FK with ON DELETE CASCADE, constrained kind and passage_count, timestamptz. Indexes support workspace/date selection and activity joins. The SQL initialization is idempotent creation, not a general schema-version migration framework.

## HTTP contracts

| Method/path | Behavior |
| --- | --- |
| GET /api/health | analysisAvailable means configured, not proof the key/model works; returns local/Mongo/PostgreSQL status without credentials |
| GET /api/workspace | Question, document summaries, local activity, latest retrieval, upload limits |
| PATCH /api/workspace | Validate and save question; clear retrieval on change |
| POST /api/documents | Multipart files/file; validate and reserve slots; persist then queue extraction; 202 |
| POST /api/samples | Load three explicitly synthetic fixtures; 202; reject duplicate samples |
| GET /api/documents/:id | Document summary with exact passages |
| GET /api/documents/:id/file | Download original |
| GET /api/passages/:id | One exact passage |
| DELETE /api/documents/:id | Reject while processing; remove original, metadata/passages and stale retrieval |
| POST /api/retrieve | query: nonempty string <=4,000; return up to eight ranked passages and history save outcome |
| POST /api/analyze | question plus consent:true; server retrieves evidence; return claims, limitations, warning, question, history outcome and model when called |
| GET /api/metadata | Read MongoDB workspace/document projection, after pending projections; 503 if unavailable |
| GET /api/sessions | Execute PostgreSQL LEFT JOIN; sessions array or explicit 503 |

Analysis returns 501 when unconfigured, 400 for invalid question/missing consent/no readable document, 429 for another in-flight request, 409 for removed evidence, and sanitized 502 for provider/validation failures. Zero lexical matches returns empty claims without a provider call. Other errors use a JSON error string; unknown API endpoints return 404. Local-origin checks and 64 KB JSON limit remain.

## Functions and concurrency

server/app.js createApp restores local state, assigns a stable UUID, migrates legacy state and creates routes. save captures a JSON snapshot before awaiting; writes serializes local file replacement. After commit, projections serializes optional MongoDB snapshots. whenIdle awaits extraction, local writes and projections; close also closes DB connections. These queues order work within one process; they are not distributed locks.

processDocument reads the original, calls extractDocument, replaces document passages and records status. enqueue chains processing promises. ingest reserves document slots synchronously before its first await, preventing concurrent requests from exceeding eight slots. asyncRoute wraps promises with catch(next), adapting rejected async work to Express 4's error callback. Multer's fileFilter and filename use error-first callbacks.

server/pipeline.js extractDocument decodes fatal UTF-8 or PDF.js physical pages; makePassages slices exact text with approximately 250–400 words and overlapping context. Short pages stay short and PDF passages never cross pages. normalizeTerms removes English stop words and handles simple plurals. retrieve uses BM25-style weights, coverage, and source/overlap discounts; zero-score passages are excluded. This is lexical retrieval, not semantic understanding or confidence scoring.

server/analysis.js createAnalyzer captures server-only configuration and supports injected fetch in tests. analyze caps input at eight excerpts of 6,000 characters each, then calls the fixed Responses URL with a 45-second AbortSignal, store:false, a 3,000 output-token limit, explicit prompt and strict JSON schema. validateAnalysis enforces bounded arrays/text, nonempty claims/citations, retrieved IDs and exact quotes within the transmitted excerpt; metadata is reconstructed from server passages, never model-provided filenames. It does not verify claim entailment. No tools or arbitrary URL fetching are enabled for the model.

server/mongo.js connectMongo initializes collections/validators/indexes. sync upserts a workspace, replaces/upserts each document summary, then deleteMany removes obsolete records scoped to that workspace. read uses findOne and find; close releases the driver. migrate-mongo.js replays local metadata only after current-app migration has assigned an ID. No local files are removed.

server/postgres.js connectPostgres applies DDL. record acquires one pool client, BEGINs, inserts session/activity with parameters, COMMITs or ROLLBACKs and releases in finally. SESSION_JOIN limits sessions before joining, groups activities and uses FILTER/coalesce to return [] for sessions with no activities. $1 scopes reads by workspace; values never become SQL text. There is no transaction across PostgreSQL, MongoDB and the filesystem.

## Frontend

BrowserRouter surrounds App so its shared useState survives navigation. Routes render workspace, Library, VivaPage and a not-found page. api awaits fetch and JSON, checks response.ok and has a 60-second timeout. VivaPage's status fetch uses AbortController cleanup. Library and history actions have loading/error/empty/success states.

App owns question, document workspace, analysis, results, source drawer, loading flags and errors. uploadFiles, findPassages, analyze, openSource and removeDocument use try/catch/finally. Source/retrieval counters discard superseded results. The analysis counter invalidates drafts on question edits, uploads, sample loads and deletions. Consent is required in both client and API. Citations open the same accessible evidence drawer with keyboard focus trapping and Escape handling. Analysis is intentionally transient; reload clears it.

Question saving is debounced by 500 ms and processing polls every 1,200 ms. Await yields its function to the event loop; synchronous extraction/retrieval still consumes CPU time. React state setters schedule a render, rather than modifying the current render's captured value. Event-loop and hoisting examples are explanations in VivaPage/VIVA.md, not artificial timers or behavior added to production.

## Tests

server/app.test.js covers the original pipeline plus analysis endpoint contracts and in-flight deletion. server/analysis.test.js mocks the provider transport and validates failure cases. server/databases.test.js covers disabled/outage states and opt-in real MongoDB/PostgreSQL tests in uniquely named disposable database/schema namespaces. tests/ui.spec.js drives Chromium with mocked API responses for routing, retry, consent, loading, citation viewing and stale-draft clearing. Browser mocks do not prove real provider success. Run npm test, npm run test:ui and npm run build.
