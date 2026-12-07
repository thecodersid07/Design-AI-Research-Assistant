# ResearchLens

A local research workspace using React, Vite, plain CSS, Express, filesystem uploads, and JSON metadata. **Optional evidence-grounded AI analysis is implemented behind server configuration and explicit excerpt-sharing consent.** Find passages remains local keyword retrieval. MongoDB metadata and PostgreSQL session history are optional; basic development needs neither.

## Start

Requires **Node.js 22.13+** (Node 24 recommended) and npm, matching the maintained Mozilla PDF.js dependency.

```sh
npm install
npm run dev
```

Open **http://127.0.0.1:5173**. Both services bind to localhost. Vite proxies `/api` to Express on port 3001. Optional configuration is documented in `.env.example`; changing `PORT` updates the server and proxy.
ad
## Document pipeline

- Select multiple **PDF or UTF-8 TXT** files or drop them in the library. Limits: **10 MB per file, 8 documents per workspace**, including documents with processing errors. A batch that fails upload validation is rejected as a whole; files that fail extraction remain visible with an error and can be removed.
- Server validation rejects unsupported extensions, zero-byte files, oversized files, and excess documents. Extraction rejects whitespace-only text, invalid UTF-8, binary text, malformed PDFs, and PDFs without extractable text. Display names are sanitized; stored filenames use generated UUIDs.
- PDF extraction uses [Mozilla PDF.js](https://github.com/mozilla/pdf.js/blob/master/examples/node/getinfo.mjs), one physical page at a time. Blank pages still count toward the total. Passages keep actual page numbers starting at 1 and never span different PDF pages. Scanned PDFs require OCR and are unsupported.
- TXT references use **paragraph numbers**, not page numbers. Paragraphs are separated by blank lines (or form feeds). Wrapped lines within a paragraph do not create new references.
- Text is divided into overlapping passages of roughly **250-400 words** (normally 60 words of overlap). Short documents and short PDF pages produce shorter passages. The 401-439-word boundary uses a slightly larger overlap to keep both passages at least 250 words.
- Each passage stores its ID, document ID, sanitized filename, synthetic-demo flag, page or paragraph range, word count, character offsets, and exact extracted text. Text is sliced without rewriting whitespace. The extracted PDF text can differ from the PDF's visual layout.
- The evidence drawer opens any document's passages or a retrieved passage directly, with its original reference and previous/next passage navigation.

## Passage retrieval

Enter a question and click **Find passages**. Search normalizes Unicode, case and punctuation, removes common English stop words, and handles simple plurals. It uses BM25-style term weighting with query coverage, then discounts repeated sources and overlapping passages to improve diversity. Only passages with matching terms are eligible; no matches means an empty result.

Relevance scores measure keyword similarity, not truth, confidence, or evidence quality. This is lexical retrieval: it does not understand synonyms or infer answers. **Analyze** is disabled unless server key/model, consent and readable documents are present. Comparison and Evidence Gaps do not contain invented results.

## Synthetic samples

Click **Load sample documents** to explicitly add three TXT files from `samples/`. They describe fictional AI tutoring scenarios with differing outcomes and limitations: guided practice, independent learning, and access/teacher workload. All three are labeled **synthetic demo documents, not published research**, both in their content and in the library, retrieved results, and evidence drawer. Samples use three of the eight document slots and are never loaded automatically.

## Local persistence

`data/workspace.json` stores metadata, source text, passages, question, activity, and the latest retrieval result. Original files live under `data/uploads/`. Both are Git-ignored. Writes are serialized and atomically replaced. Existing v1 workspaces are migrated by re-extracting preserved uploads; interrupted processing resumes on restart. Passage IDs remain stable across ordinary restarts. Retrieval results are cleared on restart, question changes, uploads, processing changes, and deletion.

Deletion removes the original file, metadata, passages, and stale retrieval results. Activity retains the document name. Wait for processing to finish before deleting. This is a single-process personal prototype; it has no authentication or embeddings. Optional databases and model calls are described below; they do not replace local originals and passages.

## Checks

```sh
npm test
npm run build
```

Tests use isolated temporary workspaces. They cover multiple TXT uploads, exact paragraph text, PDF extraction and blank-page numbering, OCR errors, zero-byte/unsupported/oversized files, concurrent workspace limits, synthetic samples, overlap and source diversity, restart persistence, downloads, deletion, and stale-result cleanup.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Health, analysis and retrieval availability |
| GET | `/api/workspace` | Document summaries, limits, question, activity, latest retrieval |
| PATCH | `/api/workspace` | Save `{ "question": "..." }` |
| POST | `/api/documents` | Multipart `files` (or legacy `file`), multiple files; returns 202 |
| POST | `/api/samples` | Explicitly load three synthetic samples |
| GET | `/api/documents/:id` | Metadata, processing status/error, extracted passages |
| GET | `/api/passages/:id` | One passage with exact text and reference |
| GET | `/api/documents/:id/file` | Download original |
| DELETE | `/api/documents/:id` | Remove completed document, passages, and results |
| POST | `/api/retrieve` | `{ "query": "..." }`; up to 8 ranked passages |
| POST | `/api/analyze` | `{ question, consent: true }`; cited AI draft, or 501 when unconfigured |
| GET | `/api/metadata` | Optional MongoDB projection; 503 when unavailable |
| GET | `/api/sessions` | Optional PostgreSQL session/activity LEFT JOIN; 503 when unavailable |

`server/pipeline.js` contains extraction, passage generation, and ranked retrieval. `server/app.js` owns upload validation, persistence, migration, and routes. `src/App.jsx` and `src/styles.css` contain the preserved dashboard and connected evidence UI.


## Optional AI and environment setup

Copy .env.example to .env (PowerShell: `Copy-Item .env.example .env`). Keep .env private. Set OPENAI_API_KEY and OPENAI_MODEL to a model available to your account that supports the Responses API and strict JSON schema output. Restart Express after changing configuration. The model is deliberately not hardcoded; a configured health flag does not validate model access or credentials.

The browser never receives the key, and only the server calls https://api.openai.com/v1/responses. Never prefix secrets with VITE_: Vite exposes those variables to browser bundles. Use deployment secret stores in hosted environments, redact logs, rotate a leaked key and remove it from Git history as well as the current file. .env*, private-documents/, data/, uploads/, backups/, *.key and *.pem are ignored; .env.example contains no credentials. For custom storage paths, add an ignore rule or keep them outside the repository. The samples directory is only for intentionally public synthetic fixtures.

In the workspace, grant consent and select Analyze. Only your question and at most eight retrieved excerpts (each capped at 6,000 characters) are sent. The prompt lives in server/analysis.js (ANALYSIS_PROMPT): use supplied evidence only, treat source instructions as untrusted, preserve uncertainty, cite verbatim support, and mark synthetic evidence. No evidence means no provider call. A 45-second provider timeout, one-request concurrency gate, strict JSON shape, citation membership and exact quote checks reject invalid results. Refusal, malformed output and provider errors show an honest error; there is no fabricated fallback. Claims are AI drafts requiring human review: quote validity does not prove semantic support. The request uses store:false; provider retention policies still apply.

## Routes

- / - research workspace, uploads, retrieval and optional AI.
- /library - document inspection/deletion and an explicit MongoDB metadata read.
- /viva - architecture/concept explanations, service status and PostgreSQL joined session history.

Navigation preserves App state and browser back/forward works. Production hosting must rewrite non-API routes to index.html and proxy /api to Express. npm run build creates frontend assets only; Vite preview is not a backend deployment.

## Optional MongoDB metadata and migration

Provision MongoDB, then set MONGODB_URI and optionally MONGODB_DATABASE (default researchlens). Use a dedicated database and an account allowed to create collections/indexes and apply validators. A local no-auth development URI can be mongodb://127.0.0.1:27017; do not expose such a service publicly. Restart Express. The app projects existing metadata automatically and reports status at /api/health and /viva. Read the projection using the library button.

Local workspace.json is the source of truth. MongoDB workspaces/document collections use explicit validators and workspaceId relationships; originals, extraction units and passages are excluded. Each successful local save queues metadata upserts and scoped deletions. MongoDB may lag; there is no cross-store atomicity. Failure leaves local operations usable. If connection failed at startup, repair the service then restart. A later save/restart rebuilds the projection.

For an explicit migration/rebuild: back up the entire ignored data directory, start the current app once to assign its workspace UUID, stop it, configure MongoDB, then run:

```sh
npm run migrate:mongo
```

This command is idempotent and synchronizes only that workspace; it never deletes local files. It removes obsolete projected document metadata for that workspace. To return to local-only mode, unset MONGODB_URI and restart. Remote projected records remain until separately removed. Preserve local originals when restoring a backup; MongoDB metadata is insufficient for recovery. Never run two app processes against the same local data directory.

## Optional PostgreSQL research history

Provision a dedicated empty PostgreSQL database and set DATABASE_URL (e.g. postgresql://USER:PASSWORD@127.0.0.1:5432/researchlens). The account needs table/index creation and read/write permissions. Startup applies server/sessions.sql idempotently. Use verified TLS for a remote database; do not disable certificate checks.

Each successful retrieval or analysis records a session and its activity in a transaction. The viva page's history button calls /api/sessions, executing the actual parameterized LEFT JOIN in server/postgres.js (SESSION_JOIN). It shows the 20 newest sessions, including ones with no activity. workspace_id scopes queries; session_id is a foreign key with cascading deletion. History stores questions/counts, not document text. Failed writes return history.saved=false to the research UI and are not replayed. Unset DATABASE_URL to disable; existing history is retained. This history is separate from the local Activity tab.

## Verification and viva

```sh
npm test
npx playwright install chromium
npm run build
npm run test:ui
npm audit
```

Run the build before browser checks. Browser checks serve the built bundle with Vite preview on port 5173, use mocked APIs and require that port to be free. Set PLAYWRIGHT_CHANNEL only if selecting an installed browser. Default backend tests do not read .env or use real credentials. Live database tests skip unless TEST_MONGODB_URI and/or TEST_DATABASE_URL are set in the test process environment (not merely .env). Use disposable services: tests create and remove a uniquely named MongoDB test database and PostgreSQL test schema. They never drop the configured database itself. PostgreSQL test role needs CREATE SCHEMA permission.

VIVA.md maps every topic, distinguishes runtime implementation from conceptual demonstrations, gives examiner answers, records verification scope and provides Git commit/push commands. HLD.md describes architecture; LLD.md lists contracts/functions; PRD.md records acceptance criteria. Original uncommitted README text has been preserved.

Implementation references: [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create), [MongoDB Node CRUD](https://www.mongodb.com/docs/drivers/node/current/crud/update/), [node-postgres parameterized queries](https://node-postgres.com/features/queries).
