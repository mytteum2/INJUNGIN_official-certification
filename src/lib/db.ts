import 'server-only';
import { PrismaClient } from '@prisma/client';
const globalDb = globalThis as unknown as {
    db?: PrismaClient;
    dbUrl?: string;
};
const databaseUrl = process.env.DATABASE_URL;
// Pass Next.js-loaded settings directly to the native Prisma engine.
// Hot reload must also replace clients created before the URL was configured.
export const db = globalDb.db && globalDb.dbUrl === databaseUrl
    ? globalDb.db
    : new PrismaClient(databaseUrl ? { datasourceUrl: databaseUrl } : undefined);
if (process.env.NODE_ENV !== 'production') {
    globalDb.db = db;
    globalDb.dbUrl = databaseUrl;
}
