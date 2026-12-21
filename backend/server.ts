import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { checkDatabaseConnection, closePool } from './db/index.ts';
import { ensureInitialSeedData } from './db/seed.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { startExpirationScheduler } from './models/reservations/reservationService.ts';
import apiRouter from './routes/index.ts';

async function bootstrap() {
  const app = express();
  const httpServer = http.createServer(app);
  const portParsed = Number(process.env['PORT']);
  const port = Number.isInteger(portParsed) && portParsed > 0 ? portParsed : 3000;
  const isProd = process.env['NODE_ENV'] === 'production';

  app.set('trust proxy', 1);

  // Security headers (frameguard & CSP disabled to keep AI Studio iframe & Vite dev compatible)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  // Same-origin / configured CORS
  const allowedOrigin = process.env['APP_URL']?.trim();
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (allowedOrigin && origin === allowedOrigin) return cb(null, true);
        if (origin.startsWith('http://localhost:') || origin.startsWith('https://')) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Rate limiters
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait a moment.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Rate limit exceeded. Please slow down.' },
  });

  app.use('/api/auth', authLimiter);
  app.use('/api', apiLimiter);

  // Mount aggregated REST API routes
  app.use('/api', apiRouter);

  // API 404 fallback & centralized error middleware
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(indexHtml);
      });
    } else {
      app.get('/', (_req, res) => {
        res.json({ ok: true, service: 'PharmaFind Lebanon API', docs: '/api/docs' });
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env['DISABLE_HMR'] === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Verify database connectivity & run idempotent seed
  const dbReady = await checkDatabaseConnection();
  if (dbReady) {
    ensureInitialSeedData().catch((err) => {
      console.error('Seed check error:', err);
    });
  } else {
    console.warn(
      'Database is currently unreachable. Ensure PostgreSQL is running and configured via DATABASE_URL or SQL_* env vars.',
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
