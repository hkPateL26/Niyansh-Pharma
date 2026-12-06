const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config();

// Load URI from env or fallback to backend/config/db.js
const dbConfigPath = path.join(__dirname, '..', 'backend', 'config', 'db.js');
let mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;

if (!mongoUri && fs.existsSync(dbConfigPath)) {
  const dbFile = fs.readFileSync(dbConfigPath, 'utf8');
  const match = dbFile.match(/mongodb\+srv:\/\/[^'"`\s]+/);
  if (match) {
    mongoUri = match[0];
  }
}

if (!mongoUri) {
  console.error('Error: No MongoDB URI found.');
  process.exit(1);
}

async function backup() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupDir = path.join(__dirname, '..', 'backups', `mongodb_${timestamp}`);
  fs.mkdirSync(backupDir, { recursive: true });

  console.log('Connecting to MongoDB...');
  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;
  console.log(`Connected to database: ${db.databaseName}`);

  const collections = await db.listCollections().toArray();
  console.log(`Found ${collections.length} collections.`);

  const summary = [];
  for (const col of collections) {
    const name = col.name;
    const docs = await db.collection(name).find({}).toArray();
    const filePath = path.join(backupDir, `${name}.json`);
    fs.writeFileSync(filePath, JSON.stringify(docs, null, 2), 'utf8');
    summary.push({ collection: name, count: docs.length });
    console.log(`  - ${name}: ${docs.length} documents saved`);
  }

  fs.writeFileSync(
    path.join(backupDir, '_summary.json'),
    JSON.stringify({ database: db.databaseName, timestamp, collections: summary }, null, 2),
    'utf8'
  );

  console.log(`\nBackup complete! Saved to: ${backupDir}`);
  await mongoose.disconnect();
}

backup().catch((err) => {
  console.error('Backup failed:', err.message);
  process.exit(1);
});
