import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import {
  getOverviewMetricsHandler,
  getTraceByIdHandler,
  listTracesHandler,
} from './traces.controller';

export const tracesRouter = Router();

tracesRouter.use(requireAuth);
tracesRouter.get('/', listTracesHandler);
tracesRouter.get('/:id', getTraceByIdHandler);

export const overviewRouter = Router();

overviewRouter.use(requireAuth);
overviewRouter.get('/metrics', getOverviewMetricsHandler);
