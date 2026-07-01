import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/lib/jwtVerify';

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Double check user age verified
    const user = await prisma.user.findUnique({
      where: { id: authUser.userId },
    });

    if (!user || !user.ageVerifiedAt) {
      return NextResponse.json(
        { error: 'Age gate verification required' },
        { status: 403 }
      );
    }

    const avatars = await prisma.avatar.findMany({
      where: { status: 'ACTIVE' },
    });

    return NextResponse.json(avatars);
  } catch (error) {
    console.error('Fetch avatars error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
