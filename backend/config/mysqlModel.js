const crypto = require('crypto');
const { getPool } = require('./db');
const { ensureSchema } = require('./ensureSchema');

// Safe identifier validator - only alphanumeric and underscore allowed
const SAFE_IDENTIFIER_REGEX = /^[a-zA-Z0-9_]+$/;
const MAX_LIMIT = 1000; // Safe upper cap for LIMIT

function validateIdentifier(identifier, context = 'identifier') {
  if (!identifier || typeof identifier !== 'string' || !SAFE_IDENTIFIER_REGEX.test(identifier)) {
    throw new Error(`Invalid ${context}: ${identifier}. Only alphanumeric and underscore allowed.`);
  }
  return identifier;
}

function sanitizeLimit(limit) {
  const num = Number(limit);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(Math.floor(num), MAX_LIMIT));
}

function sanitizeOffset(offset) {
  const num = Number(offset);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.floor(num));
}

// Cached table column sets for automatic schema evolution
const tableColumnsCache = new Map(); // tableName -> Set<string>

async function ensureTableColumns(tableName, keys = []) {
  await ensureSchema();
  const validKeys = keys.filter((k) => /^[a-zA-Z0-9_]+$/.test(k));
  if (!validKeys.length) return;

  const pool = getPool();
  let colSet = tableColumnsCache.get(tableName);
  if (!colSet) {
    const [cols] = await pool.query(`SHOW COLUMNS FROM \`${tableName}\``);
    colSet = new Set(cols.map((c) => c.Field));
    tableColumnsCache.set(tableName, colSet);
  }

  for (const key of validKeys) {
    if (!colSet.has(key)) {
      try {
        await pool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${key}\` LONGTEXT NULL`);
      } catch (err) {
        if (err && err.code !== 'ER_DUP_FIELDNAME') {
          console.warn(`Column auto-add notice (${tableName}.${key}):`, err.message);
        }
      }
      colSet.add(key);
    }
  }
}

function extractQueryColumns(query = {}, sortObj = null, extraField = null) {
  const cols = new Set();
  const walk = (q) => {
    if (!q || typeof q !== 'object' || Array.isArray(q)) return;
    for (const [k, v] of Object.entries(q)) {
      if ((k === '$or' || k === '$and') && Array.isArray(v)) {
        v.forEach(walk);
      } else if (!k.startsWith('$')) {
        const root = k.includes('.') ? k.split('.')[0] : k;
        if (/^[a-zA-Z0-9_]+$/.test(root)) cols.add(root);
      }
    }
  };
  walk(query);
  if (sortObj) {
    if (typeof sortObj === 'string') {
      sortObj.trim().split(/\s+/).forEach((p) => {
        const c = p.startsWith('-') ? p.slice(1) : p;
        if (/^[a-zA-Z0-9_]+$/.test(c)) cols.add(c);
      });
    } else if (typeof sortObj === 'object') {
      for (const [k, v] of Object.entries(sortObj)) {
        if (!(v && typeof v === 'object' && v.$meta) && /^[a-zA-Z0-9_]+$/.test(k)) {
          cols.add(k);
        }
      }
    }
  }
  if (extraField && /^[a-zA-Z0-9_]+$/.test(extraField)) {
    cols.add(extraField);
  }
  return Array.from(cols);
}

function applySelectProjection(doc, selectSpec) {
  if (!doc || !selectSpec || typeof selectSpec !== 'string') return doc;
  const tokens = selectSpec.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return doc;
  const exclusions = tokens.filter((t) => t.startsWith('-')).map((t) => t.slice(1));
  if (exclusions.length) {
    const copy = { ...doc };
    for (const ex of exclusions) {
      delete copy[ex];
    }
    return copy;
  }
  return doc;
}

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

function unescapeSimpleRegexLiteral(str) {
  return str.replace(/\\([.*+?^${}()|[\]\\/])/g, '$1');
}

function hasUnescapedRegexMeta(str) {
  // Strip escaped pairs first, then check if any regex metacharacters remain
  const stripped = str.replace(/\\./g, '');
  return /[.*+?^${}()|[\]]/.test(stripped);
}

