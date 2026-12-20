import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const POOL_DEFAULTS = {
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
  ssl: false,
} as const;

function isPlaceholderUrl(url: string): boolean {
  return url.includes('your_username') || url.includes('your_password');
}

export function buildPoolConfig(env: NodeJS.ProcessEnv = process.env): PoolConfig {
  const rawUrl = env['DATABASE_URL']?.trim();
  const hasRuntimeSqlEnv = Boolean(env['SQL_HOST']?.trim() && env['SQL_DB_NAME']?.trim());

  if (rawUrl && !(isPlaceholderUrl(rawUrl) && hasRuntimeSqlEnv)) {
    return {
      connectionString: rawUrl,
      ...POOL_DEFAULTS,
    };
  }

  if (hasRuntimeSqlEnv) {
    const portParsed = Number(env['SQL_PORT'] ?? 5432);
    return {
      host: env['SQL_HOST']!.trim(),
      port: Number.isInteger(portParsed) && portParsed > 0 ? portParsed : 5432,
      user: env['SQL_USER']?.trim(),
      password: env['SQL_PASSWORD'],
      database: env['SQL_DB_NAME']!.trim(),
      ...POOL_DEFAULTS,
    };
  }

  const portParsed = Number(env['POSTGRES_PORT'] ?? 5432);
  return {
    host: 'localhost',
    port: Number.isInteger(portParsed) && portParsed > 0 ? portParsed : 5432,
    user: env['POSTGRES_USER']?.trim() || 'postgres',
    password: env['POSTGRES_PASSWORD'],
    database: env['POSTGRES_DB']?.trim() || 'pharmafind_db',
    ...POOL_DEFAULTS,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    const activePool = global._postgresPool;
    global._postgresPool = undefined;
    await activePool.end();
  }
}
