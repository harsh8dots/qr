import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UnauthorizedError } from '../utils/errors';

export interface AuthContext {
  userId: string;
  email: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

interface AccessJwtPayload {
  sub: string;
  email: string;
  role: string;
  type: 'access';
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new UnauthorizedError('Missing or invalid authorization token'));
    return;
  }

  const token = header.slice(7).trim();
  if (!token) {
    next(new UnauthorizedError('Missing authorization token'));
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessJwtPayload;
    if (decoded.type !== 'access' || !decoded.sub) {
      next(new UnauthorizedError('Invalid token type'));
      return;
    }
    req.auth = {
      userId: decoded.sub,
      email: decoded.email,
      role: decoded.role,
    };
    next();
  } catch {
    next(new UnauthorizedError('Session expired or invalid token'));
  }
}
