import type { Request, Response } from 'express';
import { env } from '../../config/env';
import { UnauthorizedError } from '../../utils/errors';
import {
  googleAuthSchema,
  loginSchema,
  registerSchema,
  updateThemeSchema,
} from './auth.schemas';
import {
  authenticateWithGoogle,
  getUserProfileWithSubscription,
  loginUser,
  refreshAuthSession,
  registerUser,
  revokeRefreshToken,
  updateUserThemePreference,
} from './auth.service';

const REFRESH_COOKIE_NAME = 'qr_refresh_token';

function setRefreshCookie(res: Response, token: string): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/v1/auth',
  });
}

export async function handleRegister(req: Request, res: Response): Promise<void> {
  const input = registerSchema.parse(req.body);
  const result = await registerUser(input, req.headers['user-agent']);
  setRefreshCookie(res, result.refreshToken);

  res.status(201).json({
    success: true,
    data: {
      user: result.user,
      subscription: result.subscription,
      usage: result.usage,
      entitlements: result.entitlements,
      accessToken: result.accessToken,
    },
  });
}

export async function handleLogin(req: Request, res: Response): Promise<void> {
  const input = loginSchema.parse(req.body);
  const result = await loginUser(input, req.headers['user-agent']);
  setRefreshCookie(res, result.refreshToken);

  res.status(200).json({
    success: true,
    data: {
      user: result.user,
      subscription: result.subscription,
      usage: result.usage,
      entitlements: result.entitlements,
      accessToken: result.accessToken,
    },
  });
}

export async function handleGoogleAuth(req: Request, res: Response): Promise<void> {
  const input = googleAuthSchema.parse(req.body);
  const result = await authenticateWithGoogle(input.idToken, req.headers['user-agent']);
  setRefreshCookie(res, result.refreshToken);

  res.status(200).json({
    success: true,
    data: {
      user: result.user,
      subscription: result.subscription,
      usage: result.usage,
      entitlements: result.entitlements,
      accessToken: result.accessToken,
    },
  });
}

export async function handleRefresh(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const result = await refreshAuthSession(rawToken, req.headers['user-agent']);
  setRefreshCookie(res, result.refreshToken);

  res.status(200).json({
    success: true,
    data: {
      user: result.user,
      subscription: result.subscription,
      usage: result.usage,
      entitlements: result.entitlements,
      accessToken: result.accessToken,
    },
  });
}

export async function handleLogout(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await revokeRefreshToken(rawToken);
  clearRefreshCookie(res);

  res.status(200).json({
    success: true,
    data: { message: 'Logged out successfully' },
  });
}

export async function handleMe(req: Request, res: Response): Promise<void> {
  if (!req.auth?.userId) {
    throw new UnauthorizedError();
  }
  const profile = await getUserProfileWithSubscription(req.auth.userId);
  res.status(200).json({
    success: true,
    data: profile,
  });
}

export async function handleUpdateTheme(req: Request, res: Response): Promise<void> {
  if (!req.auth?.userId) {
    throw new UnauthorizedError();
  }
  const input = updateThemeSchema.parse(req.body);
  const user = await updateUserThemePreference(req.auth.userId, input.preferredTheme);
  res.status(200).json({
    success: true,
    data: { user },
  });
}
