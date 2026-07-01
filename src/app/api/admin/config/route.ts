import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/lib/jwtVerify';

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const config = await prisma.systemConfig.findUnique({
      where: { id: 'default' },
    });

    return NextResponse.json(config);
  } catch (error) {
    console.error('Fetch system config error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { mockMode, ollamaUrl, ollamaModel, ttsUrl, imageUrl } = await req.json();

    const config = await prisma.systemConfig.upsert({
      where: { id: 'default' },
      update: {
        mockMode: mockMode !== undefined ? mockMode : true,
        ollamaUrl: ollamaUrl || 'http://localhost:11434',
        ollamaModel: ollamaModel || 'llama3',
        ttsUrl: ttsUrl || 'http://localhost:8000',
        imageUrl: imageUrl || 'http://localhost:7860',
      },
      create: {
        id: 'default',
        mockMode: mockMode !== undefined ? mockMode : true,
        ollamaUrl: ollamaUrl || 'http://localhost:11434',
        ollamaModel: ollamaModel || 'llama3',
        ttsUrl: ttsUrl || 'http://localhost:8000',
        imageUrl: imageUrl || 'http://localhost:7860',
      },
    });

    return NextResponse.json(config);
  } catch (error) {
    console.error('Update system config error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
