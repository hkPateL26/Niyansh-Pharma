const fs = require('fs');
const path = require('path');

const backupDir = path.join(__dirname, '..', 'backups', 'mongodb_2026-12-06T02-54-24');
const outputSql = path.join(__dirname, '..', 'backups', 'niyansh_pharma_mysql.sql');

function escapeSql(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (val instanceof Date) return `'${val.toISOString().slice(0, 19).replace('T', ' ')}'`;
  if (typeof val === 'object') {
    val = JSON.stringify(val);
  }
  const str = String(val)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\x00/g, '');
  return `'${str}'`;
}

function inferColumnType(values) {
  let hasLongText = false;
  let hasText = false;
  let hasObject = false;
  let hasFloat = false;
  let hasInt = false;
  let hasBool = false;
  let hasDate = false;

  for (const v of values) {
    if (v === null || v === undefined) continue;
    if (typeof v === 'boolean') {
      hasBool = true;
    } else if (typeof v === 'number') {
      if (Number.isInteger(v)) hasInt = true;
      else hasFloat = true;
    } else if (typeof v === 'object') {
      hasObject = true;
    } else if (typeof v === 'string') {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) {
        hasDate = true;
      } else if (v.length > 500) {
        hasLongText = true;
      } else if (v.length > 191) {
        hasText = true;
      }
    }
  }

  if (hasObject || hasLongText) return 'LONGTEXT';
  if (hasText) return 'TEXT';
  if (hasFloat) return 'DOUBLE';
  if (hasInt && !hasText && !hasDate) return 'BIGINT';
  if (hasBool && !hasInt && !hasText) return 'TINYINT(1)';
  if (hasDate && !hasText) return 'VARCHAR(64)';
  return 'VARCHAR(255)';
}

function main() {
  const files = fs.readdirSync(backupDir).filter((f) => f.endsWith('.json') && f !== '_summary.json');
  const out = [];

  out.push('-- Niyansh Pharma MySQL Dump');
  out.push('-- Generated from MongoDB backup');
  out.push('SET NAMES utf8mb4;');
  out.push('SET FOREIGN_KEY_CHECKS = 0;\n');

  for (const file of files) {
    const tableName = path.basename(file, '.json');
    const docs = JSON.parse(fs.readFileSync(path.join(backupDir, file), 'utf8'));

    if (docs.length === 0) {
      out.push(`-- Table \`${tableName}\` had 0 documents in MongoDB`);
      out.push(`CREATE TABLE IF NOT EXISTS \`${tableName}\` (`);
      out.push(`  \`_id\` VARCHAR(64) NOT NULL,`);
      out.push(`  \`data\` LONGTEXT,`);
      out.push(`  PRIMARY KEY (\`_id\`)`);
      out.push(`) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;\n`);
      continue;
    }

    // Collect all unique keys across all documents
    const keySet = new Set();
    for (const doc of docs) {
      Object.keys(doc).forEach((k) => keySet.add(k));
    }
    const keys = Array.from(keySet);

    // Infer types for each key
    const colDefs = keys.map((key) => {
      if (key === '_id') return '  `_id` VARCHAR(64) NOT NULL';
      const sampleVals = docs.map((d) => d[key]);
      const colType = inferColumnType(sampleVals);
      return `  \`${key}\` ${colType} NULL`;
    });

    if (keys.includes('_id')) {
      colDefs.push('  PRIMARY KEY (`_id`)');
    }

    out.push(`DROP TABLE IF EXISTS \`${tableName}\`;`);
    out.push(`CREATE TABLE \`${tableName}\` (`);
    out.push(colDefs.join(',\n'));
    out.push(`) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;\n`);

    // Batch inserts (100 rows per INSERT)
    const batchSize = 100;
    const colList = keys.map((k) => `\`${k}\``).join(', ');
    for (let i = 0; i < docs.length; i += batchSize) {
      const batch = docs.slice(i, i + batchSize);
      const rows = batch.map((doc) => {
        const vals = keys.map((k) => escapeSql(doc[k]));
        return `(${vals.join(', ')})`;
      });
      out.push(`INSERT INTO \`${tableName}\` (${colList}) VALUES\n${rows.join(',\n')};\n`);
    }
  }

  out.push('SET FOREIGN_KEY_CHECKS = 1;');
  fs.writeFileSync(outputSql, out.join('\n'), 'utf8');
  const sizeMb = (fs.statSync(outputSql).size / (1024 * 1024)).toFixed(2);
  console.log(`Generated ${outputSql} (${sizeMb} MB)`);
}

main();
