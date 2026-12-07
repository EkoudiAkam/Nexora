import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    const existing = await prisma.user.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
    }

    const isDemo = isDemoAccount(currentUser.email);
    const teamOwnerId = (currentUser as any).ownerId || currentUser.id;
    if (!isDemo && existing.id !== teamOwnerId && existing.ownerId !== teamOwnerId) {
      return NextResponse.json({ error: 'Accès non autorisé sur ce collaborateur' }, { status: 403 });
    }

    const body = await req.json();
    const { role, active, permissionCodes, revokeSessions } = body;

    if (params.id === currentUser.id && active === false) {
      return NextResponse.json(
        { error: 'Vous ne pouvez pas désactiver votre propre compte actif.' },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (role !== undefined || active !== undefined) {
        await tx.user.update({
          where: { id: params.id },
          data: {
            ...(role !== undefined ? { role } : {}),
            ...(active !== undefined ? { active: Boolean(active) } : {}),
          },
        });
      }

      if (revokeSessions || active === false) {
        await tx.userSession.updateMany({
          where: { userId: params.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      if (Array.isArray(permissionCodes)) {
        await tx.userPermission.deleteMany({ where: { userId: params.id } });
        if (permissionCodes.length > 0) {
          const matchedPerms = await tx.permission.findMany({
            where: { code: { in: permissionCodes } },
            select: { id: true },
          });
          for (const perm of matchedPerms) {
            await tx.userPermission.create({
              data: { userId: params.id, permissionId: perm.id },
            });
          }
        }
      }

      return await tx.user.findUnique({
        where: { id: params.id },
        select: {
          id: true,
          ownerId: true,
          name: true,
          email: true,
          role: true,
          active: true,
          createdAt: true,
          permissions: { include: { permission: true } },
          sessions: {
            where: { revokedAt: null, expiresAt: { gt: new Date() } },
            select: { id: true, createdAt: true, ipAddress: true },
          },
        },
      });
    });

    await recordAuditLog({
      action: revokeSessions ? 'REVOKE_USER_SESSIONS' : 'UPDATE_USER_RBAC',
      entity: 'User',
      entityId: params.id,
      userId: currentUser.id,
      details: { role, active, revokeSessions: Boolean(revokeSessions) },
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
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }
    if (params.id === currentUser.id) {
      return NextResponse.json({ error: 'Impossible de supprimer votre propre compte connecté.' }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({
      where: { id: params.id },
      include: { _count: { select: { sales: true, payments: true, expenses: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Collaborateur introuvable' }, { status: 404 });
    }

    const isDemo = isDemoAccount(currentUser.email);
    const teamOwnerId = (currentUser as any).ownerId || currentUser.id;
    if (!isDemo && existing.ownerId !== teamOwnerId) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    if (existing._count.sales > 0 || existing._count.payments > 0 || existing._count.expenses > 0) {
      await prisma.user.update({
        where: { id: params.id },
        data: { active: false },
      });
      await prisma.userSession.updateMany({
        where: { userId: params.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return NextResponse.json({
        success: true,
        deactivated: true,
        message: 'Collaborateur désactivé car lié à des opérations financières.',
      });
    }

    await prisma.user.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
