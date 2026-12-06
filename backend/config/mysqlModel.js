const crypto = require('crypto');
const { getPool } = require('./db');

// Fast in-memory cache (Redis-like speed without needing external Redis)
const tableCache = new Map(); // tableName -> Map(cacheKey -> { data, expiresAt })
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

function getCached(tableName, key) {
  const tMap = tableCache.get(tableName);
  if (!tMap) return undefined;
  const entry = tMap.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    tMap.delete(key);
    return undefined;
  }
  return entry.data;
}

function setCached(tableName, key, data) {
  let tMap = tableCache.get(tableName);
  if (!tMap) {
    tMap = new Map();
    tableCache.set(tableName, tMap);
  }
  // Cap per-table cache entries to prevent unbounded RAM growth
  if (tMap.size > 200) {
    const firstKey = tMap.keys().next().value;
    tMap.delete(firstKey);
  }
  tMap.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

function invalidateTableCache(tableName) {
  tableCache.delete(tableName);
}

function generateObjectId() {
  return crypto.randomBytes(12).toString('hex');
}

function parseJsonSafe(val) {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return val;
    }
  }
  return val;
}

function serializeValue(val) {
  if (val === undefined) return null;
  if (val === null) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object') return JSON.stringify(val);
  return val;
}

function hydrateRow(row) {
  if (!row) return null;
  const doc = {};
  for (const [k, v] of Object.entries(row)) {
    doc[k] = parseJsonSafe(v);
  }
  return doc;
}

function buildWhereClause(query = {}) {
  const conditions = [];
  const params = [];

  for (const [key, val] of Object.entries(query)) {
    if (val === undefined) continue;

    if (key === '$or' && Array.isArray(val)) {
      const orParts = [];
      for (const sub of val) {
        const subRes = buildWhereClause(sub);
        if (subRes.sql) {
          orParts.push(`(${subRes.sql})`);
          params.push(...subRes.params);
        }
      }
      if (orParts.length) {
        conditions.push(`(${orParts.join(' OR ')})`);
      }
      continue;
    }

    if (key === '$and' && Array.isArray(val)) {
      for (const sub of val) {
        const subRes = buildWhereClause(sub);
        if (subRes.sql) {
          conditions.push(`(${subRes.sql})`);
          params.push(...subRes.params);
        }
      }
      continue;
    }

    const col = `\`${key}\``;

    if (val === null) {
      conditions.push(`${col} IS NULL`);
    } else if (val instanceof RegExp) {
      conditions.push(`${col} LIKE ?`);
      params.push(`%${val.source}%`);
    } else if (typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
      if (val.$regex !== undefined) {
        const pattern = val.$regex instanceof RegExp ? val.$regex.source : String(val.$regex);
        conditions.push(`${col} LIKE ?`);
        params.push(`%${pattern}%`);
      }
      if (val.$in !== undefined && Array.isArray(val.$in)) {
        if (val.$in.length === 0) {
          conditions.push('1 = 0');
        } else {
          conditions.push(`${col} IN (${val.$in.map(() => '?').join(', ')})`);
          params.push(...val.$in.map(serializeValue));
        }
      }
      if (val.$nin !== undefined && Array.isArray(val.$nin) && val.$nin.length > 0) {
        conditions.push(`(${col} IS NULL OR ${col} NOT IN (${val.$nin.map(() => '?').join(', ')}))`);
        params.push(...val.$nin.map(serializeValue));
      }
      if (val.$ne !== undefined) {
        if (val.$ne === null) conditions.push(`${col} IS NOT NULL`);
        else {
          conditions.push(`(${col} IS NULL OR ${col} != ?)`);
          params.push(serializeValue(val.$ne));
        }
      }
      if (val.$gt !== undefined) {
        conditions.push(`${col} > ?`);
        params.push(serializeValue(val.$gt));
      }
      if (val.$gte !== undefined) {
        conditions.push(`${col} >= ?`);
        params.push(serializeValue(val.$gte));
      }
      if (val.$lt !== undefined) {
        conditions.push(`${col} < ?`);
        params.push(serializeValue(val.$lt));
      }
      if (val.$lte !== undefined) {
        conditions.push(`${col} <= ?`);
        params.push(serializeValue(val.$lte));
      }
    } else {
      conditions.push(`${col} = ?`);
      params.push(serializeValue(val));
    }
  }

  return {
    sql: conditions.join(' AND '),
    params,
  };
}

