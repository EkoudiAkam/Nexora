import { redirect } from 'next/navigation';
import { getCurrentUser, getUserScopeFilter, isDemoAccount, getCompanySettingsForUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { computeSubscriptionStatus } from '@/lib/subscriptions';
import { DashboardClient } from './dashboard-client';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const isDemo = isDemoAccount(user.email);
  const userScope = getUserScopeFilter(user);

  const [
    sales,
    payments,
    expenses,
    allSubscriptions,
    digitalServices,
    recentCustomers,
    products,
    quotes,
    settings,
  ] = await Promise.all([
    prisma.sale.findMany({
      where: userScope,
      include: { customer: true, items: true },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.payment.findMany({
      where: userScope,
    }),
    prisma.expense.findMany({
      where: userScope,
    }),
    prisma.subscriptionAssignment.findMany({
      where: isDemo ? undefined : { customer: { userId: user.id } },
      include: {
        customer: true,
        digitalService: true,
        account: { include: { service: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
    }),
    prisma.digitalService.findMany({
      where: isDemo
        ? { active: true }
        : { active: true, OR: [{ userId: user.id }, { userId: null }] },
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    }),
    prisma.customer.findMany({
      where: userScope,
      include: {
        subscriptions: {
          include: {
            digitalService: true,
            account: { include: { service: true } },
          },
          orderBy: { endDate: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
    prisma.product.findMany({
      where: { ...userScope, active: true },
      orderBy: { name: 'asc' },
    }),
    prisma.quote.findMany({
      where: userScope,
      include: { customer: true },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    getCompanySettingsForUser(user),
  ]);

  const allSales = await prisma.sale.findMany({
    where: userScope,
    include: { items: true },
  });
  const revenue = allSales.reduce((acc, s) => acc + Number(s.totalTTC), 0);
  const receipts = payments.reduce((acc, p) => acc + Number(p.amount), 0);
  const outstandingDebts = allSales.reduce((acc, s) => acc + Number(s.remainingBalance), 0);
  const totalExpenses = expenses.reduce((acc, e) => acc + Number(e.amount), 0);

  const kpis = {
    revenue,
    receipts,
    outstandingDebts,
    expenses: totalExpenses,
    salesCount: allSales.length,
  };

  // Calcul des 6 derniers mois
  const now = new Date();
  const chartData = [];
  for (let i = 5; i >= 0; i--) {
    const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const m = targetDate.getMonth();
    const y = targetDate.getFullYear();
    const rawLabel = targetDate.toLocaleDateString('fr-FR', { month: 'short' });
    const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1).replace('.', '');

    const monthlySales = allSales.filter((s) => {
      const d = new Date(s.createdAt);
      return d.getMonth() === m && d.getFullYear() === y && s.status !== 'ANNULEE';
    });
    const monthlyPayments = payments.filter((p) => {
      const d = new Date(p.createdAt);
      return d.getMonth() === m && d.getFullYear() === y;
    });

    const ca = monthlySales.reduce((acc, s) => acc + Number(s.totalTTC), 0);
    const encaissement = monthlyPayments.reduce((acc, p) => acc + Number(p.amount), 0);

    chartData.push({
      mois: label,
      ca,
      encaissement,
    });
  }

  // Statistiques détaillées par type d'abonnement / service (Netflix, Prime, Starlink, Canva...)
  type ServiceStatBucket = {
    id: string;
    name: string;
    category: string;
    defaultPrice: number;
    totalCount: number;
    activeCount: number;
    expiringSoonCount: number;
    expiredCount: number;
    revenue: number;
  };

  const serviceStatsMap = new Map<string, ServiceStatBucket>();
  for (const svc of digitalServices) {
    serviceStatsMap.set(svc.id, {
      id: svc.id,
      name: svc.name,
      category: svc.category,
      defaultPrice: Number(svc.defaultPrice),
      totalCount: 0,
      activeCount: 0,
      expiringSoonCount: 0,
      expiredCount: 0,
      revenue: 0,
    });
  }

  let activeCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let totalRecurringRevenue = 0;

  const serializedSubscriptions = allSubscriptions.map((sub) => {
    const computed = computeSubscriptionStatus(sub.endDate, sub.status);
    const resolvedName =
      sub.serviceName || sub.digitalService?.name || sub.account?.service?.name || 'Service Numérique';
    const price = Number(sub.sellingPrice || 0);

    if (computed.status !== 'CANCELLED') {
      totalRecurringRevenue += price;
      if (computed.status === 'ACTIVE') activeCount++;
      else if (computed.status === 'EXPIRING_SOON') expiringSoonCount++;
      else if (computed.status === 'EXPIRED') expiredCount++;

      const svcId = sub.digitalServiceId || sub.account?.serviceId;
      let bucket = svcId ? serviceStatsMap.get(svcId) : undefined;
      if (!bucket) {
        for (const existing of Array.from(serviceStatsMap.values())) {
          if (existing.name.toLowerCase() === resolvedName.toLowerCase()) {
            bucket = existing;
            break;
          }
        }
      }
      if (!bucket) {
        const key = svcId || `custom:${resolvedName.toLowerCase()}`;
        bucket = {
          id: key,
          name: resolvedName,
          category: sub.digitalService?.category || 'Abonnement',
          defaultPrice: price,
          totalCount: 0,
          activeCount: 0,
          expiringSoonCount: 0,
          expiredCount: 0,
          revenue: 0,
        };
        serviceStatsMap.set(key, bucket);
      }

      bucket.totalCount += 1;
      bucket.revenue += price;
      if (computed.status === 'ACTIVE') bucket.activeCount += 1;
      else if (computed.status === 'EXPIRING_SOON') bucket.expiringSoonCount += 1;
      else if (computed.status === 'EXPIRED') bucket.expiredCount += 1;
    }

    return {
      id: sub.id,
      customerId: sub.customerId,
      customerName: sub.customer?.name || 'Client',
      customerPhone: sub.customer?.phone || null,
      customerEmail: sub.customer?.email || null,
      resolvedServiceName: resolvedName,
      startDate: sub.startDate.toISOString(),
      endDate: sub.endDate.toISOString(),
      sellingPrice: price,
      status: sub.status,
      computedStatus: computed.status,
      daysRemaining: computed.daysRemaining,
    };
  });

  const serviceStats = Array.from(serviceStatsMap.values()).sort(
    (a, b) => b.totalCount - a.totalCount || b.revenue - a.revenue || a.name.localeCompare(b.name)
  );

  // Clients récents avec tous leurs abonnements et expirations
  const recentClientSubs = recentCustomers.map((c) => {
    const subsList = c.subscriptions.map((sub) => {
      const subComp = computeSubscriptionStatus(sub.endDate, sub.status);
      const subResolvedName =
        sub.serviceName ||
        sub.digitalService?.name ||
        sub.account?.service?.name ||
        'Abonnement';
      return {
        id: sub.id,
        serviceName: subResolvedName,
        startDate: sub.startDate.toISOString(),
        endDate: sub.endDate.toISOString(),
        computedStatus: subComp.status,
        daysRemaining: subComp.daysRemaining,
        sellingPrice: Number(sub.sellingPrice || 0),
      };
    });

    const latestSub = c.subscriptions[0];
    if (!latestSub) {
      return {
        customerId: c.id,
        customerName: c.name,
        customerPhone: c.phone || null,
        customerEmail: c.email || null,
        hasSubscription: false,
        serviceName: null,
        startDate: null,
        endDate: null,
        computedStatus: null,
        daysRemaining: null,
        sellingPrice: 0,
        subscriptions: subsList,
      };
    }
    const computed = computeSubscriptionStatus(latestSub.endDate, latestSub.status);
    const resolvedName =
      latestSub.serviceName ||
      latestSub.digitalService?.name ||
      latestSub.account?.service?.name ||
      'Abonnement';

    const totalSubAmount = subsList
      .filter((s) => s.computedStatus !== 'CANCELLED')
      .reduce((acc, s) => acc + s.sellingPrice, 0);

    return {
      customerId: c.id,
      customerName: c.name,
      customerPhone: c.phone || null,
      customerEmail: c.email || null,
      hasSubscription: true,
      serviceName: resolvedName,
      startDate: latestSub.startDate.toISOString(),
      endDate: latestSub.endDate.toISOString(),
      computedStatus: computed.status,
      daysRemaining: computed.daysRemaining,
      sellingPrice: totalSubAmount,
      subscriptions: subsList,
    };
  });

  const subSummary = {
    totalSubscriptions: serializedSubscriptions.filter((s) => s.computedStatus !== 'CANCELLED').length,
    activeCount,
    expiringSoonCount,
    expiredCount,
    totalRecurringRevenue,
    servicesCatalogCount: serviceStats.length,
  };

  return (
    <DashboardClient
      userName={user.name}
      isDemo={isDemo}
      kpis={kpis}
      chartData={chartData}
      sales={JSON.parse(JSON.stringify(sales))}
      subscriptions={serializedSubscriptions}
      serviceStats={serviceStats}
      subSummary={subSummary}
      recentClientSubs={recentClientSubs}
      products={JSON.parse(JSON.stringify(products))}
      quotes={JSON.parse(JSON.stringify(quotes))}
      businessType={settings?.businessType || 'HYBRID'}
      companyName={settings?.businessName}
      enableInventory={settings?.enableInventory ?? true}
      enableDigitalSubs={settings?.enableDigitalSubs ?? true}
      enablePurchases={settings?.enablePurchases ?? true}
      enableQuotes={settings?.enableQuotes ?? true}
    />
  );
}
