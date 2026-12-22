import { Router } from 'express';
import { validateBody } from '../../shared/middleware/validate';
import { chatCompletionsHandler } from './gateway.controller';
import { chatCompletionRequestSchema } from './gateway.schema';

export const gatewayRouter = Router();

gatewayRouter.post(
  '/:gatewayId/v1/chat/completions',
  validateBody(chatCompletionRequestSchema),
  chatCompletionsHandler,
);
