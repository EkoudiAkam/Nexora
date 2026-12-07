import { redirect } from 'next/navigation';
import { getCurrentUser, getUserScopeFilter } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { PurchasesClient } from './purchases-client';

export const dynamic = 'force-dynamic';

export default async function PurchasesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const scope = getUserScopeFilter(user);

  const [suppliers, purchases, products] = await Promise.all([
    prisma.supplier.findMany({
      where: scope,
      orderBy: { name: 'asc' },
    }),
    prisma.purchaseOrder.findMany({
      where: scope,
      include: {
        supplier: true,
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.product.findMany({
      where: { ...scope, active: true },
      select: { id: true, name: true, sku: true, purchasePrice: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  return (
    <PurchasesClient
      initialSuppliers={JSON.parse(JSON.stringify(suppliers))}
      initialPurchases={JSON.parse(JSON.stringify(purchases))}
      products={JSON.parse(JSON.stringify(products))}
    />
  );
}
