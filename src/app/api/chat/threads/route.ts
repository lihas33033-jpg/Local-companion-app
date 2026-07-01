import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/lib/jwtVerify';

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const threads = await prisma.chatThread.findMany({
      where: { userId: authUser.userId },
      include: {
        avatar: true,
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1, // Get last message for preview
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return NextResponse.json(threads);
  } catch (error) {
    console.error('Fetch threads error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { avatarId } = await req.json();
    if (!avatarId) {
      return NextResponse.json({ error: 'Avatar ID is required' }, { status: 400 });
    }

    // Check if avatar exists
    const avatar = await prisma.avatar.findUnique({
      where: { id: avatarId },
    });
    if (!avatar) {
      return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
    }

    // Return existing thread if available
    const existingThread = await prisma.chatThread.findFirst({
      where: {
        userId: authUser.userId,
        avatarId: avatarId,
      },
      include: { avatar: true },
    });

    if (existingThread) {
      return NextResponse.json(existingThread);
    }

    // Create a new thread
    const newThread = await prisma.chatThread.create({
      data: {
        userId: authUser.userId,
        avatarId: avatarId,
      },
      include: { avatar: true },
    });

    return NextResponse.json(newThread);
  } catch (error) {
    console.error('Create thread error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
