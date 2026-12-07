import { addMonths, differenceInCalendarDays } from 'date-fns';
import crypto from 'crypto';
import { encryptSecret } from '@/lib/crypto';
import type { Prisma } from '@prisma/client';

export type ComputedSubStatus = 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'CANCELLED';

export function computeSubscriptionStatus(
  endDate: Date | string,
  currentStatus?: string | null
): { status: ComputedSubStatus; daysRemaining: number } {
  const end = new Date(endDate);
  const now = new Date();
  const daysRemaining = differenceInCalendarDays(end, now);

  if (currentStatus === 'CANCELLED') {
    return { status: 'CANCELLED', daysRemaining };
  }
  if (daysRemaining < 0) {
    return { status: 'EXPIRED', daysRemaining };
  }
  if (daysRemaining <= 7) {
    return { status: 'EXPIRING_SOON', daysRemaining };
  }
  return { status: 'ACTIVE', daysRemaining };
}

export function resolveSubscriptionDates(input: {
  useCurrentDate?: boolean;
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  durationMonths?: number | null;
}): { startDate: Date; endDate: Date; durationMonths: number; status: ComputedSubStatus } {
  const startDate =
    input.useCurrentDate || !input.startDate ? new Date() : new Date(input.startDate);

  let durationMonths = Number(input.durationMonths) || 1;
  let endDate: Date;

  if (input.endDate) {
    endDate = new Date(input.endDate);
    const diffDays = Math.max(1, differenceInCalendarDays(endDate, startDate));
    durationMonths = Math.max(1, Math.round(diffDays / 30));
  } else {
    endDate = addMonths(startDate, durationMonths);
  }

  const { status } = computeSubscriptionStatus(endDate);
  return { startDate, endDate, durationMonths, status };
}

