import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, getUserScopeFilter } from '@/lib/auth';
import { createSubscriptionAssignmentTx } from '@/lib/subscriptions';
import { sendSubscriptionCreatedEmail } from '@/lib/notifications-mailer';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const scope = getUserScopeFilter(user);

    const customers = await prisma.customer.findMany({
      where: scope,
      include: {
        subscriptions: {
          include: {
            digitalService: true,
            account: { include: { service: true } },
          },
          orderBy: { endDate: 'desc' },
        },
        _count: {
          select: { sales: true, subscriptions: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(customers);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const { name, phone, email, address, taxId, notes, subscription } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'Le nom du client est requis' }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const created = await tx.customer.create({
        data: {
          userId: user?.id || null,
          name: String(name).trim(),
          phone: phone ? String(phone).trim() : null,
          email: email ? String(email).trim() : null,
          address: address ? String(address).trim() : null,
          taxId: taxId ? String(taxId).trim() : null,
          notes: notes ? String(notes).trim() : null,
        },
      });

      let createdSub: any = null;
      if (
        subscription &&
        (subscription.serviceId || (subscription.customServiceName && String(subscription.customServiceName).trim()))
      ) {
        createdSub = await createSubscriptionAssignmentTx(tx, {
          userId: user?.id || null,
          customerId: created.id,
          serviceId: subscription.serviceId || null,
          customServiceName: subscription.customServiceName || null,
          useCurrentDate: Boolean(subscription.useCurrentDate),
          startDate: subscription.startDate || null,
          endDate: subscription.endDate || null,
          durationMonths: subscription.durationMonths || 1,
          sellingPrice: subscription.sellingPrice,
          accountIdentifier: subscription.accountIdentifier || null,
          profileName: subscription.profileName || null,
          password: subscription.password || null,
          notes: subscription.notes || null,
          recordFinance: subscription.recordFinance !== false,
          paymentStatus: subscription.paymentStatus || 'PAID',
          paymentMethod: subscription.paymentMethod || 'MOBILE_MONEY',
        });
      }

      const fullCustomer = await tx.customer.findUnique({
        where: { id: created.id },
        include: {
          subscriptions: {
            include: {
              digitalService: true,
              account: { include: { service: true } },
            },
            orderBy: { endDate: 'desc' },
          },
          _count: {
            select: { sales: true, subscriptions: true },
          },
        },
      });

      return { fullCustomer, createdSub };
    });

    if (result.createdSub && result.fullCustomer?.email) {
      void sendSubscriptionCreatedEmail({
        actorUser: user ? { id: user.id, name: user.name, email: user.email, role: user.role } : null,
        customer: result.fullCustomer,
        subscription: result.createdSub,
        isRenewal: false,
      }).catch(() => {});
    }

    return NextResponse.json(result.fullCustomer, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
