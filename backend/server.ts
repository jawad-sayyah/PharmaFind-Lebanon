import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import { ensureInitialSeedData } from './db/seed.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { startExpirationScheduler } from './models/reservations/reservationService.ts';
import apiRouter from './routes/index.ts';

async function bootstrap() {
  const app = express();
  const httpServer = http.createServer(app);
  const port = 3000;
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
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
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

  // Run idempotent seed & start reservation expiration scheduler
  ensureInitialSeedData().catch((err) => {
    console.error('Seed check error:', err);
  });
  startExpirationScheduler(60000);

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`PharmaFind Lebanon server listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup failure:', err);
  process.exit(1);
});
