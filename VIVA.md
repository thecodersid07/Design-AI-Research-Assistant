# ResearchLens viva guide

ResearchLens is a local-first research workspace with optional AI and databases. Explain the working upload → extraction → lexical retrieval → evidence inspection flow first, then the optional extensions. Do not describe lexical relevance as truth, or an AI citation as proof.

## Topic map

| Topic | Exact files/functions and status | What to say (2–3 sentences) | Likely examiner question → concise answer |
| --- | --- | --- | --- |
| Prompt engineering | `server/analysis.js`: `ANALYSIS_PROMPT`, `createAnalyzer().analyze`, `validateAnalysis`; `server/app.js`: POST `/api/analyze`. **Implemented; provider transport mocked in tests, live OpenAI unverified.** | “The prompt limits the model to retrieved evidence, treats source text as untrusted data, and requires claim-level citations with exact quotes. The server checks citation IDs and quotes and labels output as a draft; this does not prove that a claim follows from its evidence.” | Can prompt instructions eliminate hallucination? → No. We constrain inputs, reject untraceable output and require human review of semantic support. |
| Environment variables and secrets | `.env.example`, `.gitignore`, `server/index.js`: dotenv import; `server/analysis.js`: `createAnalyzer`; `server/integrations.js`: `createIntegrations`; `vite.config.js`. **Implemented.** | “The server reads model and database configuration from environment variables. Secrets never use VITE_ prefixes, enter client props, or appear in API responses; missing configuration produces explicit unavailable states.” | Why is VITE_OPENAI_API_KEY unsafe? → Vite includes VITE_ values in client-accessible code; use a server-only variable and API boundary. |
| Git workflow | Feature branch `feature/researchlens-viva`; `.gitignore`; commands below. **Feature branch workflow implemented; publishing authorized after review.** | “I made changes on a feature branch and preserved the existing README edit. Before committing I review diffs, run checks and inspect staged paths, then push the branch and open a pull request.” | Does .gitignore remove already committed secrets? → No. Revoke/rotate the secret and remediate history; ignoring only prevents normal addition of untracked files. |
| Async data fetching from an API | `src/api.js`: `api`; `src/App.jsx`: `refresh`, `uploadFiles`, `findPassages`, `analyze`, `openSource`; `src/ProjectPages.jsx`: `readMetadata`, `loadHistory`. **Implemented.** | “The client awaits fetch and JSON parsing, checks HTTP status, and reports loading, empty, success and error states. Request counters reject superseded results, and the viva status effect aborts on unmount.” | Does fetch reject on HTTP 500? → No; we must check response.ok and throw an application error. |
| Client-side routing | `src/main.jsx`: `BrowserRouter`; `src/App.jsx`: `Routes`, `Route`, `NavLink`; `src/ProjectPages.jsx`: `Library`, `VivaPage`. **Implemented; browser-tested.** | “Workspace, library and viva have distinct URLs and share application state in App. React Router updates the page without a full reload and supports back/forward; production needs a fallback to index.html.” | Why can refreshing /library fail on a static host? → The server may look for a physical file; configure an SPA fallback while routing /api to Express. |
| JavaScript async/await | `src/api.js`: `api`; `src/App.jsx`: `uploadFiles`, `analyze`; `server/app.js`: `processDocument`, `asyncRoute`; `server/postgres.js`: `record`. **Implemented.** | “An async function returns a Promise, and await pauses that function until the awaited value settles. try/catch handles failures and finally clears UI flags or releases the database client.” | Does await block the whole thread? → Waiting on I/O yields the function; synchronous CPU work before/after await can still block JavaScript execution. |
| JavaScript event loop | `server/app.js`: `ingest`, `enqueue`, `save`; `src/App.jsx`: debounce/polling effects; `src/ProjectPages.jsx`: `VivaPage`; example below. **Runtime use plus explicitly documented demonstration.** | “Uploads reserve slots before the first await, so concurrent handlers cannot overbook the eight-document limit within one process. Promise continuations run as microtasks; timers become eligible later, while CPU-heavy extraction can delay both.” | Does a zero-delay timer run immediately? → No. It runs after the current stack and eligible microtasks, subject to scheduling delays. |
| JavaScript hoisting | `server/app.js`: `httpError`, `asyncRoute`; `server/pipeline.js`: `retrieve` / nested `adjusted`; `src/ProjectPages.jsx`: `VivaPage`; example below. **Natural function declarations plus documented demonstration; no artificial runtime feature.** | “Function declarations are available before their textual declaration, which allows retrieve to call adjusted before its declaration appears. let and const are in a temporal dead zone until initialization; var begins as undefined, not its eventual assigned value.” | Is a const arrow function callable before initialization? → No; reading the binding then throws ReferenceError. |
| Promises vs callbacks | `server/app.js`: Multer `filename`/`fileFilter` callbacks, `asyncRoute`, `enqueue`; `src/api.js`: `api`; `server/postgres.js`: `record`. **Both implemented; comparison documented.** | “Multer expects an error-first callback, such as cb(null, filename), whereas fetch and filesystem promises compose with await. asyncRoute bridges a rejected Promise to Express's next(error) callback.” | Why not await Multer's cb? → cb signals completion to a callback-based API; it is not a Promise. Use its documented contract or deliberately wrap a callback API. |
| React state management with useState | `src/App.jsx`: `App` state for workspace, question, results, analysis, flags/errors; `src/ProjectPages.jsx`: `Library`, `VivaPage`. **Implemented; browser-tested.** | “useState stores render-visible data and operation states so successful fetches and errors update the UI. I create new state values with setters and keep request IDs in refs because those counters are not visual state.” | Why does logging immediately after setState show the old value? → The handler sees its render's captured state; the setter schedules a new render. |
| MongoDB CRUD operations | `server/mongo.js`: `connectMongo().sync`, `.read`; `server/app.js`: `save`, GET `/api/metadata`; `server/migrate-mongo.js`. **Optional runtime projection; real MongoDB-tested.** | “Uploads create projected metadata through upserts, extraction updates it, the library reads it, and local deletion triggers scoped deleteMany. Local JSON remains authoritative, so a database outage does not destroy the working offline workflow.” | Why not pretend MongoDB is primary storage? → Originals/passages still live locally; the explicit design is a rebuildable, eventually consistent metadata projection. |
| MongoDB schema modeling | `server/mongo.js`: `mongoSchemas`, collection validators, `workspaceId` index; `HLD.md`, `LLD.md`. **Implemented; real validator rejection tested.** | “Workspaces and documents are separate collections with stable UUIDs and a workspaceId reference. Validators enforce required fields and type/status constraints, while large passage/extraction text stays outside MongoDB documents.” | Are references foreign keys in MongoDB? → No; application synchronization maintains the relationship. Separate records also avoid unbounded workspace embedding and the BSON document size limit. |
| PostgreSQL JOINs | `server/sessions.sql`; `server/postgres.js`: `SESSION_JOIN`, `record`, `list`; `server/app.js`: GET `/api/sessions`; `src/ProjectPages.jsx`: `loadHistory`. **Optional runtime feature; real PostgreSQL-tested.** | “Research sessions and activities have a one-to-many relationship enforced by a foreign key. A parameterized LEFT JOIN powers history, returning sessions even without activities; session and activity inserts commit together.” | Why LEFT JOIN instead of INNER JOIN? → INNER JOIN hides sessions with no activities; LEFT JOIN preserves them, and FILTER/coalesce yields an empty activity array. |

