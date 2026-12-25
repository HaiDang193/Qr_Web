// Database error fields that are safe to log: codes and object names, never row values.
const SAFE_PG_FIELDS = ['code', 'constraint', 'table', 'column', 'schema', 'routine'] as const;

function pickPgFields(cause: unknown): Record<string, unknown> | undefined {
  if (!cause || typeof cause !== 'object') return undefined;
  const source = cause as Record<string, unknown>;
  const picked: Record<string, unknown> = {};
  for (const key of SAFE_PG_FIELDS) if (source[key] !== undefined) picked[key] = source[key];
  // The message names the constraint/type but not the values (unlike `detail`).
  if (typeof source.message === 'string') picked.message = source.message;
  return picked;
}

function isQueryError(err: unknown): err is Error & { query: string; params: unknown[] } {
  return err instanceof Error && 'query' in err && 'params' in err;
}

/**
 * Stack frames only. The stack starts with the message, which can span several lines
 * (Drizzle appends "params: ..." on its own line), so keep just the "at ..." frames.
 */
function framesOnly(stack: string | undefined): string | undefined {
  return stack
    ?.split('\n')
    .filter((line) => /^\s+at /.test(line))
    .join('\n');
}

/**
 * Error serializer for all logs. Database errors otherwise carry the query parameters —
 * emails, phone numbers, names, password hashes — and some databases add a `detail` that
 * repeats the offending values. Only the SQL text (which uses
 * placeholders), error codes and object names are kept.
 */
export function serializeError(err: unknown): Record<string, unknown> {
  if (isQueryError(err)) {
    return {
      type: err.name,
      message: 'Database query failed',
      query: err.query,
      cause: pickPgFields(err.cause),
      stack: framesOnly(err.stack),
    };
  }
  if (!(err instanceof Error)) return { type: typeof err, message: 'Non-error value thrown' };
  const code = 'code' in err ? err.code : undefined;
  return {
    type: err.name,
    message: err.message,
    ...(code !== undefined ? { code } : {}),
    ...(err.cause instanceof Error ? { cause: serializeError(err.cause) } : {}),
    stack: framesOnly(err.stack),
  };
}
