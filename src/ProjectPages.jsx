import { useEffect, useState } from 'react';
import { api } from './api.js';

export function Library({ documents, openSource, removeDocument, deleting, loading }) {
  const [metadata, setMetadata] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function readMetadata() {
    setBusy(true); setError(''); setMetadata(null);
    try { setMetadata(await api('/api/metadata')); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  return <section className="project-page"><h1>Document library</h1><p>Upload from the sidebar, inspect exact passages, or remove a completed document.</p>
    {loading ? <p role="status">Loading library…</p> : !documents.length ? <p>No documents yet. Upload PDF/TXT files or load the synthetic samples.</p> : documents.map(doc => <article key={doc.id} className="library-row">
      <div><h2>{doc.name}</h2><p>{doc.type.toUpperCase()} · {doc.status} · {doc.passageCount} passages{doc.synthetic ? ' · Synthetic demo, not published research' : ''}</p>{doc.error && <p>{doc.error}</p>}</div>
      <button className="secondary-button" onClick={event => openSource(doc, event)}>Inspect source</button>
      <button className="secondary-button" disabled={doc.status === 'processing' || deleting === doc.id} onClick={() => removeDocument(doc)}>Remove</button>
    </article>)}
    <h2>Optional MongoDB metadata</h2><p>Local files remain authoritative. This read checks the MongoDB projection; it may lag during processing.</p>
    <button className="secondary-button" disabled={busy} onClick={readMetadata}>{busy ? 'Reading…' : 'Read MongoDB metadata'}</button>
    {error && <p role="status">{error}</p>}{metadata && <div><p>MongoDB returned {metadata.documents.length} documents. Saved question: {metadata.workspace?.question || '(empty)'}</p><ul>{metadata.documents.map(d => <li key={d._id}>{d.name}: {d.status}</li>)}</ul></div>}
  </section>;
}

export function VivaPage() {
  const [health, setHealth] = useState(null), [sessions, setSessions] = useState(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { const controller = new AbortController();
    api('/api/health', { signal: controller.signal }).then(setHealth).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);
  async function loadHistory() {
    setBusy(true); setError(''); setSessions(null);
    try { const data = await api('/api/sessions'); setSessions(data.sessions); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="project-page"><h1>ResearchLens viva</h1><p>A personal research workspace: upload → extract → retrieve → inspect → optionally analyze.</p>
    <h2>Current service status</h2>{health ? <p>AI: {health.analysisAvailable ? 'configured (provider success not yet proven)' : 'unavailable'} · MongoDB: {health.persistence.mongo} · PostgreSQL: {health.persistence.postgres} · Authoritative storage: local files</p> : <p>Checking server…</p>}
    <h2>How the implementation fits together</h2><ul>
      <li>Prompt engineering: bounded retrieved evidence, untrusted-data instructions, structured output, and verified citation IDs and quotes. Semantic support still needs human review.</li>
      <li>Secrets: dotenv loads server configuration; no key uses a VITE_ prefix or enters client props.</li>
      <li>Routing: React Router provides workspace, library, viva and not-found views, with browser back/forward support.</li>
      <li>React: useState holds results, loading, errors and form values. Async API functions use try/catch/finally.</li>
      <li>MongoDB: workspace-to-document references, schema validation and metadata CRUD. Local originals and passages remain authoritative.</li>
      <li>PostgreSQL: each completed retrieval or analysis is a research session with an activity record, written in a transaction and read with a LEFT JOIN.</li>
    </ul>
    <h2>JavaScript examples (demonstrations, not app behavior)</h2>
    <pre>{`console.log('upload started');
setTimeout(() => console.log('poll timer'), 0);
Promise.resolve().then(() => console.log('promise continuation'));
console.log('handler finished');
// started → finished → continuation → timer`}</pre>
    <p>Promise continuations run as microtasks after the current stack clears, before the timer task in this example. Await suspends that async function; CPU-heavy extraction still occupies JavaScript execution time.</p>
    <pre>{`describeSource(); // works: function declaration is hoisted
function describeSource() { return 'PDF or TXT'; }
// Reading a const before initialization throws ReferenceError.
// var is initialized to undefined; its assignment is not hoisted.`}</pre>
    <p>Multer uses error-first callbacks such as cb(null, filename). Our api function returns a Promise; await consumes it with try/catch. Neither mechanism automatically moves CPU work to another thread.</p>
    <h2>Research session history — PostgreSQL JOIN</h2><p>Run a retrieval or analysis first when PostgreSQL is configured. This is independent of the local Activity tab.</p>
    <button className="secondary-button" disabled={busy} onClick={loadHistory}>{busy ? 'Loading…' : 'Load joined session history'}</button>
    {error && <p role="alert">{error}</p>}{sessions && (sessions.length ? <ul>{sessions.map(s => <li key={s.id}><strong>{s.question}</strong> — {s.activity_count} activities<ul>{s.activity.map((a, i) => <li key={i}>{a.kind}: {a.passageCount} retrieved passages</li>)}</ul></li>)}</ul> : <p>No recorded sessions.</p>)}
    <p>See VIVA.md in the repository for every topic, exact implementation references, examiner questions, and the Git workflow.</p>
  </section>;
}