function buildOrderBy(sortObj) {
  if (!sortObj) return '';
  if (typeof sortObj === 'string') {
    const parts = sortObj.trim().split(/\s+/).map((p) => {
      if (p.startsWith('-')) return `\`${p.slice(1)}\` DESC`;
      return `\`${p}\` ASC`;
    });
    return parts.length ? `ORDER BY ${parts.join(', ')}` : '';
  }
  const parts = Object.entries(sortObj).map(([k, v]) => `\`${k}\` ${v === -1 || v === 'desc' ? 'DESC' : 'ASC'}`);
  return parts.length ? `ORDER BY ${parts.join(', ')}` : '';
}

class QueryBuilder {
  constructor(executor) {
    this._executor = executor;
    this._sort = null;
    this._limit = null;
    this._skip = null;
    this._select = null;
  }

  sort(s) { this._sort = s; return this; }
  limit(n) { this._limit = Number(n); return this; }
  skip(n) { this._skip = Number(n); return this; }
  select(s) { this._select = s; return this; }
  lean() { return this; }
  populate() { return this; }

  exec() {
    return this._executor({
      sort: this._sort,
      limit: this._limit,
      skip: this._skip,
      select: this._select,
    });
  }

  then(resolve, reject) {
    return this.exec().then(resolve, reject);
  }

  catch(reject) {
    return this.exec().catch(reject);
  }
}

