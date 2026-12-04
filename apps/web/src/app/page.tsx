import { redirect } from 'next/navigation';
import { getCurrentUser, getUserScopeFilter, isDemoAccount, getCompanySettingsForUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { DashboardClient } from './dashboard-client';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const isDemo = isDemoAccount(user.email);
  const userScope = getUserScopeFilter(user);

  // Requêtes directes PostgreSQL 18 scopées selon l'utilisateur ou le compte démo
  const [sales, payments, expenses, subscriptions, products, quotes, settings] = await Promise.all([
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
      include: { customer: true, account: { include: { service: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.product.findMany({
      where: userScope,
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

  // Calcul dynamique des 6 derniers mois d'activité depuis la base PostgreSQL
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

  return (
    <DashboardClient 
      userName={user.name}
      isDemo={isDemo}
      kpis={kpis}
      chartData={chartData}
      sales={JSON.parse(JSON.stringify(sales))}
      subscriptions={JSON.parse(JSON.stringify(subscriptions))}
      products={JSON.parse(JSON.stringify(products))}
      quotes={JSON.parse(JSON.stringify(quotes))}
      businessType={settings?.businessType || 'HYBRID'}
      companyName={settings?.businessName}
      enableInventory={settings?.enableInventory ?? true}
      enableDigitalSubs={settings?.enableDigitalSubs ?? true}
    />
  );
}
