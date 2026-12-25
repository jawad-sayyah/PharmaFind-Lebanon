import 'dotenv/config';
import http from 'node:http';
import app, { configureFrontend } from './app.ts';
import { checkDatabaseConnection, closePool } from './db/index.ts';
import { ensureInitialSeedData } from './db/seed.ts';
import { startExpirationScheduler } from './models/reservations/reservationService.ts';

async function bootstrap() {
  const httpServer = http.createServer(app);
  const portParsed = Number(process.env['PORT']);
  const port = Number.isInteger(portParsed) && portParsed > 0 ? portParsed : 3000;

  await configureFrontend(httpServer);

  // Verify database connectivity & run idempotent seed
  const dbReady = await checkDatabaseConnection();
  if (dbReady) {
    ensureInitialSeedData().catch((err) => {
      console.error('Seed check error:', err);
    });
  } else {
    console.warn(
      'Database is currently unreachable. Ensure PostgreSQL is running and configured via DATABASE_URL or POSTGRES_* env vars.',
    );
  }

  const expirationTimer = startExpirationScheduler(60000);

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`PharmaFind Lebanon server listening on http://0.0.0.0:${port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    clearInterval(expirationTimer);
    httpServer.close(() => {
      closePool()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Fatal server startup failure:', err);
  process.exit(1);
});
