import { redirect } from 'next/navigation';
import { getCurrentUser, getUserScopeFilter, getCompanySettingsForUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { InventoryClient } from './inventory-client';

export const dynamic = 'force-dynamic';

export default async function InventoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const scope = getUserScopeFilter(user);

  const [products, company] = await Promise.all([
    prisma.product.findMany({
      where: scope,
      orderBy: { name: 'asc' },
    }),
    getCompanySettingsForUser(user),
  ]);

  return <InventoryClient initialProducts={products as any} company={company} />;
}
