import jwt from 'jsonwebtoken';
import type { JwtPayload } from '../middleware/auth.middleware.js';

/**
 * Generates a signed JWT for an internal service or user role.
 *
 * Usage example (Transcript Engine):
 *   const token = generateToken('transcript-engine', 'transcript-engine');
 *   // Include in request: Authorization: Bearer <token>
 *
 * @param subject - Identifier for the caller (service name or user ID)
 * @param role    - RBAC role to embed in the token
 * @returns Signed JWT string
 */
export function generateToken(
  subject: string,
  role: JwtPayload['role']
): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not configured');

  return jwt.sign({ sub: subject, role }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
  });
}

/**
 * Verifies and decodes a JWT without throwing — returns null on failure.
 */
export function decodeToken(token: string): JwtPayload | null {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;
  try {
    return jwt.verify(token, secret) as JwtPayload;
  } catch {
    return null;
  }
}
