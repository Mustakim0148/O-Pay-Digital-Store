import express from 'express';
import fs from 'fs';
import path from 'path';
import { initializeDatabase } from './db.ts';
import { attachUser } from './middleware.ts';
import { storageProvider } from './storage.ts';
import { authRouter } from './routes/auth.ts';
import { storeRouter } from './routes/store.ts';
import { adminRouter } from './routes/admin.ts';
import { mediaRouter } from './routes/media.ts';
import { createZipBuffer, type ZipEntryInput } from './zip.ts';

function collectFilesRecursive(dirPath: string, baseDir: string): ZipEntryInput[] {
  const entries: ZipEntryInput[] = [];
  for (const item of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, item.name);
    if (item.isDirectory()) {
      entries.push(...collectFilesRecursive(fullPath, baseDir));
    } else if (item.isFile()) {
      entries.push({
        name: path.relative(baseDir, fullPath).replace(/\\/g, '/'),
        data: fs.readFileSync(fullPath),
      });
    }
  }
  return entries;
}

export function createApiApp(): express.Express {
  initializeDatabase();

  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.use((req, res, next) => {
    if (
      req.path.startsWith('/api/') ||
      req.path.startsWith('/uploads/') ||
      req.path.startsWith('/src/assets/')
    ) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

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
  app.use('/api/media', mediaRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'opay-store-api' });
  });

  app.get(['/download-admin-website.zip', '/api/download-admin-website.zip'], (req, res) => {
    const adminDistDir = path.resolve(process.cwd(), 'admin-website');
    if (!fs.existsSync(path.join(adminDistDir, 'index.html'))) {
      res.status(404).json({ error: 'Standalone admin website bundle has not been built yet.' });
      return;
    }

    const protoHeader = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const proto = protoHeader.split(',')[0].trim();
    const rawHost = ((req.headers['x-forwarded-host'] as string) || req.get('host') || '').split(',')[0].trim();
    const isLocalHost = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawHost);
    const isDevPreviewHost = rawHost.startsWith('ais-dev-');
    const configuredPublicUrl = (process.env.PUBLIC_STORE_URL || '').trim().replace(/\/+$/, '');
    const detectedOrigin =
      configuredPublicUrl || (!isLocalHost && !isDevPreviewHost && rawHost ? `${proto}://${rawHost}` : '');

    const entries = collectFilesRecursive(adminDistDir, adminDistDir).map((entry) => {
      if (entry.name === 'config.js') {
        return {
          name: 'config.js',
          data: Buffer.from(`window.OPAY_STORE_URL = ${JSON.stringify(detectedOrigin)};\n`, 'utf8'),
        };
      }
      return entry;
    });

    const zipBuffer = createZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="opay-admin-website.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  });

  app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'Uploaded file exceeds the 5MB limit.' });
      return;
    }
    res.status(err?.status || 500).json({ error: err?.message || 'Internal server error.' });
  });

  return app;
}
