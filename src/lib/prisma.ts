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
if (typeof window === 'undefined') {
  startQueueWorker();
}
