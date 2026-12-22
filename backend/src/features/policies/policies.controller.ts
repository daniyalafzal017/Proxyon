import type { Request, Response } from 'express';
import { AppError } from '../../shared/errors/app-error';
import { policyQuerySchema, type UpdatePolicyInput } from './policies.schema';
import { getWorkspacePolicy, updateWorkspacePolicy } from './policies.service';

export async function getPolicyHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const query = policyQuerySchema.parse(req.query);
  const result = await getWorkspacePolicy(req.auth.userId, query.workspaceId);
  res.status(200).json(result);
}

export async function updatePolicyHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const query = policyQuerySchema.parse(req.query);
  const body = req.body as UpdatePolicyInput;
  const result = await updateWorkspacePolicy(req.auth.userId, body, query.workspaceId);
  res.status(200).json(result);
}
