import type { RequestHandler } from 'express';
import { User } from '../models/index.js';
import { verifyAccessToken } from '../services/token.service.js';
import type { PlatformRole } from '../types/index.js';
import { AppError, forbidden, unauthorized } from '../utils/errors.js';

function extractBearer(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/**
 * Verifies the JWT *and* reloads the user from MongoDB on every request, so the
 * role and active flag always come from the database — never from the client.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = extractBearer(req.headers.authorization);
  if (!token) throw unauthorized();
  const payload = verifyAccessToken(token);
  const user = await User.findById(payload.sub).select('+tokenVersion name email role isActive').lean();
  if (!user || user.tokenVersion !== payload.tv) throw unauthorized('Session is no longer valid');
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been disabled');
  req.user = { id: String(user._id), _id: user._id, role: user.role as PlatformRole, email: user.email, name: user.name };
  next();
};

export const requireRole =
  (...roles: PlatformRole[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
