import type { PrismaClient } from '@prisma/client';

let compatPromise: Promise<void> | null = null;

async function getColumns(prisma: PrismaClient, table: string): Promise<Array<{ name: string; notnull: number }>> {
  try {
    return (await prisma.$queryRawUnsafe(`PRAGMA table_info("${table}")`)) as Array<{
      name: string;
      notnull: number;
    }>;
  } catch {
    return [];
  }
}

async function addMissingColumns(
  prisma: PrismaClient,
  table: string,
  specs: Array<{ name: string; ddl: string }>
) {
  const cols = await getColumns(prisma, table);
  if (cols.length === 0) return;
  const existing = new Set(cols.map((c) => c.name));
  for (const spec of specs) {
    if (!existing.has(spec.name)) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ADD COLUMN "${spec.name}" ${spec.ddl}`);
    }
  }
}

export function ensureSqliteSchemaCompat(prisma: PrismaClient): Promise<void> {
  if (!compatPromise) {
    compatPromise = (async () => {
      try {
        await addMissingColumns(prisma, 'User', [
          { name: 'ownerId', ddl: 'TEXT' },
        ]);

        await addMissingColumns(prisma, 'Sale', [
          { name: 'subscriptionId', ddl: 'TEXT' },
        ]);

        await addMissingColumns(prisma, 'CompanySettings', [
          { name: 'smtpHost', ddl: 'TEXT' },
          { name: 'smtpPort', ddl: 'INTEGER DEFAULT 465' },
          { name: 'smtpUser', ddl: 'TEXT' },
          { name: 'smtpPassEncrypted', ddl: 'TEXT' },
          { name: 'smtpFromName', ddl: 'TEXT' },
        ]);

        await addMissingColumns(prisma, 'DigitalService', [
          { name: 'userId', ddl: 'TEXT' },
          { name: 'defaultPrice', ddl: 'DECIMAL NOT NULL DEFAULT 0' },
          { name: 'defaultDurationMonths', ddl: 'INTEGER NOT NULL DEFAULT 1' },
          { name: 'active', ddl: 'BOOLEAN NOT NULL DEFAULT 1' },
        ]);

        const subCols = await getColumns(prisma, 'SubscriptionAssignment');
        if (subCols.length > 0) {
          const accountCol = subCols.find((c) => c.name === 'accountId');
          const hasServiceId = subCols.some((c) => c.name === 'digitalServiceId');
          const hasServiceName = subCols.some((c) => c.name === 'serviceName');

          if ((accountCol && accountCol.notnull === 1) || !hasServiceId || !hasServiceName) {
            await prisma.$executeRawUnsafe('PRAGMA foreign_keys=OFF');
            await prisma.$executeRawUnsafe(`
              CREATE TABLE "SubscriptionAssignment_new" (
                "id" TEXT NOT NULL PRIMARY KEY,
                "userId" TEXT,
                "customerId" TEXT NOT NULL,
                "accountId" TEXT,
                "digitalServiceId" TEXT,
                "serviceName" TEXT,
                "startDate" DATETIME NOT NULL,
                "endDate" DATETIME NOT NULL,
                "durationMonths" INTEGER NOT NULL DEFAULT 1,
                "sellingPrice" DECIMAL NOT NULL DEFAULT 0,
                "status" TEXT NOT NULL DEFAULT 'ACTIVE',
                "autoRenew" BOOLEAN NOT NULL DEFAULT false,
                "notes" TEXT,
                "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "updatedAt" DATETIME NOT NULL,
                CONSTRAINT "SubscriptionAssignment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
                CONSTRAINT "SubscriptionAssignment_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "DigitalAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
                CONSTRAINT "SubscriptionAssignment_digitalServiceId_fkey" FOREIGN KEY ("digitalServiceId") REFERENCES "DigitalService" ("id") ON DELETE SET NULL ON UPDATE CASCADE
              )
            `);
            await prisma.$executeRawUnsafe(`
              INSERT INTO "SubscriptionAssignment_new"
                ("id","userId","customerId","accountId","digitalServiceId","serviceName","startDate","endDate","durationMonths","sellingPrice","status","autoRenew","notes","createdAt","updatedAt")
              SELECT
                "id","userId","customerId","accountId",
                ${hasServiceId ? '"digitalServiceId"' : 'NULL'},
                ${hasServiceName ? '"serviceName"' : 'NULL'},
                "startDate","endDate","durationMonths","sellingPrice","status","autoRenew","notes","createdAt","updatedAt"
              FROM "SubscriptionAssignment"
            `);
            await prisma.$executeRawUnsafe('DROP TABLE "SubscriptionAssignment"');
            await prisma.$executeRawUnsafe('ALTER TABLE "SubscriptionAssignment_new" RENAME TO "SubscriptionAssignment"');
            await prisma.$executeRawUnsafe('CREATE INDEX "SubscriptionAssignment_customerId_idx" ON "SubscriptionAssignment"("customerId")');
            await prisma.$executeRawUnsafe('CREATE INDEX "SubscriptionAssignment_accountId_idx" ON "SubscriptionAssignment"("accountId")');
            await prisma.$executeRawUnsafe('CREATE INDEX "SubscriptionAssignment_digitalServiceId_idx" ON "SubscriptionAssignment"("digitalServiceId")');
            await prisma.$executeRawUnsafe('PRAGMA foreign_keys=ON');
          }
        }
      } catch (err) {
        console.warn('[SQLite Compat] Migration warn:', (err as Error).message);
      }
    })();
  }
  return compatPromise;
}
