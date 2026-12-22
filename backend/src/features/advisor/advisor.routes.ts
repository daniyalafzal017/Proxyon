import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { analyzeTraceHandler } from './advisor.controller';

export const advisorRouter = Router();

advisorRouter.use(requireAuth);
advisorRouter.post('/analyze/:traceId', analyzeTraceHandler);
