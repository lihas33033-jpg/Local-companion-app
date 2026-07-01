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

    const messages = await prisma.chatMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json(messages);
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
    const { messageText } = await req.json();

    if (!messageText || !messageText.trim()) {
      return NextResponse.json({ error: 'Message text is required' }, { status: 400 });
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
