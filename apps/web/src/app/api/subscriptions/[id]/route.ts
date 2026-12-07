import { NextResponse } from 'next/server';
import { addMonths } from 'date-fns';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';
import { computeSubscriptionStatus, recordSubscriptionFinanceTx } from '@/lib/subscriptions';
import { sendSubscriptionCreatedEmail } from '@/lib/notifications-mailer';

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const existing = await prisma.subscriptionAssignment.findUnique({
      where: { id: params.id },
      include: { customer: true, digitalService: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Abonnement introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && existing.customer?.userId && existing.customer.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    const body = await req.json();

    let nextStart = body.startDate ? new Date(body.startDate) : existing.startDate;
    let nextEnd = body.endDate ? new Date(body.endDate) : existing.endDate;
    let nextDuration = body.durationMonths ? Number(body.durationMonths) : existing.durationMonths;
    let nextStatus = body.status ?? existing.status;

    if (body.renewMonths) {
      const months = Math.max(1, Number(body.renewMonths));
      const baseDate = new Date(existing.endDate) > new Date() ? new Date(existing.endDate) : new Date();
      nextEnd = addMonths(baseDate, months);
      nextDuration = existing.durationMonths + months;
      nextStatus = 'ACTIVE';
    } else if (body.status !== 'CANCELLED') {
      nextStatus = computeSubscriptionStatus(nextEnd).status;
    }

    let nextServiceId = body.digitalServiceId !== undefined ? body.digitalServiceId : existing.digitalServiceId;
    let nextServiceName = body.serviceName !== undefined ? body.serviceName : existing.serviceName;
    if (body.digitalServiceId && body.digitalServiceId !== existing.digitalServiceId) {
      const svc = await prisma.digitalService.findUnique({ where: { id: body.digitalServiceId } });
      if (svc) {
        nextServiceId = svc.id;
        nextServiceName = svc.name;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.subscriptionAssignment.update({
        where: { id: params.id },
        data: {
          startDate: nextStart,
          endDate: nextEnd,
          durationMonths: nextDuration,
          status: nextStatus,
          digitalServiceId: nextServiceId,
          serviceName: nextServiceName,
          ...(body.sellingPrice !== undefined ? { sellingPrice: Number(body.sellingPrice) || 0 } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
        include: {
          customer: true,
          digitalService: true,
          account: { include: { service: true } },
        },
      });

      if (body.renewMonths && body.recordFinance !== false) {
        const renewalAmount = Number(saved.sellingPrice || 0);
        if (renewalAmount > 0) {
          await recordSubscriptionFinanceTx(tx, {
            userId: user.id,
            customerId: saved.customerId,
            subscriptionId: saved.id,
            digitalServiceId: saved.digitalServiceId,
            serviceName: saved.serviceName || saved.digitalService?.name || 'Abonnement',
            amount: renewalAmount,
            paymentStatus: body.paymentStatus || 'PAID',
            paymentMethod: body.paymentMethod || 'MOBILE_MONEY',
            isRenewal: true,
          });
        }
      }

      return saved;
    });

    const computed = computeSubscriptionStatus(updated.endDate, updated.status);

    const endChanged =
      Boolean(body.renewMonths) ||
      (body.endDate && new Date(body.endDate).getTime() !== existing.endDate.getTime());
    if (endChanged && updated.status !== 'CANCELLED' && updated.customer?.email) {
      void sendSubscriptionCreatedEmail({
        actorUser: user,
        customer: updated.customer,
        subscription: updated,
        isRenewal: true,
      }).catch(() => {});
    }

    return NextResponse.json({
      ...updated,
      computedStatus: computed.status,
      daysRemaining: computed.daysRemaining,
      resolvedServiceName:
        updated.serviceName || updated.digitalService?.name || updated.account?.service?.name || 'Service numérique',
    });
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

    const existing = await prisma.subscriptionAssignment.findUnique({
      where: { id: params.id },
      include: { customer: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Abonnement introuvable' }, { status: 404 });
    }
    if (!isDemoAccount(user.email) && existing.customer?.userId && existing.customer.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    await prisma.$transaction(async (tx) => {
      const linkedSales = await tx.sale.findMany({
        where: { subscriptionId: existing.id },
        include: { creditNotes: true, refunds: true },
      });

      const deletableSaleIds = linkedSales
        .filter((s) => s.creditNotes.length === 0 && s.refunds.length === 0)
        .map((s) => s.id);

      if (deletableSaleIds.length > 0) {
        await tx.payment.deleteMany({ where: { saleId: { in: deletableSaleIds } } });
        await tx.saleItem.deleteMany({ where: { saleId: { in: deletableSaleIds } } });
        await tx.sale.deleteMany({ where: { id: { in: deletableSaleIds } } });
      }

      await tx.subscriptionAssignment.delete({ where: { id: params.id } });

      if (existing.accountId) {
        const remainingForAcc = await tx.subscriptionAssignment.count({
          where: { accountId: existing.accountId },
        });
        if (remainingForAcc === 0) {
          await tx.digitalAccount.delete({ where: { id: existing.accountId } }).catch(() => {});
        }
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