function createMySQLModel(tableName, defaults = {}) {
  function attachMethods(doc) {
    if (!doc) return null;
    Object.defineProperty(doc, 'save', {
      enumerable: false,
      value: async function () {
        const pool = getPool();
        const now = new Date().toISOString();
        this.updatedAt = now;
        const cols = Object.keys(this).filter((k) => k !== '_id');
        if (cols.length === 0) return this;
        const setSql = cols.map((k) => `\`${k}\` = ?`).join(', ');
        const params = cols.map((k) => serializeValue(this[k]));
        params.push(this._id);
        await pool.query(`UPDATE \`${tableName}\` SET ${setSql} WHERE \`_id\` = ?`, params);
        invalidateTableCache(tableName);
        return this;
      },
    });
    Object.defineProperty(doc, 'toObject', {
      enumerable: false,
      value: function () { return { ...this }; },
    });
    return doc;
  }

  const Model = function (data = {}) {
    const now = new Date().toISOString();
    const doc = {
      _id: data._id || generateObjectId(),
      ...defaults,
      ...data,
      createdAt: data.createdAt || now,
      updatedAt: data.updatedAt || now,
    };
    Object.defineProperty(doc, 'save', {
      enumerable: false,
      value: async function () {
        return Model.create(this);
      },
    });
    return doc;
  };

  Model.find = (query = {}) => {
    return new QueryBuilder(async ({ sort, limit, skip }) => {
      const cacheKey = `find:${JSON.stringify({ query, sort, limit, skip })}`;
      const cached = getCached(tableName, cacheKey);
      if (cached !== undefined) return cached.map((r) => attachMethods({ ...r }));

      const pool = getPool();
      const { sql: whereSql, params } = buildWhereClause(query);
      let sql = `SELECT * FROM \`${tableName}\``;
      if (whereSql) sql += ` WHERE ${whereSql}`;
      const orderSql = buildOrderBy(sort);
      if (orderSql) sql += ` ${orderSql}`;
      if (limit !== null && Number.isFinite(limit)) {
        sql += ` LIMIT ${limit}`;
        if (skip !== null && Number.isFinite(skip)) {
          sql += ` OFFSET ${skip}`;
        }
      } else if (skip !== null && Number.isFinite(skip)) {
        sql += ` LIMIT 18446744073709551615 OFFSET ${skip}`;
      }
      const [rows] = await pool.query(sql, params);
      const hydrated = rows.map((r) => hydrateRow(r));
      setCached(tableName, cacheKey, hydrated);
      return hydrated.map((r) => attachMethods({ ...r }));
    });
  };

  Model.findOne = (query = {}) => {
    return new QueryBuilder(async ({ sort }) => {
      const pool = getPool();
      const { sql: whereSql, params } = buildWhereClause(query);
      let sql = `SELECT * FROM \`${tableName}\``;
      if (whereSql) sql += ` WHERE ${whereSql}`;
      const orderSql = buildOrderBy(sort);
      if (orderSql) sql += ` ${orderSql}`;
      sql += ' LIMIT 1';
      const [rows] = await pool.query(sql, params);
      return rows.length ? attachMethods(hydrateRow(rows[0])) : null;
    });
  };

  Model.findById = (id) => {
    return Model.findOne({ _id: String(id) });
  };

  Model.create = async (data) => {
    if (Array.isArray(data)) {
      return Model.insertMany(data);
    }
    const pool = getPool();
    const now = new Date().toISOString();
    const doc = {
      _id: data._id || generateObjectId(),
      ...defaults,
      ...data,
      createdAt: data.createdAt || now,
      updatedAt: data.updatedAt || now,
    };
    const keys = Object.keys(doc);
    const cols = keys.map((k) => `\`${k}\``).join(', ');
    const placeholders = keys.map(() => '?').join(', ');
    const params = keys.map((k) => serializeValue(doc[k]));
    await pool.query(`INSERT INTO \`${tableName}\` (${cols}) VALUES (${placeholders})`, params);
    invalidateTableCache(tableName);
    return attachMethods(doc);
  };

  Model.insertMany = async (docs = []) => {
    if (!docs.length) return [];
    const results = [];
    for (const d of docs) {
      results.push(await Model.create(d));
    }
    return results;
  };

  Model.findOneAndUpdate = async (query, update = {}, opts = {}) => {
    const existing = await Model.findOne(query);
    if (!existing) {
      if (opts.upsert) {
        const merged = { ...query, ...(update.$set || update) };
        return Model.create(merged);
      }
      return null;
    }
    const pool = getPool();
    const patch = { ...(update.$set || {}), ...(!update.$set && !update.$inc ? update : {}) };
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        patch[k] = (Number(existing[k]) || 0) + Number(v);
      }
    }
    patch.updatedAt = new Date().toISOString();
    const keys = Object.keys(patch).filter((k) => k !== '_id');
    if (keys.length) {
      const setSql = keys.map((k) => `\`${k}\` = ?`).join(', ');
      const params = keys.map((k) => serializeValue(patch[k]));
      params.push(existing._id);
      await pool.query(`UPDATE \`${tableName}\` SET ${setSql} WHERE \`_id\` = ?`, params);
      invalidateTableCache(tableName);
    }
    return Model.findById(existing._id);
  };

  Model.findByIdAndUpdate = async (id, update = {}, opts = {}) => {
    return Model.findOneAndUpdate({ _id: String(id) }, update, opts);
  };

  Model.findOneAndDelete = async (query) => {
    const existing = await Model.findOne(query);
    if (!existing) return null;
    const pool = getPool();
    await pool.query(`DELETE FROM \`${tableName}\` WHERE \`_id\` = ?`, [existing._id]);
    invalidateTableCache(tableName);
    return existing;
  };

  Model.findByIdAndDelete = async (id) => {
    return Model.findOneAndDelete({ _id: String(id) });
  };

  Model.deleteMany = async (query = {}) => {
    const pool = getPool();
    const { sql: whereSql, params } = buildWhereClause(query);
    let sql = `DELETE FROM \`${tableName}\``;
    if (whereSql) sql += ` WHERE ${whereSql}`;
    const [res] = await pool.query(sql, params);
    invalidateTableCache(tableName);
    return { deletedCount: res.affectedRows };
  };

  Model.updateMany = async (query = {}, update = {}) => {
    const pool = getPool();
    const { sql: whereSql, params: whereParams } = buildWhereClause(query);
    const patch = { ...(update.$set || update), updatedAt: new Date().toISOString() };
    const keys = Object.keys(patch).filter((k) => k !== '_id');
    const setSql = keys.map((k) => `\`${k}\` = ?`).join(', ');
    const setParams = keys.map((k) => serializeValue(patch[k]));
    let sql = `UPDATE \`${tableName}\` SET ${setSql}`;
    if (whereSql) sql += ` WHERE ${whereSql}`;
    const [res] = await pool.query(sql, [...setParams, ...whereParams]);
    invalidateTableCache(tableName);
    return { modifiedCount: res.affectedRows };
  };

  Model.countDocuments = async (query = {}) => {
    const pool = getPool();
    const { sql: whereSql, params } = buildWhereClause(query);
    let sql = `SELECT COUNT(*) AS cnt FROM \`${tableName}\``;
    if (whereSql) sql += ` WHERE ${whereSql}`;
    const [rows] = await pool.query(sql, params);
    return Number(rows[0]?.cnt || 0);
  };

  Model.distinct = async (field, query = {}) => {
    const pool = getPool();
    const { sql: whereSql, params } = buildWhereClause(query);
    let sql = `SELECT DISTINCT \`${field}\` AS val FROM \`${tableName}\``;
    if (whereSql) sql += ` WHERE ${whereSql}`;
    const [rows] = await pool.query(sql, params);
    return rows.map((r) => parseJsonSafe(r.val)).filter((v) => v !== null && v !== undefined);
  };

  return Model;
}

module.exports = { createMySQLModel };
