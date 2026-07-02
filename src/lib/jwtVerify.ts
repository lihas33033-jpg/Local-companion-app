import { NextRequest } from 'next/server';
import { verifyToken, UserTokenPayload } from './authHelper';
import { prisma } from './prisma';

export function getAuthUser(req: NextRequest): UserTokenPayload | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.substring(7);
  return verifyToken(token);
}

export async function requireAdmin(req: NextRequest) {
  const authUser = getAuthUser(req);
  if (!authUser) {
    return { error: 'Unauthorized', status: 401 };
  }

  const user = await prisma.user.findUnique({
    where: { id: authUser.userId },
  });

  if (!user || user.status === 'SUSPENDED') {
    return { error: 'Unauthorized', status: 401 };
  }

  if (user.role !== 'ADMIN') {
    return { error: 'Forbidden: Admin access required', status: 403 };
  }

  return { user, status: 200 };
}
