import { redirect } from 'next/navigation';
import { getCurrentUser, isDemoAccount, getCompanySettingsForUser, getUserScopeFilter } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { computeSubscriptionStatus } from '@/lib/subscriptions';
import { SubscriptionsClient } from './subscriptions-client';

export const dynamic = 'force-dynamic';

export default async function SubscriptionsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const isDemo = isDemoAccount(user.email);
  const scope = getUserScopeFilter(user);

  const [assignments, services, customers, company] = await Promise.all([
    prisma.subscriptionAssignment.findMany({
      where: isDemo ? undefined : { customer: { userId: user.id } },
      include: {
        customer: true,
        digitalService: true,
        account: {
          include: { service: true },
        },
      },
      orderBy: [{ endDate: 'asc' }, { createdAt: 'desc' }],
    }),
    prisma.digitalService.findMany({
      where: isDemo
        ? { active: true }
        : { active: true, OR: [{ userId: user.id }, { userId: null }] },
      include: {
        _count: {
          select: { accounts: true, assignments: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
    }),
    prisma.customer.findMany({
      where: scope,
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
    getCompanySettingsForUser(user),
  ]);

  const serializedAssignments = assignments.map((a) => {
    const computed = computeSubscriptionStatus(a.endDate, a.status);
    return {
      id: a.id,
      customerId: a.customerId,
      digitalServiceId: a.digitalServiceId,
      serviceName: a.serviceName,
      resolvedServiceName:
        a.serviceName || a.digitalService?.name || a.account?.service?.name || 'Service Numérique',
      startDate: a.startDate.toISOString(),
      endDate: a.endDate.toISOString(),
      durationMonths: a.durationMonths,
      sellingPrice: Number(a.sellingPrice),
      status: a.status,
      computedStatus: computed.status,
      daysRemaining: computed.daysRemaining,
      notes: a.notes,
      customer: a.customer ? { id: a.customer.id, name: a.customer.name, email: a.customer.email } : undefined,
      account: a.account
        ? {
            id: a.account.id,
            accountIdentifier: a.account.accountIdentifier,
            profileName: a.account.profileName,
            service: a.account.service
              ? { name: a.account.service.name, category: a.account.service.category }
              : undefined,
          }
        : undefined,
    };
  });

  const serializedServices = services.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    category: s.category,
    defaultPrice: Number(s.defaultPrice),
    defaultDurationMonths: s.defaultDurationMonths,
    active: s.active,
    _count: s._count,
  }));

  return (
    <SubscriptionsClient
      initialAssignments={serializedAssignments}
      initialServices={serializedServices}
      customers={customers}
      businessType={company?.businessType}
      businessName={company?.businessName}
    />
  );
}
