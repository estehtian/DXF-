import mysql from 'mysql2/promise';

/**
 * Create a bounded MySQL pool from private environment variables.
 * Hostinger's Database Connect Wizard exposes DATABASE_URL; manual Web/Cloud
 * connections should use 127.0.0.1 (not localhost, which may resolve to ::1).
 * Returns null when database configuration is intentionally absent.
 */
export function createBillingPool(env = process.env) {
  const connectionUrl = String(env.DATABASE_URL || '').trim();
  const host = String(env.DB_HOST || '').trim();
  const database = String(env.DB_NAME || '').trim();
  const user = String(env.DB_USER || '').trim();
  const password = String(env.DB_PASSWORD || '');
  const hasManualConfig = Boolean(host || database || user || password);

  if (!connectionUrl && !hasManualConfig) return null;
  if (connectionUrl && hasManualConfig) {
    throw new Error('Configure either DATABASE_URL or DB_HOST/DB_NAME/DB_USER/DB_PASSWORD, not both.');
  }

  const sslEnabled = String(env.DB_SSL || 'false').toLowerCase() === 'true';
  if (connectionUrl) {
    let parsed;
    try { parsed = new URL(connectionUrl); } catch {
      throw new Error('DATABASE_URL is not a valid URL.');
    }
    if (parsed.protocol !== 'mysql:') {
      throw new Error('DATABASE_URL must use the mysql:// protocol.');
    }
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\\//, ''));
    if (!parsed.hostname || !parsed.username || !dbName) {
      throw new Error('DATABASE_URL must include a host, username, and database name.');
    }
    return mysql.createPool({
      host: parsed.hostname,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: dbName,
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 20,
      enableKeepAlive: true,
      decimalNumbers: false,
      multipleStatements: false,
      charset: 'utf8mb4',
      ...(sslEnabled ? { ssl: { rejectUnauthorized: true } } : {})
    });
  }

  if (!host || !database || !user || !password) {
    throw new Error('Incomplete MySQL billing configuration: DB_HOST, DB_NAME, DB_USER, and DB_PASSWORD are required.');
  }

  return mysql.createPool({
    host,
    port: Number(env.DB_PORT || 3306),
    database,
    user,
    password,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 20,
    enableKeepAlive: true,
    decimalNumbers: false,
    multipleStatements: false,
    charset: 'utf8mb4',
    ...(sslEnabled ? { ssl: { rejectUnauthorized: true } } : {})
  });
}

/** Run a callback atomically and always release its connection. */
export async function withBillingTransaction(pool, callback) {
  if (!pool || typeof callback !== 'function') {
    throw new TypeError('A configured MySQL pool and transaction callback are required.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try { await connection.rollback(); } catch {}
    throw error;
  } finally {
    connection.release();
  }
}

export async function checkBillingDatabase(pool) {
  if (!pool) return { configured: false, reachable: false };
  const [rows] = await pool.query('SELECT 1 AS ok');
  return { configured: true, reachable: Number(rows?.[0]?.ok) === 1 };
}
