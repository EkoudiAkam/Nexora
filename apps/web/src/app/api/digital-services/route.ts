import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    const isDemo = isDemoAccount(user?.email);
    const { searchParams } = new URL(req.url);
    const includeInactive = searchParams.get('all') === 'true';

    const where = isDemo
      ? includeInactive
        ? undefined
        : { active: true }
      : {
          ...(includeInactive ? {} : { active: true }),
          OR: [{ userId: user?.id || '__none__' }, { userId: null }],
        };

    const services = await prisma.digitalService.findMany({
      where,
      include: {
        _count: {
          select: {
            accounts: true,
            assignments: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
    });

    return NextResponse.json(services);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    const body = await req.json();
    const name = String(body?.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Le nom de l\'abonnement / service est requis' }, { status: 400 });
    }

    const service = await prisma.digitalService.create({
      data: {
        userId: isDemoAccount(user.email) ? null : user.id,
        name,
        description: body?.description ? String(body.description).trim() : null,
        category: String(body?.category || 'Abonnement Numérique').trim(),
        defaultPrice: Number(body?.defaultPrice) || 0,
        defaultDurationMonths: Math.max(1, Number(body?.defaultDurationMonths) || 1),
        active: body?.active !== false,
      },
      include: {
        _count: {
          select: { accounts: true, assignments: true },
        },
      },
    });

    return NextResponse.json(service, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
