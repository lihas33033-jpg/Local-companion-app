import { NextRequest } from 'next/server';
import { verifyToken, UserTokenPayload } from './authHelper';

export function getAuthUser(req: NextRequest): UserTokenPayload | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.substring(7);
  return verifyToken(token);
}
