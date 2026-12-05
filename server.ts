import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { initializeDatabase } from './server/db.ts';
import { attachUser } from './server/middleware.ts';
import { storageProvider } from './server/storage.ts';
import { authRouter } from './server/routes/auth.ts';
import { storeRouter } from './server/routes/store.ts';
import { adminRouter } from './server/routes/admin.ts';

async function startServer(): Promise<void> {
  initializeDatabase();

  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Serve locally uploaded product and banner assets safely
  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      next();
    },
    express.static(storageProvider.getUploadDir())
  );

  app.use('/api', attachUser);
  app.use('/api/auth', authRouter);
  app.use('/api/store', storeRouter);
  app.use('/api/admin', adminRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Error handler for API routes (e.g. Multer file size limit)
  app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'Uploaded file exceeds the 5MB limit.' });
      return;
    }
    res.status(err?.status || 500).json({ error: err?.message || 'Internal server error.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`O-Pay Digital Store server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start O-Pay server:', err);
  process.exit(1);
});
