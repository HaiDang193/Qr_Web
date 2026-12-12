import type { Request, Response } from 'express';
import { z } from 'zod';
import { parseInput } from '../middleware/validate.js';
import {
  getMedicalCatalog,
  getMedicalStore,
  updateMedicalCatalog,
} from '../services/medical-content.service.js';

const catalogUpdate = z.strictObject({
  conditions: z.array(z.record(z.string(), z.unknown())).optional(),
  disclaimer: z.record(z.string(), z.unknown()).optional(),
});

export async function getPublicMedicalContent(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await getMedicalCatalog() });
}

export async function getAdminMedicalContent(_req: Request, res: Response): Promise<void> {
  // Historical assignments may contain names and phone numbers. Keep them available
  // only to admins for review, separate from profile updates and the anonymous catalog.
  const [catalog, userConditions] = await Promise.all([
    getMedicalCatalog(),
    getMedicalStore('user_conditions'),
  ]);
  res.json({ success: true, data: { ...catalog, userConditions } });
}

export async function updateAdminMedicalContent(req: Request, res: Response): Promise<void> {
  await updateMedicalCatalog(parseInput(catalogUpdate, req.body));
  res.json({ success: true, data: await getMedicalCatalog() });
}
