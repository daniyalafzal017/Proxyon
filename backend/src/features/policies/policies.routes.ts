import { Router } from 'express';
import { validateBody } from '../../shared/middleware/validate';
import { requireAuth } from '../auth/auth.middleware';
import { getPolicyHandler, updatePolicyHandler } from './policies.controller';
import { updatePolicySchema } from './policies.schema';

export const policiesRouter = Router();

policiesRouter.use(requireAuth);
policiesRouter.get('/', getPolicyHandler);
policiesRouter.patch('/', validateBody(updatePolicySchema), updatePolicyHandler);
