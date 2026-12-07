import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

export const SESSION_JOIN = `SELECT s.id, s.question, s.created_at,
  count(a.id)::integer AS activity_count,
  coalesce(json_agg(json_build_object('kind', a.kind, 'passageCount', a.passage_count,
    'createdAt', a.created_at) ORDER BY a.created_at) FILTER (WHERE a.id IS NOT NULL), '[]') AS activity
FROM (SELECT * FROM research_sessions WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 20) s
LEFT JOIN session_activity a ON a.session_id = s.id
GROUP BY s.id, s.question, s.created_at ORDER BY s.created_at DESC`;

export async function connectPostgres(connectionString) {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 3000, statement_timeout: 5000, max: 3 });
  // Idle socket errors must not terminate local document workflows.
  pool.on('error', () => {});
  try {
    await pool.query(await readFile(new URL('./sessions.sql', import.meta.url), 'utf8'));
    return {
      async record(workspaceId, question, kind, passageCount) {
        const client = await pool.connect(), id = randomUUID();
        try {
          await client.query('BEGIN');
          await client.query('INSERT INTO research_sessions(id, workspace_id, question) VALUES ($1,$2,$3)', [id, workspaceId, question]);
          await client.query('INSERT INTO session_activity(id, session_id, kind, passage_count) VALUES ($1,$2,$3,$4)', [randomUUID(), id, kind, passageCount]);
          await client.query('COMMIT');
          return id;
        } catch (error) { await client.query('ROLLBACK'); throw error; }
        finally { client.release(); }
      },
      async list(workspaceId) { return (await pool.query(SESSION_JOIN, [workspaceId])).rows; },
      close: () => pool.end(),
    };
  } catch (error) { await pool.end(); throw error; }
}
