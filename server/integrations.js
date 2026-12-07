import { connectMongo } from './mongo.js';
import { connectPostgres } from './postgres.js';

export async function createIntegrations(env = process.env) {
  let mongo, postgres;
  const status = { mongo: env.MONGODB_URI ? 'unavailable' : 'disabled', postgres: env.DATABASE_URL ? 'unavailable' : 'disabled' };
  if (env.MONGODB_URI) try { mongo = await connectMongo(env.MONGODB_URI, env.MONGODB_DATABASE); status.mongo = 'connected'; } catch { /* No credentials in logs. */ }
  if (env.DATABASE_URL) try { postgres = await connectPostgres(env.DATABASE_URL); status.postgres = 'connected'; } catch { /* Local mode remains usable. */ }
  return {
    status,
    async sync(workspace) {
      if (!mongo) return;
      try { await mongo.sync(workspace); status.mongo = 'connected'; }
      catch { status.mongo = 'unavailable'; }
    },
    async metadata(id) {
      if (!mongo) return null;
      try { const data = await mongo.read(id); status.mongo = 'connected'; return data; }
      catch { status.mongo = 'unavailable'; return null; }
    },
    async record(id, question, kind, count) {
      if (!postgres) return { saved: false, reason: status.postgres };
      try { const sessionId = await postgres.record(id, question, kind, count); status.postgres = 'connected'; return { saved: true, sessionId }; }
      catch { status.postgres = 'unavailable'; return { saved: false, reason: 'unavailable' }; }
    },
    async sessions(id) {
      if (!postgres) return null;
      try { const rows = await postgres.list(id); status.postgres = 'connected'; return rows; }
      catch { status.postgres = 'unavailable'; return null; }
    },
    async close() { await Promise.all([mongo?.close(), postgres?.close()]); },
  };
}
