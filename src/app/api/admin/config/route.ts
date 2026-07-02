import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/jwtVerify';

export async function GET(req: NextRequest) {
  try {
    const adminCheck = await requireAdmin(req);
    if (adminCheck.status !== 200) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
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
    const adminCheck = await requireAdmin(req);
    if (adminCheck.status !== 200) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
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
