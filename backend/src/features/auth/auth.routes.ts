import { Router } from 'express';
import { validateBody } from '../../shared/middleware/validate';
import {
  loginHandler,
  meHandler,
  regenerateKeyHandler,
  signupHandler,
} from './auth.controller';
import { requireAuth } from './auth.middleware';
import { loginSchema, signupSchema } from './auth.schema';

export const authRouter = Router();

authRouter.post('/signup', validateBody(signupSchema), signupHandler);
authRouter.post('/login', validateBody(loginSchema), loginHandler);
authRouter.get('/me', requireAuth, meHandler);
authRouter.post('/regenerate-key', requireAuth, regenerateKeyHandler);
