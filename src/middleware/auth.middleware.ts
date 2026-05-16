import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import auditRepository from '../repositories/audit.repository.js';

export interface JwtPayload {
  sub: string;
  role: 'registrar' | 'dean' | 'student' | 'employer' | 'admin' | 'transcript-engine';
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

/**
 * Middleware: verifies the JWT Bearer token from the Authorization header.
 * Rejects requests with missing, malformed, or expired tokens.
 */
export function verifyToken(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7)
    : null;

  if (!token) {
    auditRepository.log('AUTH_FAILURE', 'unknown', req.path, {
      reason: 'Missing token',
      ip: req.ip,
    }).catch(console.error);

    res.status(401).json({ error: 'Unauthorized: Missing Bearer token.' });
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error('JWT_SECRET is not configured!');
    res.status(500).json({ error: 'Server misconfiguration: JWT secret missing.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, secret) as JwtPayload;
    req.user = decoded;
    next();
  } catch (err) {
    auditRepository.log('AUTH_FAILURE', 'unknown', req.path, {
      reason: err instanceof Error ? err.message : 'Token verification failed',
      ip: req.ip,
    }).catch(console.error);

    res.status(403).json({ error: 'Forbidden: Invalid or expired token.' });
  }
}

/**
 * Middleware factory: restricts access to users with specific roles.
 * Must be used AFTER verifyToken.
 *
 * @param roles - Array of allowed roles
 */
export function allowRoles(roles: JwtPayload['role'][]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user || !roles.includes(user.role)) {
      auditRepository.log('AUTH_FAILURE', user?.role ?? 'unknown', req.path, {
        reason: 'Insufficient role',
        requiredRoles: roles,
        actualRole: user?.role,
      }).catch(console.error);

      res.status(403).json({
        error: `Forbidden: Requires one of roles [${roles.join(', ')}].`,
      });
      return;
    }
    next();
  };
}
