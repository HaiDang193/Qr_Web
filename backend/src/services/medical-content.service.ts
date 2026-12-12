import { sql } from 'drizzle-orm';
import { db, type DbExecutor } from '../db/client.js';

export async function getMedicalStore(key: string): Promise<unknown> {
  const result = await db.execute<{ data: unknown }>(sql`
    SELECT data FROM app_storage.medical_content WHERE key = ${key} LIMIT 1
  `);
  return result.rows[0]?.data ?? null;
}

async function saveMedicalStore(key: string, data: unknown, tx: DbExecutor): Promise<void> {
  await tx.execute(sql`
    INSERT INTO app_storage.medical_content (key, data, updated_at)
    VALUES (${key}, ${JSON.stringify(data)}::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
  `);
}

export async function getMedicalCatalog() {
  const [conditions, disclaimer] = await Promise.all([
    getMedicalStore('conditions'),
    getMedicalStore('disclaimer'),
  ]);
  return { conditions, disclaimer };
}

export async function updateMedicalCatalog(payload: {
  conditions?: unknown;
  disclaimer?: unknown;
}) {
  await db.transaction(async (tx) => {
    if (payload.conditions !== undefined)
      await saveMedicalStore('conditions', payload.conditions, tx);
    if (payload.disclaimer !== undefined)
      await saveMedicalStore('disclaimer', payload.disclaimer, tx);
  });
}
