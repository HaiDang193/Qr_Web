import express, { Router, type RequestHandler } from 'express';
import { env } from '../config/env.js';
import type { RateLimiters } from '../middleware/rate-limit.js';
import { parseInput } from '../middleware/validate.js';
import {
  adminSchema,
  importData,
  importSchema,
  provisionAdmin,
} from '../services/setup.service.js';
import { safeEqual } from '../utils/crypto.js';

/** Without the right token these routes answer like any unknown path. */
const requireSetupToken: RequestHandler = (req, _res, next) => {
  const given = /^Bearer (.+)$/.exec(req.get('authorization') ?? '')?.[1];
  if (env.SETUP_TOKEN && given && safeEqual(given, env.SETUP_TOKEN)) next();
  else next('router');
};

/**
 * Operator endpoints used by scripts/cloudflare-setup.mjs. They exist only while the
 * SETUP_TOKEN secret is set. No cookies are read, so CSRF protection does not apply; the
 * token is checked before the (large) body is parsed.
 */
export function createSetupRouter(limiters: RateLimiters): Router {
  const router = Router();
  router.use(limiters.sensitive, requireSetupToken, express.json({ limit: '40mb' }));
  router.post('/import', (req, res) => {
    res.status(201).json({ success: true, data: importData(parseInput(importSchema, req.body)) });
  });
  router.post('/admin', async (req, res) => {
    res
      .status(201)
      .json({ success: true, data: await provisionAdmin(parseInput(adminSchema, req.body)) });
  });
  return router;
}
