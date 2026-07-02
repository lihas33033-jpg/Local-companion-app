import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/jwtVerify';

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminCheck = await requireAdmin(req);
    if (adminCheck.status !== 200) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const { id: avatarId } = await params;
    const body = await req.json();

    const existing = await prisma.avatar.findUnique({
      where: { id: avatarId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
    }

    // Check slug uniqueness if slug is updated
    if (body.slug && body.slug !== existing.slug) {
      const duplicate = await prisma.avatar.findUnique({
        where: { slug: body.slug.toLowerCase().trim() },
      });
      if (duplicate) {
        return NextResponse.json({ error: 'Slug already taken' }, { status: 400 });
      }
    }

    const updated = await prisma.avatar.update({
      where: { id: avatarId },
      data: {
        name: body.name ?? undefined,
        slug: body.slug ? body.slug.toLowerCase().trim() : undefined,
        bio: body.bio ?? undefined,
        personaPrompt: body.personaPrompt ?? undefined,
        toneProfile: body.toneProfile ?? undefined,
        allowedFeatures: body.allowedFeatures ?? undefined,
        voiceProfileId: body.voiceProfileId ?? undefined,
        imageProfileId: body.imageProfileId ?? undefined,
        status: body.status ?? undefined,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Admin update avatar error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminCheck = await requireAdmin(req);
    if (adminCheck.status !== 200) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const { id: avatarId } = await params;

    const existing = await prisma.avatar.findUnique({
      where: { id: avatarId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
    }

    // Instead of hard deleting, we archive to preserve historical chats
    const archived = await prisma.avatar.update({
      where: { id: avatarId },
      data: { status: 'ARCHIVED' },
    });

    return NextResponse.json({ success: true, avatar: archived });
  } catch (error) {
    console.error('Admin delete avatar error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
