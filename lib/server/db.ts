import "server-only";

import { createPool, type Pool, type PoolOptions } from "mysql2/promise";

const globalForDb = globalThis as typeof globalThis & {
  __cukDbPool?: Pool;
};

const DEFAULT_DB_PORT = 3306;

// Keep the pool small so a single Next.js process stays well below Hostinger's
// per-user MySQL connection limit, even when the app is restarted or wakes up.
const POOL_OPTIONS: PoolOptions = {
  waitForConnections: true,
  connectionLimit: 5,
  maxIdle: 2,
  idleTimeout: 60_000,
  queueLimit: 50,
  connectTimeout: 10_000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
  charset: "utf8mb4_unicode_ci",
  timezone: "Z",
  multipleStatements: false,
};

function readRequiredEnv(name: string): string {
  const value = process.env[name];

  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing required database environment variable: ${name}`);
  }

  return value;
}

function readDbPort(): number {
  const rawPort = process.env.DB_PORT;

  if (rawPort === undefined || rawPort.trim() === "") {
    return DEFAULT_DB_PORT;
  }

  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("DB_PORT must be an integer between 1 and 65535");
  }

  return port;
}

/** Hosted databases are reached over the internet, so DB_SSL=true encrypts. */
function readDbSsl(): PoolOptions["ssl"] {
  const value = process.env.DB_SSL?.trim().toLowerCase() ?? "";

  if (value === "" || value === "false") {
    return undefined;
  }

  if (value !== "true") {
    throw new Error("DB_SSL must be either true or false");
  }

  return { minVersion: "TLSv1.2", rejectUnauthorized: true };
}

function createDbPool(): Pool {
  return createPool({
    ...POOL_OPTIONS,
    host: readRequiredEnv("DB_HOST").trim(),
    port: readDbPort(),
    ssl: readDbSsl(),
    database: readRequiredEnv("DB_NAME").trim(),
    user: readRequiredEnv("DB_USER").trim(),
    // Keep the password untouched; trimming it could change a valid secret.
    password: readRequiredEnv("DB_PASSWORD"),
  });
}

/**
 * Returns the process-wide pool. Caching it on globalThis prevents Next.js
 * development hot reloads from creating a new pool for every module instance.
 */
export function getDbPool(): Pool {
  if (!globalForDb.__cukDbPool) {
    globalForDb.__cukDbPool = createDbPool();
  }

  return globalForDb.__cukDbPool;
}

/**
 * Closes the shared pool and clears the cache. Intended for graceful shutdown
 * and for integration checks, not for use inside request handlers.
 */
export async function closeDbPool(): Promise<void> {
  const pool = globalForDb.__cukDbPool;

  if (!pool) {
    return;
  }

  delete globalForDb.__cukDbPool;
  await pool.end();
}
