import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { authRateLimiter } from '../../middleware/rate-limiters';
import { asyncHandler } from '../../utils/errors';
import {
  handleGoogleAuth,
  handleLogin,
  handleLogout,
  handleMe,
  handleRefresh,
  handleRegister,
  handleUpdateTheme,
} from './auth.controller';

export const authRouter = Router();

authRouter.post('/register', authRateLimiter, asyncHandler(handleRegister));
authRouter.post('/login', authRateLimiter, asyncHandler(handleLogin));
authRouter.post('/google', authRateLimiter, asyncHandler(handleGoogleAuth));
authRouter.post('/refresh', authRateLimiter, asyncHandler(handleRefresh));
authRouter.post('/logout', asyncHandler(handleLogout));
authRouter.get('/me', requireAuth, asyncHandler(handleMe));
authRouter.patch('/theme', requireAuth, asyncHandler(handleUpdateTheme));
