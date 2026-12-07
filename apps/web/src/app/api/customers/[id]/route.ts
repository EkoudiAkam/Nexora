import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';
import { createSubscriptionAssignmentTx } from '@/lib/subscriptions';
import { sendSubscriptionCreatedEmail } from '@/lib/notifications-mailer';

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const existing = await prisma.customer.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: 'Client introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && existing.userId && existing.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    const body = await req.json();
    const { name, phone, email, address, notes, subscription } = body;

    const result = await prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: params.id },
        data: {
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(phone !== undefined ? { phone: phone ? String(phone).trim() : null } : {}),
          ...(email !== undefined ? { email: email ? String(email).trim() : null } : {}),
          ...(address !== undefined ? { address: address ? String(address).trim() : null } : {}),
          ...(notes !== undefined ? { notes: notes ? String(notes).trim() : null } : {}),
        },
      });

      let createdSub: any = null;
      if (
        subscription &&
        (subscription.serviceId || (subscription.customServiceName && String(subscription.customServiceName).trim()))
      ) {
        createdSub = await createSubscriptionAssignmentTx(tx, {
          userId: user.id,
          customerId: params.id,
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
        where: { id: params.id },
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
        actorUser: user,
        customer: result.fullCustomer,
        subscription: result.createdSub,
        isRenewal: false,
      }).catch(() => {});
    }

    return NextResponse.json(result.fullCustomer);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const existing = await prisma.customer.findUnique({
      where: { id: params.id },
      include: {
        sales: {
          select: { id: true, subscriptionId: true },
        },
        _count: { select: { quotes: true, creditNotes: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Client introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && existing.userId && existing.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    const manualSalesCount = existing.sales.filter((s) => !s.subscriptionId).length;
    if (manualSalesCount > 0 || existing._count.quotes > 0 || existing._count.creditNotes > 0) {
      return NextResponse.json(
        {
          error:
            'Impossible de supprimer ce client car des factures manuelles, devis ou avoirs y sont rattachés (conservation comptable).',
        },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      const subSaleIds = existing.sales.map((s) => s.id);
      if (subSaleIds.length > 0) {
        await tx.payment.deleteMany({ where: { saleId: { in: subSaleIds } } });
        await tx.saleItem.deleteMany({ where: { saleId: { in: subSaleIds } } });
        await tx.sale.deleteMany({ where: { id: { in: subSaleIds } } });
      }
      await tx.subscriptionAssignment.deleteMany({ where: { customerId: params.id } });
      await tx.customer.delete({ where: { id: params.id } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
