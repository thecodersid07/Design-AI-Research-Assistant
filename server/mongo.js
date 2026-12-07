import { MongoClient } from 'mongodb';

// Metadata only: large extraction units/passages and originals stay in local storage.
export const mongoSchemas = {
  workspaces: { bsonType: 'object', required: ['_id', 'question', 'version'], properties: {
    _id: { bsonType: 'string' }, question: { bsonType: 'string', maxLength: 4000 }, version: { enum: [2] },
  } },
  documents: { bsonType: 'object', required: ['_id', 'workspaceId', 'name', 'type', 'status', 'size', 'synthetic'], properties: {
    _id: { bsonType: 'string' }, workspaceId: { bsonType: 'string' }, name: { bsonType: 'string', maxLength: 160 },
    type: { enum: ['pdf', 'txt'] }, status: { enum: ['processing', 'ready', 'error'] },
    size: { bsonType: 'number', minimum: 1, maximum: 10485760 }, synthetic: { bsonType: 'bool' },
  } },
};

export async function connectMongo(uri, database = 'researchlens') {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000, connectTimeoutMS: 3000, socketTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(database);
    for (const [name, schema] of Object.entries(mongoSchemas)) {
      if (await db.listCollections({ name }).hasNext()) await db.command({ collMod: name, validator: { $jsonSchema: schema } });
      else await db.createCollection(name, { validator: { $jsonSchema: schema } });
    }
    await db.collection('documents').createIndex({ workspaceId: 1, createdAt: -1 });
    return {
      async sync(workspace) {
        await db.collection('workspaces').updateOne({ _id: workspace.id }, { $set: {
          question: workspace.question, version: workspace.version, updatedAt: new Date(),
        } }, { upsert: true });
        for (const doc of workspace.documents) {
          const { id, storageName, units, pages, ...metadata } = doc;
          await db.collection('documents').replaceOne({ _id: id }, { _id: id, workspaceId: workspace.id,
            ...metadata, passageCount: workspace.passages.filter(p => p.documentId === id).length }, { upsert: true });
        }
        await db.collection('documents').deleteMany({ workspaceId: workspace.id, _id: { $nin: workspace.documents.map(d => d.id) } });
      },
      async read(workspaceId) {
        return { workspace: await db.collection('workspaces').findOne({ _id: workspaceId }),
          documents: await db.collection('documents').find({ workspaceId }).sort({ createdAt: -1 }).toArray() };
      },
      close: () => client.close(),
    };
  } catch (error) { await client.close(); throw error; }
}
