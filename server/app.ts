import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { attachSession, csrfProtection, requireAdmin } from './auth/session.js';
import { config, paymentMode } from './config.js';
import type { Db } from './db/index.js';
import { errorHandler, handler } from './lib/http.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { publicRouter } from './routes/public.js';
import { mediaRouter, uploadsRouter } from './routes/uploads.js';
import { webhookRouter } from './routes/webhook.js';
import { weddingsRouter } from './routes/weddings.js';

export function createApp(db: Db): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://checkout.razorpay.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'],
          frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
    }),
  );

  app.use((req, _res, next) => {
    req.db = db;
    next();
  });

  // Signed webhooks need the untouched body, so they mount before the JSON parser.
  app.use('/api/webhooks', webhookRouter);

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  app.use(cookieParser());
  app.use(attachSession(db));
  app.use('/api', csrfProtection());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, paymentMode: paymentMode(), uptime: Math.round(process.uptime()) });
  });

  app.get('/api/csrf', (req, res) => {
    res.json({ token: req.cookies?.[config.session.csrfCookie] ?? null });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/uploads', uploadsRouter);
  app.use('/api/admin', requireAdmin, adminRouter);
  app.use('/api', weddingsRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'That endpoint does not exist.' } });
  });

  const distDir = path.join(process.cwd(), 'dist');
  const indexHtml = path.join(distDir, 'index.html');
  const hasBuild = fs.existsSync(indexHtml);

  if (hasBuild) {
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
        },
      }),
    );

    app.use(
      handler(async (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      }),
    );
  } else {
    app.get('/', (_req, res) => {
      res.status(200).send('AAVIRA API is running. Build the client with `npm run build`.');
    });
  }

  app.use(errorHandler);
  return app;
}
