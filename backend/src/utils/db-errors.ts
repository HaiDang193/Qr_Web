/**
 * If `err` (raw or Drizzle-wrapped) is a unique-constraint violation, returns the column as
 * "table.column"; otherwise undefined. SQLite reports the columns, not the index name.
 */
export function uniqueViolationColumn(err: unknown): string | undefined {
  let current: unknown = err;
  while (current instanceof Error) {
    const match = /UNIQUE constraint failed: (\w+\.\w+)/.exec(current.message);
    if (match) return match[1];
    current = current.cause;
  }
  return undefined;
}
