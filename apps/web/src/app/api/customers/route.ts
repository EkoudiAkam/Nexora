import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const isDemo = isDemoAccount(user?.email);

    const customers = await prisma.customer.findMany({
      where: isDemo ? undefined : { userId: user?.id },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json(customers);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const { name, phone, email, address, taxId, notes } = await req.json();
    if (!name) return NextResponse.json({ error: 'Le nom du client est requis' }, { status: 400 });
    const customer = await prisma.customer.create({
      data: { 
        userId: user?.id || null,
        name, 
        phone, 
        email, 
        address, 
        taxId, 
        notes 
      },
    });
    return NextResponse.json(customer, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
