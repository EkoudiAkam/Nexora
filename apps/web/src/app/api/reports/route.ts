import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, getUserScopeFilter } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const scope = getUserScopeFilter(user);

    const [sales, payments, expenses] = await Promise.all([
      prisma.sale.findMany({ where: scope, include: { customer: true } }),
      prisma.payment.findMany({ where: scope }),
      prisma.expense.findMany({ where: scope }),
    ]);

    const totalRevenue = sales.reduce((acc, s) => acc + Number(s.totalTTC), 0);
    const totalReceipts = payments.reduce((acc, p) => acc + Number(p.amount), 0);
    const totalDebts = sales.reduce((acc, s) => acc + Number(s.remainingBalance), 0);
    const totalExpenses = expenses.reduce((acc, e) => acc + Number(e.amount), 0);
    const netCashflow = totalReceipts - totalExpenses;

    return NextResponse.json({
      totalRevenue,
      totalReceipts,
      totalDebts,
      totalExpenses,
      netCashflow,
      salesCount: sales.length,
      customersCount: new Set(sales.map((s: any) => s.customerId)).size,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
