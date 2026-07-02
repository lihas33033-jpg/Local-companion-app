import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const PBKDF2_ITERATIONS = 310000;

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is required.');
  }
  return secret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 64, 'sha512')
    .toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length < 2) return false;
  const salt = parts[0];
  const hash = parts[1];

  const verifyHash = crypto
    .pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 64, 'sha512')
    .toString('hex');

  const a = Buffer.from(verifyHash, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface UserTokenPayload {
  userId: string;
  email: string;
  status: string;
  role: string;
}

export function signToken(payload: UserTokenPayload): string {
  const secret = getJwtSecret();
  return jwt.sign(payload, secret, { expiresIn: '7d' });
}

export function verifyToken(token: string): UserTokenPayload | null {
  const secret = getJwtSecret();
  try {
    return jwt.verify(token, secret) as UserTokenPayload;
  } catch {
    return null;
  }
}
