import { redirect } from 'next/navigation';
import { getCurrentUser, getCompanySettingsForUser, isDemoAccount } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { parseAuditDetails } from '@/lib/audit';
import { UsersClient } from './users-client';
import { AuditLogViewer } from '@/components/audit/audit-log-viewer';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect('/login');

  const isDemo = isDemoAccount(currentUser.email);
  const teamOwnerId = (currentUser as any).ownerId || currentUser.id;

  const [users, permissions, auditLogs, company] = await Promise.all([
    prisma.user.findMany({
      where: isDemo
        ? undefined
        : {
            OR: [{ id: teamOwnerId }, { ownerId: teamOwnerId }],
          },
      select: {
        id: true,
        ownerId: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
        permissions: {
          include: { permission: true },
        },
        sessions: {
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.permission.findMany({
      orderBy: [{ category: 'asc' }, { code: 'asc' }],
    }),
    prisma.auditLog.findMany({
      where: isDemo
        ? undefined
        : {
            user: {
              OR: [{ id: teamOwnerId }, { ownerId: teamOwnerId }],
            },
          },
      include: {
        user: {
          select: { name: true, email: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    getCompanySettingsForUser(currentUser),
  ]);

  const serializedLogs = auditLogs.map((log) => ({
    ...log,
    details: parseAuditDetails(log.details),
    createdAt: log.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-8">
      <UsersClient
        initialUsers={JSON.parse(JSON.stringify(users))}
        permissions={JSON.parse(JSON.stringify(permissions))}
        currentUserId={currentUser.id}
        companySettings={{
          businessType: company?.businessType || 'HYBRID',
          enableInventory: company?.enableInventory ?? true,
          enableDigitalSubs: company?.enableDigitalSubs ?? true,
          enablePurchases: company?.enablePurchases ?? true,
          enableQuotes: company?.enableQuotes ?? true,
        }}
      />
      <AuditLogViewer logs={serializedLogs as any} />
    </div>
  );
}
