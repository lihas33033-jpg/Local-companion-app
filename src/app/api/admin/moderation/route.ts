import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/jwtVerify';

export async function GET(req: NextRequest) {
  try {
    const adminCheck = await requireAdmin(req);
    if (adminCheck.status !== 200) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const events = await prisma.moderationEvent.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(events);
  } catch (error) {
    console.error('Admin fetch moderation logs error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
