import type { Request, Response } from 'express';
import { AppError } from '../../shared/errors/app-error';
import {
  listTracesQuerySchema,
  overviewMetricsQuerySchema,
  traceIdParamSchema,
} from './traces.schema';
import { getOverviewMetrics, getTraceById, listTraces } from './traces.service';

export async function listTracesHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const query = listTracesQuerySchema.parse(req.query);
  const result = await listTraces(req.auth.userId, query);
  res.status(200).json(result);
}

export async function getTraceByIdHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const params = traceIdParamSchema.parse(req.params);
  const result = await getTraceById(req.auth.userId, params.id);
  res.status(200).json(result);
}

export async function getOverviewMetricsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const query = overviewMetricsQuerySchema.parse(req.query);
  const result = await getOverviewMetrics(req.auth.userId, query);
  res.status(200).json(result);
}
