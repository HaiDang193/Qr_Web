import { eq } from 'drizzle-orm';
import { db, inTransaction, type DbExecutor } from '../db/client.js';
import { medicalContent } from '../db/schema.js';

export function getMedicalStore(key: string): unknown {
  return db.select().from(medicalContent).where(eq(medicalContent.key, key)).get()?.data ?? null;
}

function saveMedicalStore(key: string, data: unknown, tx: DbExecutor): void {
  const updatedAt = new Date();
  tx.insert(medicalContent)
    .values({ key, data, updatedAt })
    .onConflictDoUpdate({ target: medicalContent.key, set: { data, updatedAt } })
    .run();
}

export function getMedicalCatalog() {
  return { conditions: getMedicalStore('conditions'), disclaimer: getMedicalStore('disclaimer') };
}

export function updateMedicalCatalog(payload: { conditions?: unknown; disclaimer?: unknown }) {
  inTransaction((tx) => {
    if (payload.conditions !== undefined) saveMedicalStore('conditions', payload.conditions, tx);
    if (payload.disclaimer !== undefined) saveMedicalStore('disclaimer', payload.disclaimer, tx);
  });
}
