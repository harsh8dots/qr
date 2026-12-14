import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export function requireRole(...allowedRoles: Array<'USER' | 'ADMIN'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.auth.role as 'USER' | 'ADMIN')) {
      next(new ForbiddenError('Administrator privileges required'));
      return;
    }
    next();
  };
}

export const requireAdmin = requireRole('ADMIN');
