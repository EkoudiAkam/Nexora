import { NextResponse } from 'next/server';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { parseAuditDetails } from '@/lib/audit';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    const isDemo = isDemoAccount(user.email);
    const teamOwnerId = (user as any).ownerId || user.id;

    const logs = await prisma.auditLog.findMany({
      where: isDemo
        ? undefined
        : {
            user: {
              OR: [{ id: teamOwnerId }, { ownerId: teamOwnerId }],
            },
          },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const formattedLogs = logs.map((l) => ({
      ...l,
      details: parseAuditDetails(l.details),
    }));

    return NextResponse.json({ logs: formattedLogs });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
