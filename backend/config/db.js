const mysql = require('mysql2/promise');

let pool = null;

const getPool = () => {
  if (!pool) {
    const host = process.env.MYSQL_HOST || process.env.DB_HOST || 'localhost';
    const port = Number(process.env.MYSQL_PORT || process.env.DB_PORT || 3306);
    const user = process.env.MYSQL_USER || process.env.DB_USER || 'pharma_user';
    const password = process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || '@Neeya262026';
    const database = process.env.MYSQL_DATABASE || process.env.DB_NAME || 'niyansh_pharma';

    pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4',
      allowPublicKeyRetrieval: true,
      ...(process.env.DB_SSL === 'true' || process.env.MYSQL_SSL === 'true'
        ? { ssl: { rejectUnauthorized: false } }
        : {}),
    });
  }
  return pool;
};

const connectDB = async () => {
  try {
    const p = getPool();
    const conn = await p.getConnection();
    await conn.ping();
    conn.release();
    const host = process.env.MYSQL_HOST || process.env.DB_HOST || 'localhost';
    const database = process.env.MYSQL_DATABASE || process.env.DB_NAME || 'niyansh_pharma';
    console.log(`MySQL Connected: ${host}/${database}`);
    return p;
  } catch (error) {
    console.error(`MySQL connection error: ${error.message}`);
    throw error;
  }
};

module.exports = connectDB;
module.exports.getPool = getPool;
