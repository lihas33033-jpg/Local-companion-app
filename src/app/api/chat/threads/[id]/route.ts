import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/lib/jwtVerify';
import { moderatePrompt } from '@/lib/services/moderationService';
import { generateChatResponse } from '@/lib/services/chatService';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: threadId } = await params;

    // Verify thread ownership
    const thread = await prisma.chatThread.findUnique({
      where: { id: threadId },
    });

    if (!thread || thread.userId !== authUser.userId) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const cursor = searchParams.get('cursor') || undefined;
    const paginate = searchParams.get('paginate') === 'true';

    if (paginate) {
      const messages = await prisma.chatMessage.findMany({
        where: { threadId },
        orderBy: { createdAt: 'asc' },
        take: limit + 1,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      });

      let nextCursor: string | undefined = undefined;
      if (messages.length > limit) {
        const nextItem = messages.pop();
        nextCursor = nextItem?.id;
      }

      return NextResponse.json({
        messages,
        nextCursor,
      });
    } else {
      const messages = await prisma.chatMessage.findMany({
        where: { threadId },
        orderBy: { createdAt: 'asc' },
      });

      return NextResponse.json(messages);
    }
  } catch (error) {
    console.error('Fetch messages error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: threadId } = await params;

    let body;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const { messageText } = body;

    if (!messageText || typeof messageText !== 'string' || !messageText.trim()) {
      return NextResponse.json({ error: 'Message text is required and must be a string' }, { status: 400 });
    }

    if (messageText.trim().length > 4000) {
      return NextResponse.json({ error: 'Message text must be under 4000 characters' }, { status: 400 });
    }

    // Verify thread ownership and fetch associated avatar
    const thread = await prisma.chatThread.findUnique({
      where: { id: threadId },
      include: { avatar: true },
    });

    if (!thread || thread.userId !== authUser.userId) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    // 1. Moderate prompt
    const modResult = await moderatePrompt(messageText, authUser.userId);
    if (modResult.flagged) {
      return NextResponse.json(
        { error: modResult.reason || 'Prompt flagged by policy moderation.' },
        { status: 400 }
      );
    }

    // 2. Save user message
    const userMessage = await prisma.chatMessage.create({
      data: {
        threadId,
        senderType: 'USER',
        messageText: messageText.trim(),
      },
    });

    // 3. Fetch chat history (max last 10 messages)
    const rawHistory = await prisma.chatMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    
    // Reverse to chronological order
    const history = rawHistory.reverse().map((msg) => ({
      role: (msg.senderType === 'USER' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: msg.messageText,
    }));

    // 4. Generate avatar response
    const aiResponse = await generateChatResponse(
      thread.avatarId,
      messageText.trim(),
      history
    );

    // 5. Moderate assistant response just in case (optional, we skip for mock/local LLM)
    
    // 6. Save avatar response
    const avatarMessage = await prisma.chatMessage.create({
      data: {
        threadId,
        senderType: 'AVATAR',
        messageText: aiResponse.text,
        modelName: aiResponse.modelName,
      },
    });

    // 7. Update thread timestamp
    await prisma.chatThread.update({
      where: { id: threadId },
      data: { updatedAt: new Date() },
    });

    return NextResponse.json({
      userMessage,
      avatarMessage,
    });
  } catch (error) {
    console.error('Send message error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
