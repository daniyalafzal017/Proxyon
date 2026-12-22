import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { advisorRouter } from './features/advisor/advisor.routes';
import { authRouter } from './features/auth/auth.routes';
import { gatewayRouter } from './features/gateway/gateway.routes';
import { healthRouter } from './features/health/health.routes';
import { neonRouter } from './features/neon/neon.routes';
import { policiesRouter } from './features/policies/policies.routes';
import { realtimeRouter } from './features/realtime/realtime.routes';
import { simulatorRouter } from './features/simulator/simulator.routes';
import { storageRouter } from './features/storage/storage.routes';
import { overviewRouter, tracesRouter } from './features/traces/traces.routes';
import { errorHandler } from './shared/middleware/error-handler';
import { notFoundHandler } from './shared/middleware/not-found';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/gateway', gatewayRouter);
  app.use('/api/v1/policies', policiesRouter);
  app.use('/api/v1/traces', tracesRouter);
  app.use('/api/v1/overview', overviewRouter);
  app.use('/api/v1/simulator', simulatorRouter);
  app.use('/api/v1/advisor', advisorRouter);
  app.use('/api/v1/storage', storageRouter);
  app.use('/api/v1/realtime', realtimeRouter);
  app.use('/api/v1/neon', neonRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
