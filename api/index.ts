import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from '../server/app.ts';

let cachedApp: ReturnType<typeof createApiApp> | null = null;

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!cachedApp) {
      cachedApp = createApiApp();
    }
    return cachedApp(req as any, res as any);
  } catch (err: any) {
    console.error('API handler error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err?.message || 'Internal server error during API initialization.',
      })
    );
  }
}
