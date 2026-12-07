import { redirect } from 'next/navigation';
import { getCurrentUser, getUserScopeFilter, getCompanySettingsForUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { SalesClient } from './sales-client';

export const dynamic = 'force-dynamic';

export default async function SalesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const scope = getUserScopeFilter(user);

  const [sales, customers, products, company] = await Promise.all([
    prisma.sale.findMany({
      where: scope,
      include: {
        customer: true,
        items: true,
        creditNotes: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.customer.findMany({
      where: scope,
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.product.findMany({
      where: { ...scope, active: true },
      select: { sku: true, name: true, sellingPrice: true },
      orderBy: { name: 'asc' },
    }),
    getCompanySettingsForUser(user),
  ]);

  const formattedProducts = products.map((p) => ({
    sku: p.sku,
    name: p.name,
    price: Number(p.sellingPrice),
  }));

  return (
    <SalesClient
      initialSales={JSON.parse(JSON.stringify(sales))}
      customers={customers}
      products={formattedProducts}
      businessType={company?.businessType || 'HYBRID'}
    />
  );
}
