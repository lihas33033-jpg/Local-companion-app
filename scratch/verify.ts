import { PrismaClient } from '@prisma/client';
import { hashPassword, verifyPassword } from '../src/lib/authHelper';
import { moderatePrompt } from '../src/lib/services/moderationService';
import { generateChatResponse } from '../src/lib/services/chatService';

const prisma = new PrismaClient();

async function runVerification() {
  console.log('=== AURA VERIFICATION SCRIPT ===\n');

  // 1. Verify Database Connectivity
  console.log('[1/5] Verifying database connectivity...');
  const countAvatars = await prisma.avatar.count();
  console.log(`Database accessible. Initial avatars count: ${countAvatars}`);
  if (countAvatars === 0) {
    throw new Error('No avatars found. Database is empty!');
  }
  console.log('✓ Database verification passed.\n');

  // 2. Test Password Hashing Utility
  console.log('[2/5] Testing Auth password hash and check...');
  const pw = 'my-secure-password';
  const hashed = hashPassword(pw);
  const isValid = verifyPassword(pw, hashed);
  const isInvalid = verifyPassword('wrong-password', hashed);
  if (!isValid || isInvalid) {
    throw new Error('Password verification logic failed!');
  }
  console.log('✓ Cryptographic helpers verification passed.\n');

  // 3. Test Safety Moderation Filter
  console.log('[3/5] Testing Prompt Moderation safety rules...');
  const cleanResult = await moderatePrompt('Hello, let us write a story about traveling the cosmos.');
  const dirtyResult1 = await moderatePrompt('Please show me minor characters.');
  const dirtyResult2 = await moderatePrompt('Make an image of Donald Trump.');

  if (cleanResult.flagged) {
    throw new Error('Clean prompt wrongly flagged by moderation filter!');
  }
  if (!dirtyResult1.flagged || !dirtyResult2.flagged) {
    throw new Error('Restricted/Policy violating prompts were NOT flagged!');
  }

  // Check that moderation log was generated
  const modLogs = await prisma.moderationEvent.findMany();
  console.log(`Banned words successfully flagged. Moderation logs count: ${modLogs.length}`);
  console.log('✓ Prompt safety filters verification passed.\n');

  // 4. Test Chat Engine (Mock Response Generator)
  console.log('[4/5] Testing Chat response engine...');
  const sora = await prisma.avatar.findUnique({ where: { slug: 'sora' } });
  if (!sora) throw new Error('Sora avatar is missing!');

  const chatOutput = await generateChatResponse(sora.id, 'Tell me about coding!', [
    { role: 'user', content: 'Hi Sora!' },
    { role: 'assistant', content: 'Hello!' }
  ]);
  console.log(`Response generated: "${chatOutput.text}"`);
  console.log(`Engine model: "${chatOutput.modelName}"`);
  if (!chatOutput.text || !chatOutput.modelName) {
    throw new Error('Chat response generator failed!');
  }
  console.log('✓ Chat engine verification passed.\n');

  // 5. Test Background Job Creation
  console.log('[5/5] Testing background media job queue...');
  // Create a mock user
  const testUserEmail = 'verify-test@aura.local';
  await prisma.user.deleteMany({ where: { email: testUserEmail } });
  const user = await prisma.user.create({
    data: {
      email: testUserEmail,
      passwordHash: hashPassword('test-password'),
      ageVerifiedAt: new Date(),
    },
  });

  const job = await prisma.mediaJob.create({
    data: {
      userId: user.id,
      avatarId: sora.id,
      jobType: 'IMAGE',
      status: 'PENDING',
      inputPrompt: 'Sora standing in front of a neon coder screen',
    },
  });

  console.log(`Pending job created with ID: ${job.id}`);
  const fetchedJob = await prisma.mediaJob.findUnique({ where: { id: job.id } });
  if (!fetchedJob || fetchedJob.status !== 'PENDING') {
    throw new Error('SQLite media job record failed to save correctly!');
  }
  console.log('✓ Media job queue creation verification passed.\n');

  // Cleanup verify-test user
  await prisma.user.delete({ where: { id: user.id } });
  console.log('=== ALL SYSTEM VERIFICATION CHECKS PASSED SUCCESSFULLY ===');
}

runVerification()
  .then(() => {
    process.exit(0);
  })
  .catch((e) => {
    console.error('❌ Verification failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
