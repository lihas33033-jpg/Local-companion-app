import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/lib/jwtVerify';
import { moderatePrompt } from '@/lib/services/moderationService';

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { text, avatarId } = await req.json();
    if (!text || !text.trim() || !avatarId) {
      return NextResponse.json(
        { error: 'Text and avatarId are required' },
        { status: 400 }
      );
    }

    // Check if avatar exists
    const avatar = await prisma.avatar.findUnique({
      where: { id: avatarId },
    });
    if (!avatar) {
      return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
    }

    // Moderate prompt
    const modResult = await moderatePrompt(text, authUser.userId);
    if (modResult.flagged) {
      return NextResponse.json(
        { error: modResult.reason || 'Input flagged by safety filter.' },
        { status: 400 }
      );
    }

    // Create background MediaJob
    const job = await prisma.mediaJob.create({
      data: {
        userId: authUser.userId,
        avatarId: avatarId,
        jobType: 'VOICE',
        status: 'PENDING',
        inputPrompt: text.trim(),
      },
    });

    return NextResponse.json(job);
  } catch (error) {
    console.error('Voice generate job create error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
