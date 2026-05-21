// ============================================
// MySQL数据库连接池管理模块
// ============================================
const mysql = require('mysql2/promise');
const config = require('./index');

// 创建数据库连接池
const pool = mysql.createPool({
  host: config.database.host,
  port: config.database.port,
  user: config.database.user,
  password: config.database.password,
  database: config.database.database,
  waitForConnections: config.database.waitForConnections,
  connectionLimit: config.database.connectionLimit,
  queueLimit: config.database.queueLimit,
  // 设置时区为东八区
  timezone: '+08:00',
  // 格式化日期为字符串格式，方便JSON序列化
  dateStrings: true
});

// ============================================
// 执行SQL查询（带参数化查询，防止SQL注入）
// 参数：
//   sql - SQL语句，使用?作为参数占位符
//   params - 参数数组
// 返回：查询结果数组
// ============================================
async function query(sql, params = []) {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.execute(sql, params);
    return rows;
  } finally {
    // 确保连接归还到连接池
    connection.release();
  }
}

// ============================================
// 执行SQL查询并返回第一条记录
// ============================================
async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

// ============================================
// 执行INSERT语句并返回插入的ID
// ============================================
async function insert(sql, params = []) {
  const connection = await pool.getConnection();
  try {
    const [result] = await connection.execute(sql, params);
    return result.insertId;
  } finally {
    connection.release();
  }
}

// ============================================
// 执行UPDATE/DELETE语句并返回影响行数
// ============================================
async function execute(sql, params = []) {
  const connection = await pool.getConnection();
  try {
    const [result] = await connection.execute(sql, params);
    return result.affectedRows;
  } finally {
    connection.release();
  }
}

// ============================================
// 开启事务
// ============================================
async function beginTransaction() {
  const connection = await pool.getConnection();
  await connection.beginTransaction();
  return connection;
}

// ============================================
// 提交事务
// ============================================
async function commit(connection) {
  await connection.commit();
  connection.release();
}

// ============================================
// 回滚事务
// ============================================
async function rollback(connection) {
  await connection.rollback();
  connection.release();
}

// ============================================
// 在事务中执行SQL
// ============================================
async function queryInTransaction(connection, sql, params = []) {
  const [rows] = await connection.execute(sql, params);
  return rows;
}

module.exports = {
  pool,
  query,
  queryOne,
  insert,
  execute,
  beginTransaction,
  commit,
  rollback,
  queryInTransaction
};
