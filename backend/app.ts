import 'dotenv/config';
import fs from 'node:fs';
import type { Server } from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import apiRouter from './routes/index.ts';

const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    frameguard: false,
    crossOriginEmbedderPolicy: false,
  }),
);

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
app.use('/api', apiRouter);
app.use('/api', notFoundHandler);
app.use(errorHandler);

export async function configureFrontend(httpServer: Server) {
  if (process.env['NODE_ENV'] === 'production') {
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
    return;
  }

  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    root: path.resolve(process.cwd(), 'frontend'),
    server: {
      middlewareMode: true,
      hmr: process.env['DISABLE_HMR'] === 'true' ? false : { server: httpServer },
      ws: { server: httpServer },
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

export default app;
