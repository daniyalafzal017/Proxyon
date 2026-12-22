import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { runSimulatorHandler } from './simulator.controller';

export const simulatorRouter = Router();

simulatorRouter.use(requireAuth);
simulatorRouter.post('/run', runSimulatorHandler);