## Short examples for explanation only

These examples are not extra production behavior. The runtime uses real queues, callbacks, timers and function declarations where needed.

```js
console.log('upload started');
setTimeout(() => console.log('poll timer'), 0);
Promise.resolve().then(() => console.log('promise continuation'));
console.log('handler finished');
// upload started → handler finished → promise continuation → poll timer
```

This order applies to this synchronous example. Do not generalize it to arbitrary Node I/O/timer ordering. Await resumes through promise scheduling; it does not make PDF processing run on another thread.

```js
describeSource(); // valid function declaration
function describeSource() { return 'PDF or TXT'; }
// describeArrow(); // ReferenceError before const initialization
const describeArrow = () => 'PDF or TXT';
console.log(status); // undefined, NOT 'ready'
var status = 'ready';
```

```js
// Callback contract (Multer filename option, simplified):
function filename(req, file, cb) { cb(null, 'generated-name.txt'); }
// Promise contract (project helper):
async function readWorkspace() {
  try { return await api('/api/workspace'); }
  catch (error) { throw error; } // real UI handlers display the error
}
```

Production uses random UUID filenames; the fixed name above is explanatory only. Prefer the actual `uploadFiles` try/catch/finally when presenting error handling.

## Database demonstration

Start with no optional variables: uploads, retrieval, source inspection and local activity work; AI and database sections honestly report unavailable. Configure MongoDB and restart, upload a sample, inspect the projection in /library, observe ready status, delete the document and read again. The migration command rebuilds the same metadata without changing local files.

