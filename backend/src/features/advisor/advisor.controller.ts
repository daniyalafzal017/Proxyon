import type { Request, Response } from 'express';
import { AppError } from '../../shared/errors/app-error';
import { analyzeTraceParamSchema, analyzeTraceQuerySchema } from './advisor.schema';
import { analyzeTrace } from './advisor.service';

export async function analyzeTraceHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw AppError.unauthorized();
  }

  const params = analyzeTraceParamSchema.parse(req.params);
  const query = analyzeTraceQuerySchema.parse(req.query);

  const result = await analyzeTrace(req.auth.userId, params.traceId, query.force);
  res.status(result.cached ? 200 : 201).json(result);
}