export async function recordSubscriptionFinanceTx(
  tx: Prisma.TransactionClient,
  opts: {
    userId?: string | null;
    customerId: string;
    subscriptionId?: string | null;
    digitalServiceId?: string | null;
    serviceName: string;
    amount: number;
    paymentStatus?: 'PAID' | 'PENDING';
    paymentMethod?: string;
    paymentDate?: Date | null;
    isRenewal?: boolean;
  }
) {
  const amount = Number(opts.amount) || 0;
  if (amount <= 0) return null;

  const resolvedUserId =
    opts.userId || (await tx.user.findFirst({ select: { id: true } }))?.id;
  if (!resolvedUserId) return null;

  const year = new Date().getFullYear();
  const suffix = `${String(Date.now()).slice(-5)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const isPaid = opts.paymentStatus !== 'PENDING';
  const method = opts.paymentMethod || 'MOBILE_MONEY';
  const labelPrefix = opts.isRenewal ? 'Renouvellement' : 'Abonnement';
  const now = new Date();
  const effectiveDate =
    opts.paymentDate && !Number.isNaN(opts.paymentDate.getTime()) && opts.paymentDate <= now
      ? opts.paymentDate
      : now;

  const sale = await tx.sale.create({
    data: {
      reference: `VTE-${year}-${suffix}`,
      invoiceNumber: `FAC-${year}-${suffix}`,
      customerId: opts.customerId,
      userId: resolvedUserId,
      subscriptionId: opts.subscriptionId || null,
      subtotalHT: amount,
      taxAmount: 0,
      discountAmount: 0,
      totalTTC: amount,
      paidAmount: isPaid ? amount : 0,
      remainingBalance: isPaid ? 0 : amount,
      status: isPaid ? 'PAYEE' : 'CONFIRMEE',
      notes: `${labelPrefix} ${opts.serviceName}`,
      createdAt: effectiveDate,
      items: {
        create: {
          digitalServiceId: opts.digitalServiceId || null,
          productName: `${labelPrefix} ${opts.serviceName}`,
          quantity: 1,
          unitPrice: amount,
          taxRate: 0,
          totalHT: amount,
          totalTTC: amount,
        },
      },
    },
  });

  if (isPaid) {
    await tx.payment.create({
      data: {
        reference: `OP-${suffix}`,
        saleId: sale.id,
        amount,
        method,
        notes: `${labelPrefix} ${opts.serviceName}`,
        userId: resolvedUserId,
        paidAt: effectiveDate,
        createdAt: effectiveDate,
      },
    });
  }

  return sale;
}

export interface CreateSubscriptionPayload {
  userId?: string | null;
  customerId: string;
  serviceId?: string | null;
  customServiceName?: string | null;
  useCurrentDate?: boolean;
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  durationMonths?: number | null;
  sellingPrice?: number | null;
  accountIdentifier?: string | null;
  profileName?: string | null;
  password?: string | null;
  notes?: string | null;
  autoRenew?: boolean;
  recordFinance?: boolean;
  paymentStatus?: 'PAID' | 'PENDING';
  paymentMethod?: string;
}

export async function createSubscriptionAssignmentTx(
  tx: Prisma.TransactionClient,
  payload: CreateSubscriptionPayload
) {
  let service = payload.serviceId
    ? await tx.digitalService.findUnique({ where: { id: payload.serviceId } })
    : null;

  const cleanCustomName = payload.customServiceName?.trim();
  if (!service && cleanCustomName) {
    service = await tx.digitalService.findFirst({
      where: {
        name: cleanCustomName,
        OR: [{ userId: payload.userId || null }, { userId: null }],
      },
    });
    if (!service) {
      service = await tx.digitalService.create({
        data: {
          userId: payload.userId || null,
          name: cleanCustomName,
          category: 'Abonnement personnalisé',
          defaultPrice: Number(payload.sellingPrice) || 0,
          defaultDurationMonths: Number(payload.durationMonths) || 1,
          active: true,
        },
      });
    }
  }

  if (!service && !cleanCustomName) {
    throw new Error("Veuillez sélectionner un type d'abonnement ou saisir un nom de service.");
  }

  const resolvedDuration =
    Number(payload.durationMonths) ||
    Number(service?.defaultDurationMonths) ||
    1;

  const { startDate, endDate, durationMonths, status } = resolveSubscriptionDates({
    useCurrentDate: payload.useCurrentDate,
    startDate: payload.startDate,
    endDate: payload.endDate,
    durationMonths: resolvedDuration,
  });

  const resolvedPrice =
    payload.sellingPrice !== undefined && payload.sellingPrice !== null && String(payload.sellingPrice) !== ''
      ? Number(payload.sellingPrice)
      : Number(service?.defaultPrice || 0);

  let accountId: string | null = null;
  if (service && (payload.accountIdentifier?.trim() || payload.password?.trim())) {
    const acc = await tx.digitalAccount.create({
      data: {
        serviceId: service.id,
        profileName: payload.profileName?.trim() || 'Accès client',
        accountIdentifier: payload.accountIdentifier?.trim() || 'compte@client.local',
        encryptedCredentials: encryptSecret(
          JSON.stringify({
            password: payload.password?.trim() || 'Non défini',
            profilePin: '',
          })
        ),
        encryptionVersion: 'AES-256-GCM-v1',
        isAssigned: true,
      },
    });
    accountId = acc.id;
  }

  const resolvedServiceName = service?.name || cleanCustomName || 'Abonnement';
  const assignment = await tx.subscriptionAssignment.create({
    data: {
      userId: payload.userId || null,
      customerId: payload.customerId,
      accountId,
      digitalServiceId: service?.id || null,
      serviceName: resolvedServiceName,
      startDate,
      endDate,
      durationMonths,
      sellingPrice: resolvedPrice,
      status,
      autoRenew: Boolean(payload.autoRenew),
      notes: payload.notes?.trim() || null,
    },
    include: {
      customer: true,
      digitalService: true,
      account: { include: { service: true } },
    },
  });

  if (payload.recordFinance !== false && resolvedPrice > 0) {
    await recordSubscriptionFinanceTx(tx, {
      userId: payload.userId,
      customerId: payload.customerId,
      subscriptionId: assignment.id,
      digitalServiceId: service?.id || null,
      serviceName: resolvedServiceName,
      amount: resolvedPrice,
      paymentStatus: payload.paymentStatus || 'PAID',
      paymentMethod: payload.paymentMethod || 'MOBILE_MONEY',
      paymentDate: startDate,
      isRenewal: false,
    });
  }

  return assignment;
}
