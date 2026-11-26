import { createHash, randomBytes } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError, unauthorized } from '../utils/errors.js';

interface AccessPayload {
  sub: string;
  tv: number;
  typ: 'access';
}
interface RefreshPayload {
  sub: string;
  tv: number;
  typ: 'refresh';
}

const ISSUER = 'projecttemplate-api';

export function signAccessToken(userId: string, tokenVersion: number): string {
  return jwt.sign({ sub: userId, tv: tokenVersion, typ: 'access' } satisfies AccessPayload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    issuer: ISSUER,
    algorithm: 'HS256',
  });
}

export function signRefreshToken(userId: string, tokenVersion: number): string {
  return jwt.sign({ sub: userId, tv: tokenVersion, typ: 'refresh' } satisfies RefreshPayload, env.JWT_REFRESH_SECRET, {
    expiresIn: `${env.JWT_REFRESH_EXPIRES_DAYS}d` as SignOptions['expiresIn'],
    issuer: ISSUER,
    algorithm: 'HS256',
  });
}

function verify<T extends { typ: string }>(token: string, secret: string, typ: T['typ']): T {
  try {
    const payload = jwt.verify(token, secret, { issuer: ISSUER, algorithms: ['HS256'] }) as T;
    if (payload.typ !== typ) throw new Error('wrong token type');
    return payload;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw new AppError(401, 'TOKEN_EXPIRED', 'Session expired');
    throw unauthorized('Invalid authentication token');
  }
}

export const verifyAccessToken = (token: string) => verify<AccessPayload>(token, env.JWT_ACCESS_SECRET, 'access');
export const verifyRefreshToken = (token: string) => verify<RefreshPayload>(token, env.JWT_REFRESH_SECRET, 'refresh');

/** Random URL-safe token plus its SHA-256 hash (the hash is what we store). */
export function createOpaqueToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
