import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const isDemo = isDemoAccount(user?.email);

    const assignments = await prisma.subscriptionAssignment.findMany({
      where: isDemo ? undefined : { customer: { userId: user?.id } },
      include: {
        customer: true,
        account: {
          include: { service: true }
        }
      },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(assignments);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
