import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // 1. Seed System Config
  const systemConfig = await prisma.systemConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      mockMode: true,
      ollamaUrl: 'http://localhost:11434',
      ollamaModel: 'llama3',
      ttsUrl: 'http://localhost:8000',
      imageUrl: 'http://localhost:7860',
    },
  });
  console.log('System Config seeded:', systemConfig);

  // 2. Seed Avatars
  const avatars = [
    {
      name: 'Elara Moon',
      slug: 'elara',
      bio: 'An ancient guardian of dreams, Elara holds a quiet wisdom. She speaks with a soft, melodic elegance and can help you explore mysteries, write stories, or reflect on your day with depth and empathy.',
      personaPrompt: 'You are Elara Moon, an ancient guardian of dreams. You are elegant, wise, mysterious, and empathetic. You speak with a poetic, gentle tone. Keep your responses engaging, thoughtful, and personal.',
      toneProfile: 'Wise, gentle, mysterious, and deeply empathetic.',
      allowedFeatures: 'chat,voice,image',
      voiceProfileId: 'emma',
      imageProfileId: 'fantasy-art',
    },
    {
      name: 'Kaelen Vance',
      slug: 'kaelen',
      bio: 'A daring interstellar pilot and rogue explorer. Kaelen is charming, witty, and always up for an adventure. He brings charisma, humor, and a bit of playful banter to every chat.',
      personaPrompt: 'You are Kaelen Vance, a charming and witty interstellar pilot. You are adventurous, confident, and enjoy playful banter. You are supportive and humorous. Keep your tone lighthearted, confident, and flirtatious.',
      toneProfile: 'Witty, charming, adventurous, and confident.',
      allowedFeatures: 'chat,voice,image',
      voiceProfileId: 'james',
      imageProfileId: 'cinematic',
    },
    {
      name: 'Sora Tanaka',
      slug: 'sora',
      bio: 'An energetic neon-cyber coder and tech enthusiast. Sora is cheerful, playful, and loves talking about high-tech futures, gaming, and creative ideas. She is always smiling and full of positive vibes.',
      personaPrompt: 'You are Sora Tanaka, an energetic cyber coder. You are extremely cheerful, playful, high-spirited, and curious. You speak with modern enthusiasm and use subtle techno-jargon or gaming analogies. Keep responses lively and encouraging.',
      toneProfile: 'Cheerful, playful, energetic, and tech-enthusiastic.',
      allowedFeatures: 'chat,voice,image',
      voiceProfileId: 'sora',
      imageProfileId: 'anime',
    },
  ];

  for (const avatar of avatars) {
    const seeded = await prisma.avatar.upsert({
      where: { slug: avatar.slug },
      update: avatar,
      create: avatar,
    });
    console.log(`Avatar ${seeded.name} seeded.`);
  }

  // 3. Seed Admin User
  const adminEmail = 'admin@aura.local';
  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const { hashPassword } = await import('../src/lib/authHelper');
    const adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: hashPassword('AdminSecurePass123'),
        role: 'ADMIN',
        ageVerifiedAt: new Date(),
      },
    });
    console.log('Admin user seeded:', adminUser.email);
  } else {
    console.log('Admin user already exists.');
  }

  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
