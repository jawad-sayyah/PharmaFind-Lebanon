import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, pool } from './index.ts';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(currentDir, 'schema.sql');

export async function initializeDatabaseSchema(): Promise<void> {
  const sqlText = await fs.readFile(schemaPath, 'utf8');
  await pool.query(sqlText);
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('init.ts');

if (isDirectRun) {
  initializeDatabaseSchema()
    .then(() => {
      console.log('PharmaFind Lebanon PostgreSQL schema initialized.');
    })
    .catch((err) => {
      console.error('Database schema initialization failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePool();
    });
}
