import { env } from '../config/env.js';
import { serializeError } from './safe-error.js';

const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60, silent: 99 };
const threshold = LEVELS[env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL];

// Defence in depth: even if a sensitive object is logged by mistake, these keys are masked.
const SENSITIVE = new Set([
  'password',
  'passwordhash',
  'otp',
  'token',
  'cookie',
  'authorization',
  'set-cookie',
]);

function mask(value: unknown, depth = 0): unknown {
  if (value instanceof Error) return serializeError(value);
  if (value instanceof Date || typeof value !== 'object' || value === null) return value;
  if (depth > 4) return '[truncated]';
  if (Array.isArray(value)) return value.map((item) => mask(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE.has(key.toLowerCase()) ? '[redacted]' : mask(item, depth + 1),
    ]),
  );
}

type Method = (fields: Record<string, unknown> | string, message?: string) => void;

/** One JSON object per line, which Cloudflare Workers Logs indexes by field. */
function method(level: 'info' | 'warn' | 'error' | 'fatal'): Method {
  const write = level === 'info' ? console.log : level === 'warn' ? console.warn : console.error;
  return (fields, message) => {
    if (LEVELS[level] < threshold) return;
    const entry = typeof fields === 'string' ? { msg: fields } : { msg: message, ...fields };
    write(JSON.stringify({ level, ...(mask(entry) as object) }));
  };
}

export const logger = {
  info: method('info'),
  warn: method('warn'),
  error: method('error'),
  fatal: method('fatal'),
};

/**
 * Strips the query string and masks public QR tokens so request logs never contain
 * a working QR link (anyone holding it could view the owner's profile).
 */
export function redactUrl(url: string): string {
  const path = url.split('?')[0] ?? '';
  return path.replace(/(\/qr\/)[^/]+/g, '$1[redacted]');
}
