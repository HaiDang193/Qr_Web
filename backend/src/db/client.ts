import { sql } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type * as schema from './schema.js';

/**
 * The application database: SQLite inside a Durable Object on Cloudflare, or an in-memory
 * SQLite in the test suite. Both drivers are synchronous, so a `db.transaction((tx) => ...)`
 * callback runs from start to end without any other request in between. That is what makes
 * check-then-write code in transactions safe without row locks; callbacks must never be async.
 */
export type Database = BaseSQLiteDatabase<'sync', unknown, typeof schema>;
/** A database handle or an open transaction; repositories accept either. */
export type DbExecutor = Database;

/** Assigned once by the runtime (see worker/api.ts) before any request is handled. */
export let db: Database;

export function setDatabase(database: Database): void {
  db = database;
}

/**
 * Runs `fn` atomically: throwing rolls everything back. `fn` must be synchronous; an async
 * callback would commit before its later writes, so it is refused (by the types and at runtime).
 */
export function inTransaction<T>(
  fn: (tx: DbExecutor) => T extends PromiseLike<unknown> ? never : T,
) {
  return db.transaction((tx) => {
    const result = fn(tx);
    if (result instanceof Promise) throw new Error('Transaction callbacks must be synchronous');
    return result;
  });
}

export function checkDatabaseConnection(): boolean {
  try {
    db.get(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}
