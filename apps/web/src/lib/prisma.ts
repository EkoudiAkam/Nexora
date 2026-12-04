import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

function resolveSqliteDatabaseUrl(): string | undefined {
  const customDbPath = process.env.NEXORA_DB_PATH;
  if (customDbPath) {
    return `file:${path.resolve(customDbPath)}`;
  }

  const envUrl = process.env.DATABASE_URL;
  if (!envUrl || !envUrl.startsWith('file:')) {
    return envUrl;
  }

  const rawPathPart = envUrl.slice(5);
  const [filePart, queryPart] = rawPathPart.split('?');
  const suffix = queryPart ? `?${queryPart}` : '';

  if (path.isAbsolute(filePart)) {
    return envUrl;
  }

  const cleanRel = filePart.replace(/^\.\//, '');
  const rootCandidate = path.resolve(process.cwd(), 'apps', 'web', 'prisma', cleanRel);
  const webCandidate = path.resolve(process.cwd(), 'prisma', cleanRel);

  let resolvedFile = webCandidate;
  if (fs.existsSync(rootCandidate) || fs.existsSync(path.dirname(rootCandidate))) {
    resolvedFile = rootCandidate;
  } else if (fs.existsSync(webCandidate) || fs.existsSync(path.dirname(webCandidate))) {
    resolvedFile = webCandidate;
  }

  return `file:${resolvedFile}${suffix}`;
}

export function getResolvedSqliteFilePath(): string | null {
  const url = resolveSqliteDatabaseUrl();
  if (!url || !url.startsWith('file:')) return null;
  const raw = url.slice(5).split('?')[0];
  return path.resolve(raw);
}

const resolvedUrl = resolveSqliteDatabaseUrl();
if (resolvedUrl) {
  process.env.DATABASE_URL = resolvedUrl;
}

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(resolvedUrl ? { datasources: { db: { url: resolvedUrl } } } : {}),
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
