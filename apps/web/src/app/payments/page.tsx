import { redirect } from 'next/navigation';
import { getCurrentUser, getUserScopeFilter } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { PaymentsClient } from './payments-client';

export const dynamic = 'force-dynamic';

export default async function PaymentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const scope = getUserScopeFilter(user);

  const [payments, expenses] = await Promise.all([
    prisma.payment.findMany({
      where: scope,
      include: {
        sale: { include: { customer: true } },
        user: true,
      },
      orderBy: { paidAt: 'desc' },
    }),
    prisma.expense.findMany({
      where: scope,
      include: {
        supplier: true,
        user: true,
      },
      orderBy: { expenseDate: 'desc' },
    }),
  ]);

  return (
    <PaymentsClient
      initialPayments={JSON.parse(JSON.stringify(payments))}
      initialExpenses={JSON.parse(JSON.stringify(expenses))}
    />
  );
}