Configure PostgreSQL and restart, run a retrieval, then load session history in /viva. Show `SESSION_JOIN` and its `$1` workspace parameter, the activity foreign key in `sessions.sql`, and the transaction in `record`. In this release each research action creates one session and one activity; the schema supports additional activities, but grouping multiple user actions into an ongoing session is not implemented.

AI demonstration requires your own server key and a compatible model. Do not paste a key into a screenshot, terminal command that enters shell history, or the browser. Use synthetic fixtures, enable consent, run Analyze and open each citation. A valid quote can still be misinterpreted by a model; explain that limitation explicitly.

## Verification record — 7 December 2026

- Backend: `npm test` passed 14 tests; two optional live tests skipped in the database-free run.
- Real services: `node --test server/databases.test.js` passed all four tests using isolated MongoDB 8.2 and PostgreSQL 18 instances. This exercised CRUD, schema rejection, idempotent projection, JOIN results including empty sessions, SQL parameters, FK enforcement, rollback and workspace isolation. Temporary services were stopped afterward.
- AI: request/response transport mocked; no real paid/provider call or model-quality evaluation performed. Timeout/error, refusal, incomplete output, bad citations/quotes, missing consent and deleted-source guards were checked. No API key was requested or committed.
- Browser: `npm run test:ui` passed both Chromium scenarios against the final production bundle with mocked APIs. Desktop analysis and mobile library screenshots were visually reviewed. These checks cover routing/back navigation/direct reload, API retry, source drawer, consent/loading, citations, unavailable services and stale-draft clearing.
- Build: `npm run build` passed (Vite 6.4.6). `npm audit` reported zero vulnerabilities after compatible dependency patches. `git diff --check` passed; ignored paths and the built client/server boundary were checked.
- No public deployment, multi-user security, production database migration or cross-store atomicity is claimed.

## Git review, commit and push

The branch already exists. The pre-existing README `ad` line and trailing edit were preserved. After implementation review, the user requested committing and pushing this feature branch to the project repository. The commands below document the review and publishing workflow.

```sh
git switch feature/researchlens-viva
git status --short
git diff --check
git diff
npm test
npm run build
npm run test:ui
git add .env.example .gitignore package.json package-lock.json PRD.md HLD.md LLD.md VIVA.md
git add server src tests playwright.config.js
git add -p README.md
git diff --cached --check
git diff --cached --stat
git diff --cached
git commit -m "Add optional cited analysis, database integrations and viva guide"
git push -u origin feature/researchlens-viva
```

Review staged paths/content before committing: no .env, uploads, data, real source documents or private credentials. `git add -p README.md` lets you decide which pre-existing README edits to include. Push requires an existing authorized origin remote; inspect `git remote -v` locally and configure your intended repository if absent. Open a PR summarizing behavior, tests and the unverified live AI call, then merge after review. Do not force-push shared branches.

## Final changed files

| Area | Files |
| --- | --- |
| Configuration/dependencies | `.env.example`, `.gitignore`, `package.json`, `package-lock.json`, `playwright.config.js` |
| Documentation | `README.md`, `PRD.md`, `HLD.md`, `LLD.md`, `VIVA.md` |
| API and AI | `server/app.js`, `server/index.js`, `server/analysis.js` |
| Optional persistence | `server/integrations.js`, `server/mongo.js`, `server/migrate-mongo.js`, `server/postgres.js`, `server/sessions.sql` |
| Client | `src/App.jsx`, `src/main.jsx`, `src/api.js`, `src/ProjectPages.jsx`, `src/styles.css` |
| Tests | `server/app.test.js`, `server/analysis.test.js`, `server/databases.test.js`, `tests/ui.spec.js` |
