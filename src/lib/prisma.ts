import { PrismaClient } from '@prisma/client';
import { startQueueWorker } from './services/queueWorker';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['query', 'error', 'warn'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

// Start the background queue worker on the server
// NOTE: Starting the background queue worker inline during Prisma Client instantiation
// is convenient for local development/single-instance apps. However, for multi-worker,
// clustered, or serverless environments (like Vercel), this pattern can spawn duplicate
// worker loops or fail to run continuously.
// For production, it is recommended to disable this inline trigger and run the queue worker
// in a separate dedicated background process/service by executing startQueueWorker() there.
if (typeof window === 'undefined') {
  startQueueWorker();
}
