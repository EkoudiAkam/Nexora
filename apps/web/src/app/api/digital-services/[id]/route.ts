import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const existing = await prisma.digitalService.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: 'Abonnement catalogue introuvable' }, { status: 404 });
    }

    if (!isDemoAccount(user.email) && existing.userId && existing.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    const body = await req.json();
    const updated = await prisma.digitalService.update({
      where: { id: params.id },
      data: {
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.description !== undefined ? { description: body.description ? String(body.description).trim() : null } : {}),
        ...(body.category !== undefined ? { category: String(body.category).trim() } : {}),
        ...(body.defaultPrice !== undefined ? { defaultPrice: Number(body.defaultPrice) || 0 } : {}),
        ...(body.defaultDurationMonths !== undefined
          ? { defaultDurationMonths: Math.max(1, Number(body.defaultDurationMonths) || 1) }
          : {}),
        ...(body.active !== undefined ? { active: Boolean(body.active) } : {}),
      },
      include: {
        _count: { select: { accounts: true, assignments: true } },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });

    const existing = await prisma.digitalService.findUnique({
      where: { id: params.id },
      include: { _count: { select: { assignments: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Abonnement introuvable' }, { status: 404 });
    }

    if (!isDemoAccount(user.email) && existing.userId && existing.userId !== user.id) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    await prisma.digitalService.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
