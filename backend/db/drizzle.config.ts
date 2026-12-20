import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

function isPlaceholderUrl(url: string): boolean {
  return url.includes('your_username') || url.includes('your_password');
}

const rawUrl = process.env['DATABASE_URL']?.trim();
const hasRuntimeSqlEnv = Boolean(
  process.env['SQL_HOST']?.trim() && process.env['SQL_DB_NAME']?.trim(),
);

const dbCredentials =
  rawUrl && !(isPlaceholderUrl(rawUrl) && hasRuntimeSqlEnv)
    ? { url: rawUrl }
    : hasRuntimeSqlEnv
      ? {
          host: process.env['SQL_HOST']!.trim(),
          port: Number(process.env['SQL_PORT'] ?? 5432) || 5432,
          user:
            process.env['SQL_ADMIN_USER']?.trim() ||
            process.env['SQL_USER']?.trim() ||
            'postgres',
          password: process.env['SQL_ADMIN_PASSWORD'] ?? process.env['SQL_PASSWORD'] ?? '',
          database: process.env['SQL_DB_NAME']!.trim(),
          ssl: false as const,
        }
      : {
          host: 'localhost',
          port: Number(process.env['POSTGRES_PORT'] ?? 5432) || 5432,
          user: process.env['POSTGRES_USER']?.trim() || 'postgres',
          password: process.env['POSTGRES_PASSWORD'] ?? '',
          database: process.env['POSTGRES_DB']?.trim() || 'pharmafind_db',
          ssl: false as const,
        };

export default defineConfig({
  schema: './backend/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials,
  verbose: true,
});
