import { redirect } from 'next/navigation';
import { getCurrentUser, getUserScopeFilter } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { DocumentsClient } from './documents-client';

export const dynamic = 'force-dynamic';

export default async function DocumentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const scope = getUserScopeFilter(user);

  const [sales, quotes, customers] = await Promise.all([
    prisma.sale.findMany({
      where: scope,
      include: { customer: true, items: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.quote.findMany({
      where: scope,
      include: { customer: true, items: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.customer.findMany({
      where: scope,
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  const docs = [
    ...sales.map((s) => ({
      id: s.id,
      ref: s.invoiceNumber || s.reference,
      type: 'FACTURE',
      client: s.customer.name,
      customerEmail: s.customer.email || '',
      date: s.createdAt.toISOString(),
      amount: Number(s.totalTTC),
      status: s.status,
      convertedSaleId: null as string | null,
    })),
    ...quotes.map((q) => ({
      id: q.id,
      ref: q.reference,
      type: 'DEVIS',
      client: q.customer.name,
      customerEmail: q.customer.email || '',
      date: q.createdAt.toISOString(),
      amount: Number(q.totalTTC),
      status: q.status,
      convertedSaleId: q.convertedSaleId,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return <DocumentsClient initialDocs={docs} customers={customers} />;
}
