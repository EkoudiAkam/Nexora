import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ results: [] }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    if (q.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const isDemo = isDemoAccount(user.email);
    const userScope = isDemo ? undefined : { userId: user.id };
    const subScope = isDemo ? undefined : { customer: { userId: user.id } };

    const [customers, products, sales, quotes, subscriptions] = await Promise.all([
      prisma.customer.findMany({
        where: {
          ...userScope,
          OR: [
            { name: { contains: q } },
            { email: { contains: q } },
            { phone: { contains: q } },
          ],
        },
        take: 4,
      }),
      prisma.product.findMany({
        where: {
          ...userScope,
          active: true,
          OR: [
            { name: { contains: q } },
            { sku: { contains: q } },
            { category: { contains: q } },
          ],
        },
        take: 4,
      }),
      prisma.sale.findMany({
        where: {
          ...userScope,
          OR: [
            { reference: { contains: q } },
            { invoiceNumber: { contains: q } },
            { customer: { name: { contains: q } } },
          ],
        },
        include: { customer: true },
        take: 4,
      }),
      prisma.quote.findMany({
        where: {
          ...userScope,
          OR: [
            { reference: { contains: q } },
            { customer: { name: { contains: q } } },
          ],
        },
        include: { customer: true },
        take: 4,
      }),
      prisma.subscriptionAssignment.findMany({
        where: {
          ...subScope,
          OR: [
            { serviceName: { contains: q } },
            { customer: { name: { contains: q } } },
            { digitalService: { name: { contains: q } } },
          ],
        },
        include: { customer: true, digitalService: true },
        take: 4,
      }),
    ]);

    const results = [
      ...customers.map((c) => ({
        id: c.id,
        type: 'CLIENT' as const,
        title: c.name,
        subtitle: c.phone || c.email || 'Fiche client',
        href: `/clients?q=${encodeURIComponent(c.name)}`,
      })),
      ...products.map((p) => ({
        id: p.id,
        type: 'PRODUIT' as const,
        title: p.name,
        subtitle: `${p.sku} · Stock: ${Number(p.stockQuantity)} ${p.unit}`,
        href: `/inventory?q=${encodeURIComponent(p.name)}`,
      })),
      ...sales.map((s) => ({
        id: s.id,
        type: 'VENTE' as const,
        title: s.invoiceNumber || s.reference,
        subtitle: `${s.customer?.name || 'Client'} · ${Number(s.totalTTC).toLocaleString('fr-FR')} FCFA`,
        href: `/sales?q=${encodeURIComponent(s.invoiceNumber || s.reference)}`,
      })),
      ...quotes.map((qt) => ({
        id: qt.id,
        type: 'DEVIS' as const,
        title: qt.reference,
        subtitle: `${qt.customer?.name || 'Client'} · Devis (${qt.status})`,
        href: `/documents?q=${encodeURIComponent(qt.reference)}`,
      })),
      ...subscriptions.map((sub) => ({
        id: sub.id,
        type: 'ABONNEMENT' as const,
        title: sub.serviceName || sub.digitalService?.name || 'Abonnement',
        subtitle: `${sub.customer?.name || 'Client'} · Expire le ${new Date(sub.endDate).toLocaleDateString('fr-FR')}`,
        href: `/subscriptions?q=${encodeURIComponent(sub.customer?.name || '')}`,
      })),
    ];

    return NextResponse.json({ results });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
