import type { Request, Response } from 'express';
import { AppError } from '../../shared/errors/app-error';
import { runSimulatorSchema } from './simulator.schema';
import { runSimulation } from './simulator.service';

export async function runSimulatorHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const body = runSimulatorSchema.parse(req.body ?? {});
  const queryWorkspaceId =
    typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;

  const result = await runSimulation(
    req.auth.userId,
    body.workspaceId ?? queryWorkspaceId,
  );

  res.status(201).json(result);
}
