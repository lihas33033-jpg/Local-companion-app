import { prisma } from '../prisma';
import { generateVoiceAudio } from './voiceService';
import { generateAvatarImage } from './imageService';

const globalForWorker = globalThis as unknown as {
  workerActive: boolean | undefined;
  workerInterval: NodeJS.Timeout | undefined;
};

export function startQueueWorker() {
  if (globalForWorker.workerActive) {
    return;
  }
  globalForWorker.workerActive = true;
  console.log('[QueueWorker] Starting background worker loop...');

  globalForWorker.workerInterval = setInterval(async () => {
    try {
      await processNextJob();
    } catch (error) {
      console.error('[QueueWorker] Error in background worker loop:', error);
    }
  }, 1000); // Poll every 1 second
}

export function stopQueueWorker() {
  if (globalForWorker.workerInterval) {
    clearInterval(globalForWorker.workerInterval);
    globalForWorker.workerInterval = undefined;
  }
  globalForWorker.workerActive = false;
  console.log('[QueueWorker] Background worker loop stopped.');
}

async function processNextJob() {
  // Find a pending job
  const pendingJob = await prisma.mediaJob.findFirst({
    where: { status: 'PENDING' },
    orderBy: { id: 'asc' }, // FIFO
    include: { avatar: true },
  });

  if (!pendingJob) {
    return; // No jobs to process
  }

  const jobId = pendingJob.id;
  console.log(`[QueueWorker] Processing job ${jobId} (${pendingJob.jobType}) for user ${pendingJob.userId}`);

  // Transition to PROCESSING
  try {
    const updateResult = await prisma.mediaJob.updateMany({
      where: {
        id: jobId,
        status: 'PENDING',
      },
      data: {
        status: 'PROCESSING',
        startedAt: new Date(),
      },
    });

    if (updateResult.count === 0) {
      // Already claimed by another process
      return;
    }
  } catch {
    // Handled in case database update error occurs
    return;
  }

  try {
    if (pendingJob.jobType === 'VOICE') {
      const { filePath } = await generateVoiceAudio(
        jobId,
        pendingJob.inputPrompt,
        pendingJob.avatar.voiceProfileId
      );

      // Create Generated Media
      await prisma.generatedMedia.create({
        data: {
          userId: pendingJob.userId,
          jobId: jobId,
          mediaType: 'VOICE',
          filePath: filePath,
          metadataJson: JSON.stringify({
            voiceProfileId: pendingJob.avatar.voiceProfileId,
            promptLength: pendingJob.inputPrompt.length,
          }),
        },
      });

      // Update message if there's a cached association, or just complete the job
      // Note: we can associate this audio directly with the ChatMessage.
      // We will look for the last message in the chat thread and attach the audioPath.
      const lastMessage = await prisma.chatMessage.findFirst({
        where: {
          thread: {
            userId: pendingJob.userId,
            avatarId: pendingJob.avatarId,
          },
          senderType: 'AVATAR',
        },
        orderBy: { createdAt: 'desc' },
      });

      if (lastMessage && !lastMessage.audioPath) {
        await prisma.chatMessage.update({
          where: { id: lastMessage.id },
          data: { audioPath: filePath },
        });
      }

    } else if (pendingJob.jobType === 'IMAGE') {
      const { filePath } = await generateAvatarImage(
        jobId,
        pendingJob.avatar.name,
        pendingJob.avatar.imageProfileId,
        pendingJob.inputPrompt
      );

      // Create Generated Media
      await prisma.generatedMedia.create({
        data: {
          userId: pendingJob.userId,
          jobId: jobId,
          mediaType: 'IMAGE',
          filePath: filePath,
          metadataJson: JSON.stringify({
            imageProfileId: pendingJob.avatar.imageProfileId,
            inputPrompt: pendingJob.inputPrompt,
          }),
        },
      });
    }

    // Complete Job
    await prisma.mediaJob.update({
      where: { id: jobId },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    });
    console.log(`[QueueWorker] Job ${jobId} completed successfully.`);

  } catch (error) {
    console.error(`[QueueWorker] Job ${jobId} failed:`, error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown generation error';
    // Fail Job
    await prisma.mediaJob.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        completedAt: new Date(),
        errorMessage,
      },
    });
  }
}
