import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';
import pg from 'pg';
import { connectMongo } from './mongo.js';
import { connectPostgres } from './postgres.js';
import { createIntegrations } from './integrations.js';

test('database-free mode explicitly disables optional stores', async () => {
  const stores = await createIntegrations({});
  assert.deepEqual(stores.status, { mongo: 'disabled', postgres: 'disabled' });
  assert.equal(await stores.sessions('x'), null);
  assert.equal(await stores.metadata('x'), null);
  assert.equal((await stores.record('x', 'question', 'retrieval', 0)).saved, false);
  await stores.sync({}); await stores.close();
});
test('configured database outages do not prevent local fallback', async () => {
  const stores = await createIntegrations({ MONGODB_URI: 'mongodb://127.0.0.1:1', DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test' });
  assert.deepEqual(stores.status, { mongo: 'unavailable', postgres: 'unavailable' });
  assert.equal((await stores.record('x', 'question', 'retrieval', 0)).saved, false);
  await stores.close();
});
test('LIVE MongoDB metadata CRUD, workspace scoping, schemas and idempotent migration', { skip: !process.env.TEST_MONGODB_URI }, async () => {
  const name = 'researchlens_test_' + randomUUID().replaceAll('-', '');
  const client = new MongoClient(process.env.TEST_MONGODB_URI);
  const store = await connectMongo(process.env.TEST_MONGODB_URI, name);
  const workspace = { id: randomUUID(), version: 2, question: 'tutoring', passages: [], documents: [{
    id: randomUUID(), name: 'test.txt', size: 30, type: 'txt', status: 'processing', synthetic: false,
    storageName: 'private.txt', units: [{ text: 'private text' }], createdAt: new Date().toISOString(),
  }] };
  try {
    await store.sync(workspace); await store.sync(workspace);
    let result = await store.read(workspace.id);
    assert.equal(result.documents.length, 1);
    assert.equal(result.documents[0].units, undefined); assert.equal(result.documents[0].storageName, undefined);
    workspace.question = 'updated'; workspace.documents[0].status = 'ready';
    await store.sync(workspace);
    result = await store.read(workspace.id);
    assert.equal(result.workspace.question, 'updated'); assert.equal(result.documents[0].status, 'ready');
    assert.equal((await store.read(randomUUID())).documents.length, 0);
    await client.connect();
    await assert.rejects(client.db(name).collection('documents').insertOne({ _id: 'bad', type: 'exe' }));
    workspace.documents = []; await store.sync(workspace);
    assert.equal((await store.read(workspace.id)).documents.length, 0);
  } finally {
    await store.close();
    assert.match(name, /^researchlens_test_[a-f0-9]+$/);
    await client.db(name).dropDatabase(); await client.close();
  }
});
test('LIVE PostgreSQL JOIN, empty sessions, FK enforcement, rollback and workspace isolation', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const admin = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL }); await admin.connect();
  const schema = 'rl_test_' + randomUUID().replaceAll('-', '');
  await admin.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(process.env.TEST_DATABASE_URL); url.searchParams.set('options', `-c search_path=${schema}`);
  let store;
  try {
    store = await connectPostgres(url.href);
    const workspaceId = randomUUID();
    await store.record(workspaceId, "tutoring'; DROP TABLE research_sessions; --", 'retrieval', 2);
    await admin.query(`INSERT INTO ${schema}.research_sessions(id, workspace_id, question) VALUES ($1,$2,$3)`, [randomUUID(), workspaceId, 'No activities yet']);
    const rows = await store.list(workspaceId);
    assert.equal(rows.length, 2);
    assert.ok(rows.some(row => row.activity_count === 0 && row.activity.length === 0));
    assert.ok(rows.some(row => row.activity_count === 1 && row.activity[0].passageCount === 2));
    assert.deepEqual(await store.list(randomUUID()), []);
    await assert.rejects(store.record(workspaceId, 'must roll back', 'invalid', 1));
    assert.equal((await store.list(workspaceId)).length, 2);
    await assert.rejects(admin.query(`INSERT INTO ${schema}.session_activity(id, session_id, kind, passage_count) VALUES ($1,$2,$3,$4)`, [randomUUID(), randomUUID(), 'retrieval', 1]));
  } finally {
    await store?.close(); assert.match(schema, /^rl_test_[a-f0-9]+$/);
    await admin.query(`DROP SCHEMA ${schema} CASCADE`); await admin.end();
  }
});
