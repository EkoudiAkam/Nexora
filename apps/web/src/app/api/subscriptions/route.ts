import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';
import { computeSubscriptionStatus, createSubscriptionAssignmentTx } from '@/lib/subscriptions';
import { sendSubscriptionCreatedEmail } from '@/lib/notifications-mailer';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const isDemo = isDemoAccount(user?.email);

    const assignments = await prisma.subscriptionAssignment.findMany({
      where: isDemo ? undefined : { customer: { userId: user?.id } },
      include: {
        customer: true,
        digitalService: true,
        account: {
          include: { service: true },
        },
      },
      orderBy: [{ endDate: 'asc' }, { createdAt: 'desc' }],
    });

    const enriched = assignments.map((item) => {
      const { status, daysRemaining } = computeSubscriptionStatus(item.endDate, item.status);
      return {
        ...item,
        computedStatus: status,
        daysRemaining,
        resolvedServiceName:
          item.serviceName || item.digitalService?.name || item.account?.service?.name || 'Service numérique',
      };
    });

    return NextResponse.json(enriched);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const body = await req.json();
    const {
      customerId,
      serviceId,
      customServiceName,
      useCurrentDate,
      startDate,
      endDate,
      durationMonths,
      sellingPrice,
      accountIdentifier,
      profileName,
      password,
      notes,
      autoRenew,
      recordFinance,
      paymentStatus,
      paymentMethod,
    } = body;

    if (!customerId) {
      return NextResponse.json({ error: 'Veuillez sélectionner un client' }, { status: 400 });
    }

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      return NextResponse.json({ error: 'Client introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && customer.userId && customer.userId !== user.id) {
      return NextResponse.json({ error: 'Accès refusé sur ce client' }, { status: 403 });
    }

    const created = await prisma.$transaction(async (tx) => {
      return await createSubscriptionAssignmentTx(tx, {
        userId: user.id,
        customerId,
        serviceId,
        customServiceName,
        useCurrentDate,
        startDate,
        endDate,
        durationMonths,
        sellingPrice,
        accountIdentifier,
        profileName,
        password,
        notes,
        autoRenew,
        recordFinance: recordFinance !== false,
        paymentStatus: paymentStatus || 'PAID',
        paymentMethod: paymentMethod || 'MOBILE_MONEY',
      });
    });

    if (created.customer?.email) {
      void sendSubscriptionCreatedEmail({
        actorUser: user,
        customer: created.customer,
        subscription: created,
        isRenewal: false,
      }).catch(() => {});
    }

    const { status, daysRemaining } = computeSubscriptionStatus(created.endDate, created.status);
    return NextResponse.json(
      {
        ...created,
        computedStatus: status,
        daysRemaining,
        resolvedServiceName:
          created.serviceName || created.digitalService?.name || created.account?.service?.name || 'Service numérique',
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