function escapeSqlLike(str) {
  return str.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function buildRegexCondition(col, rawPattern, params) {
  const pattern = rawPattern instanceof RegExp ? rawPattern.source : String(rawPattern ?? '');
  if (!pattern) {
    return '1 = 1';
  }

  // Exact anchored match: ^...$ where inner content has no unescaped regex operators
  if (pattern.startsWith('^') && pattern.endsWith('$')) {
    const inner = pattern.slice(1, -1);
    if (!hasUnescapedRegexMeta(inner)) {
      params.push(unescapeSimpleRegexLiteral(inner).trim());
      return `LOWER(TRIM(${col})) = LOWER(?)`;
    }
  }

  // Plain substring match (e.g. from escapeRegex(search))
  if (!hasUnescapedRegexMeta(pattern)) {
    const literal = unescapeSimpleRegexLiteral(pattern);
    params.push(`%${escapeSqlLike(literal)}%`);
    return `LOWER(COALESCE(${col}, '')) LIKE LOWER(?) ESCAPE '\\\\'`;
  }

  // General regex fallback using MySQL REGEXP
  params.push(pattern);
  return `LOWER(COALESCE(${col}, '')) REGEXP LOWER(?)`;
}

function stringifyQueryForCache(obj) {
  return JSON.stringify(obj, (_, v) =>
    v instanceof RegExp ? { __regex: v.source, flags: v.flags } : v
  );
}

function buildWhereClause(query = {}, tableName = '') {
  const conditions = [];
  const params = [];

  for (const [key, val] of Object.entries(query)) {
    if (val === undefined) continue;

    if (key === '$or' && Array.isArray(val)) {
      const orParts = [];
      for (const sub of val) {
        const subRes = buildWhereClause(sub, tableName);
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
        const subRes = buildWhereClause(sub, tableName);
        if (subRes.sql) {
          conditions.push(`(${subRes.sql})`);
          params.push(...subRes.params);
        }
      }
      continue;
    }

    if (key === '$text' && val && typeof val === 'object' && typeof val.$search === 'string') {
      const tokens = val.$search.trim().split(/\s+/).filter((t) => t.length >= 2).slice(0, 4);
      if (tokens.length > 0 && tableName === 'products') {
        const tokenParts = [];
        for (const tok of tokens) {
          tokenParts.push(
            "(COALESCE(`name`, '') LIKE ? OR COALESCE(`brand`, '') LIKE ? OR COALESCE(`composition`, '') LIKE ? OR COALESCE(`company`, '') LIKE ? OR COALESCE(`category`, '') LIKE ?)"
          );
          const likeTok = `%${tok}%`;
          params.push(likeTok, likeTok, likeTok, likeTok, likeTok);
        }
        conditions.push(`(${tokenParts.join(' OR ')})`);
      }
      continue;
    }

    // Handle dot-notation JSON array checks e.g. { 'payments.0': { $exists: true } }
    if (key.includes('.')) {
      const rootField = key.split('.')[0].replace(/[^a-zA-Z0-9_]/g, '');
      if (!rootField) continue;
      const colRoot = `\`${rootField}\``;
      if (val && typeof val === 'object' && val.$exists !== undefined) {
        if (val.$exists) {
          conditions.push(`(${colRoot} IS NOT NULL AND CHAR_LENGTH(TRIM(${colRoot})) > 2 AND TRIM(${colRoot}) != '[]' AND TRIM(${colRoot}) != '{}')`);
        } else {
          conditions.push(`(${colRoot} IS NULL OR CHAR_LENGTH(TRIM(${colRoot})) <= 2 OR TRIM(${colRoot}) = '[]' OR TRIM(${colRoot}) = '{}')`);
        }
      }
      continue;
    }

    const col = `\`${key}\``;

    if (val === null) {
      conditions.push(`${col} IS NULL`);
    } else if (val instanceof RegExp) {
      conditions.push(buildRegexCondition(col, val, params));
    } else if (typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
      if (val.$exists !== undefined) {
        if (val.$exists) {
          conditions.push(`(${col} IS NOT NULL AND ${col} != '')`);
        } else {
          conditions.push(`(${col} IS NULL OR ${col} = '')`);
        }
      }
      if (val.$regex !== undefined) {
        conditions.push(buildRegexCondition(col, val.$regex, params));
      }
      if (val.$not !== undefined) {
        if (val.$not instanceof RegExp) {
          conditions.push(`(${col} IS NULL OR NOT (${buildRegexCondition(col, val.$not, params)}))`);
        } else if (val.$not && typeof val.$not === 'object' && val.$not.$regex !== undefined) {
          conditions.push(`(${col} IS NULL OR NOT (${buildRegexCondition(col, val.$not.$regex, params)}))`);
        } else if (val.$not !== null) {
          conditions.push(`(${col} IS NULL OR ${col} != ?)`);
          params.push(serializeValue(val.$not));
        }
      }
      if (val.$in !== undefined && Array.isArray(val.$in)) {
        if (val.$in.length === 0) {
          conditions.push('1 = 0');
        } else if (val.$in.some((item) => item instanceof RegExp)) {
          const inParts = val.$in.map((item) => {
            if (item instanceof RegExp) {
              return buildRegexCondition(col, item, params);
            }
            params.push(serializeValue(item));
            return `${col} = ?`;
          });
          conditions.push(`(${inParts.join(' OR ')})`);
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
      const field = p.startsWith('-') ? p.slice(1) : p;
      // Validate field identifier
      validateIdentifier(field, 'sort field');
      if (p.startsWith('-')) return `\`${field}\` DESC`;
      return `\`${field}\` ASC`;
    });
    return parts.length ? `ORDER BY ${parts.join(', ')}` : '';
  }
  const parts = Object.entries(sortObj)
    .filter(([, v]) => !(v && typeof v === 'object' && v.$meta))
    .map(([k, v]) => {
      // Validate field identifier
      validateIdentifier(k, 'sort field');
      return `\`${k}\` ${v === -1 || v === 'desc' ? 'DESC' : 'ASC'}`;
    });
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
      configurable: true,
      value: async function () {
        const pool = getPool();
        const now = new Date().toISOString();
        this.updatedAt = now;
        const cols = Object.keys(this).filter((k) => k !== '_id' && /^[a-zA-Z0-9_]+$/.test(k));
        if (cols.length === 0) return this;
        await ensureTableColumns(tableName, cols);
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
      configurable: true,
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
      configurable: true,
      value: async function () {
        return Model.create(this);
      },
    });
    return doc;
  };

  Model.find = (query = {}) => {
    // Validate tableName to prevent SQL injection
    validateIdentifier(tableName, 'tableName');
    
    return new QueryBuilder(async ({ sort, limit, skip, select }) => {
      // Sanitize limit and offset
      const safeLimit = limit !== null ? sanitizeLimit(limit) : null;
      const safeSkip = skip !== null ? sanitizeOffset(skip) : null;
      
      const cacheKey = `find:${stringifyQueryForCache({ query, sort, limit: safeLimit, skip: safeSkip })}`;
      const cached = getCached(tableName, cacheKey);
      if (cached !== undefined) {
        return cached.map((r) => attachMethods(applySelectProjection({ ...r }, select)));
      }

      await ensureSchema();
      const queryCols = extractQueryColumns(query, sort);
      if (queryCols.length) await ensureTableColumns(tableName, queryCols);
      const pool = getPool();
      const { sql: whereSql, params } = buildWhereClause(query, tableName);
      const orderSql = buildOrderBy(sort);

      let rows = [];
      if (orderSql) {
        // Two-step sorted fetch prevents MySQL ER_OUT_OF_SORTMEMORY on tables with LONGTEXT blobs
        try {
          let idSql = `SELECT \`_id\` FROM \`${tableName}\``;
          if (whereSql) idSql += ` WHERE ${whereSql}`;
          idSql += ` ${orderSql}`;
          if (safeLimit !== null) {
            idSql += ` LIMIT ${safeLimit}`;
            if (safeSkip !== null) {
              idSql += ` OFFSET ${safeSkip}`;
            }
          } else if (safeSkip !== null) {
            idSql += ` LIMIT 18446744073709551615 OFFSET ${safeSkip}`;
          }
          const [idRows] = await pool.query(idSql, params);
          if (!idRows.length) {
            setCached(tableName, cacheKey, []);
            return [];
          }
          const orderedIds = idRows.map((r) => r._id);
          const rowMap = new Map();
          for (let i = 0; i < orderedIds.length; i += 1500) {
            const chunkIds = orderedIds.slice(i, i + 1500);
            const placeholders = chunkIds.map(() => '?').join(', ');
            const [fullRows] = await pool.query(
              `SELECT * FROM \`${tableName}\` WHERE \`_id\` IN (${placeholders})`,
              chunkIds
            );
            for (const r of fullRows) {
              rowMap.set(String(r._id), r);
            }
          }
          rows = orderedIds.map((id) => rowMap.get(String(id))).filter(Boolean);
        } catch (sortErr) {
          console.warn(`[MySQLModel:${tableName}] Sort fallback notice:`, sortErr.message);
          let fbSql = `SELECT * FROM \`${tableName}\``;
          if (whereSql) fbSql += ` WHERE ${whereSql}`;
          const [fbRows] = await pool.query(fbSql, params);
          const sorted = fbRows.slice();
          if (sort && typeof sort === 'object') {
            const entries = Object.entries(sort).filter(([, v]) => !(v && typeof v === 'object' && v.$meta));
            sorted.sort((a, b) => {
              for (const [k, dir] of entries) {
                const av = a[k] ?? '';
                const bv = b[k] ?? '';
                if (av < bv) return dir === -1 || dir === 'desc' ? 1 : -1;
                if (av > bv) return dir === -1 || dir === 'desc' ? -1 : 1;
              }
              return 0;
            });
          }
          const start = safeSkip !== null ? safeSkip : 0;
          rows = safeLimit !== null ? sorted.slice(start, start + safeLimit) : sorted.slice(start);
        }
      } else {
        let sql = `SELECT * FROM \`${tableName}\``;
        if (whereSql) sql += ` WHERE ${whereSql}`;
        if (safeLimit !== null) {
          sql += ` LIMIT ${safeLimit}`;
          if (safeSkip !== null) {
            sql += ` OFFSET ${safeSkip}`;
          }
        } else if (safeSkip !== null) {
          sql += ` LIMIT 18446744073709551615 OFFSET ${safeSkip}`;
        }
        const [rawRows] = await pool.query(sql, params);
        rows = rawRows;
      }

      const hydrated = rows.map((r) => hydrateRow(r));
      setCached(tableName, cacheKey, hydrated);
      return hydrated.map((r) => attachMethods(applySelectProjection({ ...r }, select)));
    });
  };

  Model.findOne = (query = {}) => {
    // Validate tableName to prevent SQL injection
    validateIdentifier(tableName, 'tableName');
    
    return new QueryBuilder(async ({ sort, select }) => {
      await ensureSchema();
      const queryCols = extractQueryColumns(query, sort);
      if (queryCols.length) await ensureTableColumns(tableName, queryCols);
      const pool = getPool();
      const { sql: whereSql, params } = buildWhereClause(query, tableName);
      let sql = `SELECT * FROM \`${tableName}\``;
      if (whereSql) sql += ` WHERE ${whereSql}`;
      const orderSql = buildOrderBy(sort);
      if (orderSql) sql += ` ${orderSql}`;
      sql += ' LIMIT 1';
      const [rows] = await pool.query(sql, params);
      return rows.length ? attachMethods(applySelectProjection(hydrateRow(rows[0]), select)) : null;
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
    const keys = Object.keys(doc).filter((k) => /^[a-zA-Z0-9_]+$/.test(k));
    await ensureTableColumns(tableName, keys);
    const cols = keys.map((k) => `\`${k}\``).join(', ');
    const placeholders = keys.map(() => '?').join(', ');
    const params = keys.map((k) => serializeValue(doc[k]));
    await pool.query(`INSERT INTO \`${tableName}\` (${cols}) VALUES (${placeholders})`, params);
    invalidateTableCache(tableName);
    return attachMethods(doc);
  };

  Model.insertBatch = async (docs = [], chunkSize = 200) => {
    if (!Array.isArray(docs) || docs.length === 0) return 0;
    const now = new Date().toISOString();
    const normalized = docs.map((d) => ({
      _id: d._id || generateObjectId(),
      ...defaults,
      ...d,
      createdAt: d.createdAt || now,
      updatedAt: d.updatedAt || now,
    }));
    const keySet = new Set();
    for (const d of normalized) {
      for (const k of Object.keys(d)) {
        if (/^[a-zA-Z0-9_]+$/.test(k)) keySet.add(k);
      }
    }
    const keys = Array.from(keySet);
    await ensureTableColumns(tableName, keys);

    const pool = getPool();
    const colsSql = keys.map((k) => `\`${k}\``).join(', ');
    const rowPlaceholder = `(${keys.map(() => '?').join(', ')})`;
    let inserted = 0;

    const runChunk = async (batch) => {
      const placeholders = batch.map(() => rowPlaceholder).join(', ');
      const params = [];
      for (const d of batch) {
        for (const k of keys) {
          params.push(serializeValue(d[k]));
        }
      }
      const [res] = await pool.query(
        `INSERT IGNORE INTO \`${tableName}\` (${colsSql}) VALUES ${placeholders}`,
        params
      );
      return res.affectedRows || 0;
    };

    for (let i = 0; i < normalized.length; i += chunkSize) {
      const batch = normalized.slice(i, i + chunkSize);
      try {
        inserted += await runChunk(batch);
      } catch (err) {
        console.warn(`insertBatch chunk retry (${tableName} @ ${i}):`, err.message);
        for (let j = 0; j < batch.length; j += 25) {
          const sub = batch.slice(j, j + 25);
          try {
            inserted += await runChunk(sub);
          } catch (subErr) {
            console.warn(`insertBatch sub-chunk notice (${tableName} @ ${i + j}):`, subErr.message);
          }
        }
      }
    }

    invalidateTableCache(tableName);
    return inserted;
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
        const merged = {
          ...query,
          ...(update.$setOnInsert || {}),
          ...(update.$set || (!update.$setOnInsert && !update.$inc ? update : {})),
        };
        return Model.create(merged);
      }
      return null;
    }
    const pool = getPool();
    const patch = {
      ...(update.$set || {}),
      ...(!update.$set && !update.$inc && !update.$setOnInsert ? update : {}),
    };
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        patch[k] = (Number(existing[k]) || 0) + Number(v);
      }
    }
    patch.updatedAt = new Date().toISOString();
    const keys = Object.keys(patch).filter((k) => k !== '_id' && /^[a-zA-Z0-9_]+$/.test(k));
    if (keys.length) {
      await ensureTableColumns(tableName, keys);
      const setSql = keys.map((k) => `\`${k}\` = ?`).join(', ');
      const params = keys.map((k) => serializeValue(patch[k]));
      params.push(existing._id);
      await pool.query(`UPDATE \`${tableName}\` SET ${setSql} WHERE \`_id\` = ?`, params);
      if (!opts._skipCacheInvalidate) {
        invalidateTableCache(tableName);
      }
    }
    return Model.findById(existing._id);
  };

  Model.findByIdAndUpdate = async (id, update = {}, opts = {}) => {
    return Model.findOneAndUpdate({ _id: String(id) }, update, opts);
  };

  Model.updateOne = async (query, update = {}, opts = {}) => {
    const existing = await Model.findOne(query);
    if (!existing) {
      if (opts.upsert) {
        await Model.findOneAndUpdate(query, update, opts);
        return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
      }
      return { matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };
    }
    await Model.findOneAndUpdate({ _id: existing._id }, update, { ...opts, upsert: false });
    return { matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
  };

  Model.findOneAndDelete = async (query) => {
    const existing = await Model.findOne(query);
    if (!existing) return null;
    const pool = getPool();
    await pool.query(`DELETE FROM \`${tableName}\` WHERE \`_id\` = ?`, [existing._id]);
    invalidateTableCache(tableName);
    return existing;
  };

  Model.deleteOne = async (query) => {
    const deleted = await Model.findOneAndDelete(query);
    return { deletedCount: deleted ? 1 : 0 };
  };

  Model.findByIdAndDelete = async (id) => {
    return Model.findOneAndDelete({ _id: String(id) });
  };

  Model.deleteMany = async (query = {}) => {
    await ensureSchema();
    const queryCols = extractQueryColumns(query);
    if (queryCols.length) await ensureTableColumns(tableName, queryCols);
    const pool = getPool();
    const { sql: whereSql, params } = buildWhereClause(query, tableName);
    let sql = `DELETE FROM \`${tableName}\``;
    if (whereSql) sql += ` WHERE ${whereSql}`;
    const [res] = await pool.query(sql, params);
    invalidateTableCache(tableName);
    return { deletedCount: res.affectedRows };
  };

  Model.updateMany = async (query = {}, update = {}) => {
    await ensureSchema();
    const pool = getPool();
    const { sql: whereSql, params: whereParams } = buildWhereClause(query, tableName);
    const patch = { ...(update.$set || update), updatedAt: new Date().toISOString() };
    const keys = Object.keys(patch).filter((k) => k !== '_id' && /^[a-zA-Z0-9_]+$/.test(k));
    const allCols = Array.from(new Set([...keys, ...extractQueryColumns(query)]));
    await ensureTableColumns(tableName, allCols);
    const setSql = keys.map((k) => `\`${k}\` = ?`).join(', ');
    const setParams = keys.map((k) => serializeValue(patch[k]));
    let sql = `UPDATE \`${tableName}\` SET ${setSql}`;
    if (whereSql) sql += ` WHERE ${whereSql}`;
    const [res] = await pool.query(sql, [...setParams, ...whereParams]);
    invalidateTableCache(tableName);
    return { modifiedCount: res.affectedRows };
  };

  Model.countDocuments = async (query = {}) => {
    await ensureSchema();
    const queryCols = extractQueryColumns(query);
    if (queryCols.length) await ensureTableColumns(tableName, queryCols);
    const pool = getPool();
    const { sql: whereSql, params } = buildWhereClause(query, tableName);
    let sql = `SELECT COUNT(*) AS cnt FROM \`${tableName}\``;
    if (whereSql) sql += ` WHERE ${whereSql}`;
    const [rows] = await pool.query(sql, params);
    return Number(rows[0]?.cnt || 0);
  };

  Model.exists = async (query = {}) => {
    const doc = await Model.findOne(query).select('_id').lean();
    return doc ? { _id: doc._id } : null;
  };

  Model.distinct = async (field, query = {}) => {
    await ensureSchema();
    const queryCols = extractQueryColumns(query, null, field);
    if (queryCols.length) await ensureTableColumns(tableName, queryCols);
    const pool = getPool();
    const { sql: whereSql, params } = buildWhereClause(query, tableName);
    let sql = `SELECT DISTINCT \`${field}\` AS val FROM \`${tableName}\``;
    if (whereSql) sql += ` WHERE ${whereSql}`;
    const [rows] = await pool.query(sql, params);
    return rows.map((r) => parseJsonSafe(r.val)).filter((v) => v !== null && v !== undefined);
  };

  Model.bulkWrite = async (ops = [], opts = {}) => {
    const summary = { modifiedCount: 0, upsertedCount: 0, matchedCount: 0, deletedCount: 0 };
    if (!Array.isArray(ops) || ops.length === 0) return summary;

    const ordered = opts?.ordered !== false;
    const CONCURRENCY = ordered ? 1 : 6;

    const runSingleOp = async (op) => {
      if (op.updateOne) {
        const { filter = {}, update = {}, upsert = false } = op.updateOne;
        const existing = await Model.findOne(filter);
        if (!existing) {
          if (upsert) {
            await Model.findOneAndUpdate(filter, update, { upsert: true, _skipCacheInvalidate: true });
            summary.upsertedCount += 1;
          }
        } else {
          await Model.findOneAndUpdate({ _id: existing._id }, update, { upsert: false, _skipCacheInvalidate: true });
          summary.matchedCount += 1;
          summary.modifiedCount += 1;
        }
      } else if (op.insertOne && op.insertOne.document) {
        await Model.create(op.insertOne.document);
        summary.upsertedCount += 1;
      } else if (op.deleteOne) {
        const res = await Model.deleteOne(op.deleteOne.filter || {});
        summary.deletedCount += res.deletedCount || 0;
      }
    };

    for (let i = 0; i < ops.length; i += CONCURRENCY) {
      const slice = ops.slice(i, i + CONCURRENCY);
      if (ordered) {
        await runSingleOp(slice[0]);
      } else {
        await Promise.all(
          slice.map((op) =>
            runSingleOp(op).catch((err) => {
              console.warn(`bulkWrite notice (${tableName}):`, err.message);
            })
          )
        );
      }
    }

    invalidateTableCache(tableName);
    return summary;
  };

  Model.aggregate = async (pipeline = []) => {
    const evalExpr = (expr, doc) => {
      if (expr === null || expr === undefined) return expr;
      if (typeof expr === 'string') {
        return expr.startsWith('$') ? doc[expr.slice(1)] : expr;
      }
      if (typeof expr !== 'object' || Array.isArray(expr)) return expr;
      if (expr.$ifNull && Array.isArray(expr.$ifNull)) {
        for (const sub of expr.$ifNull) {
          const v = evalExpr(sub, doc);
          if (v !== null && v !== undefined && v !== '') return v;
        }
        return null;
      }
      if (expr.$cond && Array.isArray(expr.$cond) && expr.$cond.length === 3) {
        const cond = Boolean(evalExpr(expr.$cond[0], doc));
        return evalExpr(cond ? expr.$cond[1] : expr.$cond[2], doc);
      }
      if (expr.$eq && Array.isArray(expr.$eq) && expr.$eq.length === 2) {
        const a = evalExpr(expr.$eq[0], doc);
        const b = evalExpr(expr.$eq[1], doc);
        if (a === b) return true;
        if ((a === 1 && b === true) || (a === true && b === 1)) return true;
        if ((a === 0 && b === false) || (a === false && b === 0)) return true;
        return false;
      }
      return expr;
    };

    let rows = null;
    for (let idx = 0; idx < pipeline.length; idx++) {
      const stage = pipeline[idx];
      if (stage.$match) {
        if (idx === 0) {
          rows = await Model.find(stage.$match);
        } else {
          if (rows === null) rows = await Model.find({});
          const m = stage.$match;
          rows = rows.filter((doc) =>
            Object.entries(m).every(([k, v]) => {
              if (typeof v === 'boolean') return Boolean(doc[k]) === v;
              if (v && typeof v === 'object' && v.$gte !== undefined) return String(doc[k] || '') >= String(v.$gte);
              return doc[k] === v;
            })
          );
        }
        continue;
      }

      if (rows === null) rows = await Model.find({});

      if (stage.$group) {
        const spec = stage.$group;
        const groups = new Map();
        for (const doc of rows) {
          let groupId;
          if (spec._id === null) {
            groupId = null;
          } else if (typeof spec._id === 'object' && !spec._id.$ifNull) {
            groupId = {};
            for (const [gk, gv] of Object.entries(spec._id)) {
              groupId[gk] = evalExpr(gv, doc);
            }
          } else {
            groupId = evalExpr(spec._id, doc);
          }
          const mapKey = JSON.stringify(groupId);
          let acc = groups.get(mapKey);
          if (!acc) {
            acc = { _id: groupId };
            for (const field of Object.keys(spec)) {
              if (field !== '_id') acc[field] = 0;
            }
            groups.set(mapKey, acc);
          }
          for (const [field, opObj] of Object.entries(spec)) {
            if (field === '_id' || !opObj || typeof opObj !== 'object') continue;
            if (opObj.$sum !== undefined) {
              const inc = typeof opObj.$sum === 'number' ? opObj.$sum : Number(evalExpr(opObj.$sum, doc)) || 0;
              acc[field] = (Number(acc[field]) || 0) + inc;
            } else if (opObj.$last !== undefined) {
              acc[field] = evalExpr(opObj.$last, doc);
            } else if (opObj.$first !== undefined && acc[field] === 0) {
              acc[field] = evalExpr(opObj.$first, doc);
            }
          }
        }
        rows = Array.from(groups.values());
      } else if (stage.$sort) {
        const entries = Object.entries(stage.$sort);
        rows = [...rows].sort((a, b) => {
          for (const [k, dir] of entries) {
            const va = a[k] ?? '';
            const vb = b[k] ?? '';
            if (va < vb) return dir === -1 || dir === 'desc' ? 1 : -1;
            if (va > vb) return dir === -1 || dir === 'desc' ? -1 : 1;
          }
          return 0;
        });
      } else if (stage.$skip !== undefined) {
        rows = rows.slice(Number(stage.$skip) || 0);
      } else if (stage.$limit !== undefined) {
        rows = rows.slice(0, Number(stage.$limit) || 0);
      }
    }

    return rows || [];
  };

  return Model;
}

module.exports = { createMySQLModel, invalidateTableCache };
