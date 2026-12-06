const mysql = require('mysql2/promise');

let pool = null;

const getPool = () => {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.MYSQL_HOST || 'localhost',
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER || 'pharma_user',
      password: process.env.MYSQL_PASSWORD || '@Neeya262026',
      database: process.env.MYSQL_DATABASE || 'niyansh_pharma',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4',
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
    console.log(`MySQL Connected: ${process.env.MYSQL_HOST || 'localhost'}/${process.env.MYSQL_DATABASE || 'niyansh_pharma'}`);
    return p;
  } catch (error) {
    console.error(`MySQL connection error: ${error.message}`);
    throw error;
  }
};

module.exports = connectDB;
module.exports.getPool = getPool;
