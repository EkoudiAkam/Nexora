import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount, getUserScopeFilter } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const isDemo = isDemoAccount(user?.email);
    const scope = getUserScopeFilter(user);

    const [sales, payments, expenses] = await Promise.all([
      prisma.sale.findMany({ where: scope }),
      prisma.payment.findMany({ where: scope }),
      prisma.expense.findMany({ where: scope }),
    ]);

    const revenue = sales.reduce((acc, s) => acc + Number(s.totalTTC), 0);
    const receipts = payments.reduce((acc, p) => acc + Number(p.amount), 0);
    const outstandingDebts = sales.reduce((acc, s) => acc + Number(s.remainingBalance), 0);
    const totalExpenses = expenses.reduce((acc, e) => acc + Number(e.amount), 0);
    const salesCount = sales.length;

    return NextResponse.json({
      revenue,
      receipts,
      outstandingDebts,
      expenses: totalExpenses,
      salesCount,
      revenueGrowthPct: isDemo ? 12.8 : (salesCount > 0 ? 0 : 0),
      receiptsGrowthPct: isDemo ? 8.4 : (receipts > 0 ? 0 : 0),
      salesCountGrowthPct: isDemo ? 6.2 : (salesCount > 0 ? 0 : 0),
      debtsGrowthPct: isDemo ? -3.1 : 0,
      expensesGrowthPct: isDemo ? 2.3 : 0,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
