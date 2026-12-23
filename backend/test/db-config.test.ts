import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPoolConfig, isTransientConnectionError } from '../db/index.ts';

test('buildPoolConfig prefers real DATABASE_URL with standard pool defaults', () => {
  const cfg = buildPoolConfig({
    DATABASE_URL: 'postgresql://pharmafind_user:secret@localhost:5434/pharmafind_db',
    SQL_HOST: 'ignored-host',
    SQL_DB_NAME: 'ignored_db',
  });

  assert.equal(
    cfg.connectionString,
    'postgresql://pharmafind_user:secret@localhost:5434/pharmafind_db',
  );
  assert.equal(cfg.max, 10);
  assert.equal(cfg.idleTimeoutMillis, 10000);
  assert.equal(cfg.connectionTimeoutMillis, 15000);
  assert.equal(cfg.keepAlive, true);
  assert.equal(cfg.keepAliveInitialDelayMillis, 10000);
  assert.equal(cfg.ssl, false);
  assert.equal('host' in cfg, false);
});

test('buildPoolConfig uses POSTGRES_* variables matching docker-compose.yaml', () => {
  const cfg = buildPoolConfig({
    POSTGRES_USER: 'pharmafind_user',
    POSTGRES_PASSWORD: 'strong_password',
    POSTGRES_DB: 'pharmafind_db',
    POSTGRES_PORT: '5434',
  });

  assert.equal(cfg.connectionString, undefined);
  assert.equal(cfg.host, 'localhost');
  assert.equal(cfg.port, 5434);
  assert.equal(cfg.user, 'pharmafind_user');
  assert.equal(cfg.password, 'strong_password');
  assert.equal(cfg.database, 'pharmafind_db');
  assert.equal(cfg.ssl, false);
});

test('buildPoolConfig falls back to runtime SQL_* when DATABASE_URL is an unedited placeholder', () => {
  const cfg = buildPoolConfig({
    DATABASE_URL: 'postgresql://pharmafind_user:your_password@localhost:5434/pharmafind_db',
    POSTGRES_PORT: '5434',
    SQL_HOST: 'runtime-db-host',
    SQL_USER: 'runtime_user',
    SQL_PASSWORD: 'runtime_password',
    SQL_DB_NAME: 'runtime_db',
  });

  assert.equal(cfg.connectionString, undefined);
  assert.equal(cfg.host, 'runtime-db-host');
  assert.equal(cfg.port, 5432);
  assert.equal(cfg.user, 'runtime_user');
  assert.equal(cfg.password, 'runtime_password');
  assert.equal(cfg.database, 'runtime_db');
});

test('buildPoolConfig applies safe local defaults when env is empty', () => {
  const defaults = buildPoolConfig({});
  assert.equal(defaults.host, 'localhost');
  assert.equal(defaults.port, 5432);
  assert.equal(defaults.user, 'postgres');
  assert.equal(defaults.database, 'pharmafind_db');
  assert.equal(defaults.max, 10);
  assert.equal(defaults.ssl, false);
});

test('isTransientConnectionError identifies idle disconnect errors accurately', () => {
  assert.equal(
    isTransientConnectionError(new Error('Connection terminated unexpectedly')),
    true,
  );
  assert.equal(isTransientConnectionError({ code: '57P01', message: 'terminating' }), true);
  assert.equal(isTransientConnectionError({ code: 'ECONNRESET', message: 'reset' }), true);
  assert.equal(isTransientConnectionError({ code: '23505', message: 'duplicate key' }), false);
  assert.equal(isTransientConnectionError(null), false);
});

