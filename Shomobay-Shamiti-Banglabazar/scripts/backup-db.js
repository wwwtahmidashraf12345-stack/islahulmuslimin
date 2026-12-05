require('dotenv').config();

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');

async function backupDatabase() {
  await connectDB();

  const db = mongoose.connection.db;
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(__dirname, '..', 'backups', timestamp);
  fs.mkdirSync(backupDir, { recursive: true });

  const manifest = {
    database: db.databaseName,
    createdAt: new Date().toISOString(),
    collections: [],
  };

  for (const item of collections) {
    const name = item.name;
    const documents = await db.collection(name).find({}).toArray();
    fs.writeFileSync(
      path.join(backupDir, `${name}.json`),
      mongoose.mongo.BSON.EJSON.stringify(documents, null, 2),
      'utf8'
    );
    manifest.collections.push({ name, documentCount: documents.length });
  }

  fs.writeFileSync(
    path.join(backupDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );

  console.log(`ব্যাকআপ তৈরি হয়েছে: ${backupDir}`);
  await mongoose.disconnect();
}

backupDatabase().catch(async (error) => {
  console.error('ব্যাকআপ ব্যর্থ:', error.message);
  await mongoose.disconnect();
  process.exit(1);
});
