import type { Request, Response } from 'express';
import { AppError } from '../../shared/errors/app-error';
import type { LoginInput, SignupInput, UpdateWorkspaceInput } from './auth.schema';
import * as authService from './auth.service';

export async function signupHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as SignupInput;
  const result = await authService.signup(input);
  res.status(201).json(result);
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as LoginInput;
  const result = await authService.login(input);
  res.status(200).json(result);
}

export async function meHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized('Authentication required');
  }

  const result = await authService.getMe(req.auth.userId);
  res.status(200).json(result);
}

export async function regenerateKeyHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized('Authentication required');
  }

  const workspaceId =
    typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : undefined;
  const result = await authService.regenerateWorkspaceApiKey(
    req.auth.userId,
    workspaceId,
  );
  res.status(200).json(result);
}

export async function updateWorkspaceHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized('Authentication required');
  }

  const input = req.body as UpdateWorkspaceInput;
  const result = await authService.updateWorkspaceSettings(req.auth.userId, input);
  res.status(200).json(result);
}
