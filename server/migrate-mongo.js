import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { connectMongo } from './mongo.js';

if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in your server environment.');
const workspace = JSON.parse(await readFile(path.join(process.env.RESEARCHLENS_DATA_DIR || 'data', 'workspace.json'), 'utf8'));
if (!workspace.id || workspace.version !== 2) throw new Error('Start the current app once to assign a workspace ID and migrate local metadata.');
const mongo = await connectMongo(process.env.MONGODB_URI, process.env.MONGODB_DATABASE);
try { await mongo.sync(workspace); console.log(`Projected ${workspace.documents.length} document metadata records. Local files unchanged.`); }
finally { await mongo.close(); }
