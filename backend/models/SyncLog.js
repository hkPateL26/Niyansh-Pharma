const crypto = require('crypto');
const { getPool } = require('../config/db');

let tableEnsured = false;

async function ensureSyncLogsTable() {
  if (tableEnsured) return;
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`synclogs\` (
      \`_id\` VARCHAR(64) NOT NULL,
      \`data\` LONGTEXT,
      PRIMARY KEY (\`_id\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  tableEnsured = true;
}

function hydrateSyncRow(row) {
  if (!row) return null;
  if (row.data && typeof row.data === 'string') {
    try {
      const parsed = JSON.parse(row.data);
      return { _id: row._id, ...parsed };
    } catch (_) {
      return { _id: row._id };
    }
  }
  if (row.data && typeof row.data === 'object') {
    return { _id: row._id, ...row.data };
  }
  return { ...row };
}

const SyncLog = {
  async create(entry = {}) {
    await ensureSyncLogsTable();
    const pool = getPool();
    const id = entry._id || crypto.randomBytes(12).toString('hex');
    const payload = {
      ...entry,
      _id: id,
      timestamp: entry.timestamp || new Date().toISOString(),
      createdAt: entry.createdAt || new Date().toISOString(),
    };

    await pool.query(
      'INSERT INTO `synclogs` (`_id`, `data`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `data` = VALUES(`data`)',
      [id, JSON.stringify(payload)]
    );

    // Best-effort 7-day retention pruning (cap rows so table stays fast)
    try {
      const [rows] = await pool.query('SELECT `_id`, `data` FROM `synclogs`');
      if (rows.length > 200) {
        const cutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const staleIds = rows
          .filter((r) => {
            const h = hydrateSyncRow(r);
            const ts = Date.parse(h?.timestamp || h?.createdAt || '');
            return Number.isFinite(ts) && ts < cutoffMs;
          })
          .map((r) => r._id);
        if (staleIds.length > 0) {
          await pool.query(
            `DELETE FROM \`synclogs\` WHERE \`_id\` IN (${staleIds.map(() => '?').join(', ')})`,
            staleIds
          );
        }
      }
    } catch (_) {
      // Non-blocking cleanup
    }

    return payload;
  },

  async findRecent(limit = 50) {
    await ensureSyncLogsTable();
    const pool = getPool();
    const [rows] = await pool.query('SELECT `_id`, `data` FROM `synclogs`');
    const logs = rows
      .map(hydrateSyncRow)
      .filter(Boolean)
      .sort((a, b) => {
        const ta = Date.parse(a.timestamp || a.createdAt || '') || 0;
        const tb = Date.parse(b.timestamp || b.createdAt || '') || 0;
        return tb - ta;
      });
    return logs.slice(0, Math.max(1, Number(limit) || 50));
  },

  async findBySyncId(syncId) {
    if (!syncId) return null;
    await ensureSyncLogsTable();
    const pool = getPool();
    const [rows] = await pool.query('SELECT `_id`, `data` FROM `synclogs`');
    for (const r of rows) {
      const h = hydrateSyncRow(r);
      if (h && h.syncId === syncId) return h;
    }
    return null;
  },

  async updateById(id, payload) {
    if (!id) return null;
    await ensureSyncLogsTable();
    const pool = getPool();
    await pool.query(
      'UPDATE `synclogs` SET `data` = ? WHERE `_id` = ?',
      [JSON.stringify({ ...payload, _id: id }), id]
    );
    return { ...payload, _id: id };
  },
};

module.exports = SyncLog;
