import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/jwtVerify';

export async function GET(req: NextRequest) {
  try {
    const adminCheck = await requireAdmin(req);
    if (adminCheck.status !== 200) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const avatars = await prisma.avatar.findMany({
      orderBy: { name: 'asc' },
    });

    return NextResponse.json(avatars);
  } catch (error) {
    console.error('Admin fetch avatars error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminCheck = await requireAdmin(req);
    if (adminCheck.status !== 200) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const {
      name,
      slug,
      bio,
      personaPrompt,
      toneProfile,
      allowedFeatures,
      voiceProfileId,
      imageProfileId,
    } = await req.json();

    if (!name || !slug || !bio || !personaPrompt || !voiceProfileId || !imageProfileId) {
      return NextResponse.json(
        { error: 'All fields are required' },
        { status: 400 }
      );
    }

    // Check slug uniqueness
    const existing = await prisma.avatar.findUnique({
      where: { slug: slug.toLowerCase().trim() },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'Avatar slug already exists' },
        { status: 400 }
      );
    }

    const avatar = await prisma.avatar.create({
      data: {
        name,
        slug: slug.toLowerCase().trim(),
        bio,
        personaPrompt,
        toneProfile: toneProfile || 'Friendly',
        allowedFeatures: allowedFeatures || 'chat,voice,image',
        voiceProfileId,
        imageProfileId,
      },
    });

    return NextResponse.json(avatar);
  } catch (error) {
    console.error('Admin create avatar error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
