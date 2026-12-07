import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

const isPostgres = /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL || '');

// Configure SQLite pragmas only when running against local SQLite
async function configureDatabasePragmas() {
  if (isPostgres) {
    console.log('[Database] Connected to PostgreSQL persistent store.');
    return;
  }
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
    await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
    console.log('[Database] SQLite configured with WAL mode & 5000ms busy timeout.');
  } catch (err: any) {
    console.warn('[Database] Notice initializing SQLite pragmas:', err.message);
  }
}

configureDatabasePragmas();
