import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';
import { computeSubscriptionStatus } from '@/lib/subscriptions';
import { runSubscriptionReminders } from '@/lib/notifications-mailer';
import { recordAuditLog } from '@/lib/audit';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const isDemo = isDemoAccount(user.email);
    const assignments = await prisma.subscriptionAssignment.findMany({
      where: {
        status: { not: 'CANCELLED' },
        ...(isDemo ? {} : { customer: { userId: user.id } }),
      },
      include: { customer: true, digitalService: true },
    });

    let expiringSoonCount = 0;
    let expiredCount = 0;
    let deliverableCount = 0;

    for (const a of assignments) {
      const { status, daysRemaining } = computeSubscriptionStatus(a.endDate, a.status);
      if (status === 'EXPIRING_SOON') {
        expiringSoonCount++;
        if (a.customer?.email) deliverableCount++;
      } else if (status === 'EXPIRED' && daysRemaining >= -14) {
        expiredCount++;
        if (a.customer?.email) deliverableCount++;
      }
    }

    const lastRun = await prisma.auditLog.findFirst({
      where: { action: 'AUTO_SUBSCRIPTION_REMINDERS_RUN' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });

    return NextResponse.json({
      expiringSoonCount,
      expiredCount,
      dueCount: expiringSoonCount + expiredCount,
      deliverableCount,
      lastAutoRunAt: lastRun?.createdAt || null,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const isAuto = Boolean(body?.auto);
    const force = Boolean(body?.force);

    // En mode auto (au démarrage de l'appli), vérifier si un passage a déjà eu lieu dans les 12 dernières heures
    if (isAuto) {
      const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
      const recentAuto = await prisma.auditLog.findFirst({
        where: {
          action: 'AUTO_SUBSCRIPTION_REMINDERS_RUN',
          userId: user.id,
          createdAt: { gte: twelveHoursAgo },
        },
      });
      if (recentAuto) {
        return NextResponse.json({
          skipped: true,
          reason: 'Rappels automatiques déjà vérifiés récemment.',
          checked: 0,
          sentCount: 0,
        });
      }
    }

    const result = await runSubscriptionReminders({
      user,
      throttleHours: force ? 0 : 20,
      includeExpiredDays: 14,
      isAuto,
    });

    if (isAuto || result.sentCount > 0) {
      await recordAuditLog({
        action: isAuto ? 'AUTO_SUBSCRIPTION_REMINDERS_RUN' : 'MANUAL_SUBSCRIPTION_REMINDERS_RUN',
        entity: 'SubscriptionAssignment',
        userId: user.id,
        details: {
          checked: result.checked,
          sentCount: result.sentCount,
          skippedNoEmail: result.skippedNoEmail,
          skippedAlreadyReminded: result.skippedAlreadyReminded,
        },
      });
    }

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
