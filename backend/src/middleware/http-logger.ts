import type { RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import { logger, redactUrl } from '../utils/logger.js';

/**
 * Logs one line per finished request. Headers are deliberately left out because they carry
 * session cookies, and URLs are redacted because they can contain QR tokens.
 */
export const httpLogger: RequestHandler = (req, res, next) => {
  const id = randomUUID();
  const url = req.originalUrl;
  const startedAt = Date.now();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  res.on('finish', () => {
    if (url === '/api/health') return;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level](
      {
        req: { id, method: req.method, url: redactUrl(url) },
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt,
      },
      'request completed',
    );
  });
  next();
};
