import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/lib/jwtVerify';

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { policyVersion } = await req.json();
    if (!policyVersion) {
      return NextResponse.json({ error: 'Policy version is required' }, { status: 400 });
    }

    // Update user age verification status and create consent log
    const now = new Date();
    await prisma.$transaction([
      prisma.user.update({
        where: { id: authUser.userId },
        data: { ageVerifiedAt: now },
      }),
      prisma.userConsent.create({
        data: {
          userId: authUser.userId,
          policyVersion,
          acceptedAt: now,
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      ageVerified: true,
      verifiedAt: now,
    });
  } catch (error) {
    console.error('Consent recording error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
