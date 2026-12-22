import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error';
import { requireAuth } from '../auth/auth.middleware';
import { exportTraceToStorage, listWorkspaceArtifacts } from './storage.service';

const traceIdSchema = z.object({
  traceId: z.string().uuid('traceId must be a valid UUID'),
});

export const storageRouter = Router();

storageRouter.use(requireAuth);

storageRouter.post('/export-trace/:traceId', async (req, res) => {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const { traceId } = traceIdSchema.parse(req.params);
  const artifact = await exportTraceToStorage(req.auth.userId, traceId);
  res.status(201).json(artifact);
});

storageRouter.get('/objects', async (req, res) => {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const result = await listWorkspaceArtifacts(req.auth.userId);
  res.status(200).json(result);
});
