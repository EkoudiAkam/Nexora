import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, getUserScopeFilter } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const scope = getUserScopeFilter(user);

    const suppliers = await prisma.supplier.findMany({
      where: scope,
      orderBy: { name: 'asc' },
    });
    return NextResponse.json(suppliers);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const { name, contactName, phone, email, address, notes } = await req.json();
    if (!name) return NextResponse.json({ error: 'Nom du fournisseur requis' }, { status: 400 });
    const supplier = await prisma.supplier.create({
      data: { 
        userId: user?.id || null,
        name, 
        contactName, 
        phone, 
        email, 
        address, 
        notes 
      },
    });
    return NextResponse.json(supplier, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
