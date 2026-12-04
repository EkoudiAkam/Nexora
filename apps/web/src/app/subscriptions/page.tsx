import { redirect } from 'next/navigation';
import { getCurrentUser, isDemoAccount, getCompanySettingsForUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { SubscriptionsClient } from './subscriptions-client';

export const dynamic = 'force-dynamic';

export default async function SubscriptionsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const isDemo = isDemoAccount(user.email);

  const [assignments, company] = await Promise.all([
    prisma.subscriptionAssignment.findMany({
      where: isDemo ? undefined : { customer: { userId: user.id } },
      include: {
        customer: true,
        account: {
          include: { service: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    getCompanySettingsForUser(user),
  ]);

  const serializedAssignments = assignments.map((a) => ({
    id: a.id,
    startDate: a.startDate.toISOString(),
    endDate: a.endDate.toISOString(),
    sellingPrice: Number(a.sellingPrice),
    status: a.status,
    customer: a.customer ? { name: a.customer.name, email: a.customer.email } : undefined,
    account: a.account
      ? {
          id: a.account.id,
          accountIdentifier: a.account.accountIdentifier,
          profileName: a.account.profileName,
          service: a.account.service
            ? {
                name: a.account.service.name,
                category: a.account.service.category,
              }
            : undefined,
        }
      : undefined,
  }));

  return (
    <SubscriptionsClient
      initialAssignments={serializedAssignments}
      businessType={company?.businessType}
      businessName={company?.businessName}
    />
  );
}
