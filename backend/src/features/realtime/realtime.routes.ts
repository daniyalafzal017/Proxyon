import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error';
import { requireAuth } from '../auth/auth.middleware';
import { sealWorkspaceTracesQuery } from './realtime.service';

const sealBodySchema = z
  .object({
    workspaceId: z.string().uuid('workspaceId must be a valid UUID').optional(),
  })
  .optional()
  .default({});

export const realtimeRouter = Router();

realtimeRouter.use(requireAuth);

realtimeRouter.post('/traces/live', async (req, res) => {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const body = sealBodySchema.parse(req.body ?? {});
  const result = await sealWorkspaceTracesQuery(req.auth.userId, body.workspaceId);
  res.status(200).json(result);
});
