import 'dotenv/config';
import {
  Pool,
  type PoolClient,
  type PoolConfig,
  type QueryResult,
  type QueryResultRow,
} from 'pg';

declare global {
  var _postgresPool: Pool | undefined;
}

export type DbExecutor = Pool | PoolClient;

// Shared pool settings tuned for both local Docker PostgreSQL and cloud instances.
const DEFAULT_POOL_OPTIONS = {
  max: 10,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 15_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  ssl: false,
} as const;

const TRANSIENT_ERROR_CODES = new Set([
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
]);

const TRANSIENT_ERROR_MESSAGES = [
  'Connection terminated unexpectedly',
  'Connection terminated due to connection timeout',
  'Client has encountered a connection error',
  'server closed the connection unexpectedly',
];

function parsePort(rawValue: string | undefined, fallback = 5432): number {
  const parsed = Number(rawValue?.trim());
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65_535 ? parsed : fallback;
}

function isPlaceholderDatabaseUrl(url: string): boolean {
  return url.includes('your_username') || url.includes('your_password');
}

/**
 * Identifies recoverable network/idle disconnect errors emitted by PostgreSQL or proxies.
 */
export function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }

  const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  if (TRANSIENT_ERROR_CODES.has(code)) {
    return true;
  }

  const message = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
  return TRANSIENT_ERROR_MESSAGES.some((pattern) => message.includes(pattern));
}

/**
 * Builds a pg PoolConfig using this priority order:
 * 1. DATABASE_URL (unless it still holds template placeholders and SQL_* vars are set)
 * 2. Runtime SQL_* environment variables (managed hosting fallback)
 * 3. Local POSTGRES_* variables matching backend/docker-compose.yaml
 */
export function buildPoolConfig(env: NodeJS.ProcessEnv = process.env): PoolConfig {
  const databaseUrl = env['DATABASE_URL']?.trim();
  const hasRuntimeSqlEnv = Boolean(env['SQL_HOST']?.trim() && env['SQL_DB_NAME']?.trim());

  if (databaseUrl && !(isPlaceholderDatabaseUrl(databaseUrl) && hasRuntimeSqlEnv)) {
    return {
      connectionString: databaseUrl,
      ...DEFAULT_POOL_OPTIONS,
    };
  }

  if (hasRuntimeSqlEnv) {
    return {
      host: env['SQL_HOST']!.trim(),
      port: parsePort(env['SQL_PORT'], 5432),
      user: env['SQL_USER']?.trim(),
      password: env['SQL_PASSWORD'],
      database: env['SQL_DB_NAME']!.trim(),
      ...DEFAULT_POOL_OPTIONS,
    };
  }

  return {
    host: 'localhost',
    port: parsePort(env['POSTGRES_PORT'], 5432),
    user: env['POSTGRES_USER']?.trim() || 'postgres',
    password: env['POSTGRES_PASSWORD'],
    database: env['POSTGRES_DB']?.trim() || 'pharmafind_db',
    ...DEFAULT_POOL_OPTIONS,
  };
}

/**
 * Returns the shared PostgreSQL pool singleton, creating it on first use.
 */
export function createPool(): Pool {
  if (global._postgresPool) {
    return global._postgresPool;
  }

  const nextPool = new Pool(buildPoolConfig());

  nextPool.on('error', (err) => {
    if (isTransientConnectionError(err)) {
      console.warn(
        `Idle PostgreSQL client disconnected (${err.message}). Pool will reconnect automatically.`,
      );
      return;
    }
    console.error('Unexpected error on idle PostgreSQL pool client:', err.message);
  });

  global._postgresPool = nextPool;
  return nextPool;
}

export const pool = createPool();

/**
 * Executes a parameterized SQL query against the shared pool or an active transaction client.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
  executor: DbExecutor = pool,
): Promise<QueryResult<T>> {
  return executor.query<T>(text, params);
}

/**
 * Runs a callback inside a PostgreSQL transaction.
 * Automatically commits on success, rolls back on error, and discards broken clients.
 */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let destroyClient = false;

  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    if (isTransientConnectionError(err)) {
      destroyClient = true;
    } else {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        if (isTransientConnectionError(rollbackErr)) {
          destroyClient = true;
        }
      }
    }
    throw err;
  } finally {
    client.release(destroyClient);
  }
}

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function closePool(): Promise<void> {
  const activePool = global._postgresPool;
  if (!activePool) {
    return;
  }

  global._postgresPool = undefined;
  await activePool.end();
}
