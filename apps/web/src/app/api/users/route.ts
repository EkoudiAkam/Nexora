import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, isDemoAccount } from '@/lib/auth';
import { hashPassword } from '@/lib/crypto';
import { recordAuditLog } from '@/lib/audit';

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    const isDemo = isDemoAccount(currentUser.email);
    const teamOwnerId = (currentUser as any).ownerId || currentUser.id;

    const users = await prisma.user.findMany({
      where: isDemo
        ? undefined
        : {
            OR: [{ id: teamOwnerId }, { ownerId: teamOwnerId }],
          },
      select: {
        id: true,
        ownerId: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
        permissions: {
          include: { permission: true },
        },
        sessions: {
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true, createdAt: true, ipAddress: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return NextResponse.json(users);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    const { name, email, password, role = 'EMPLOYEE', permissionCodes = [] } = await req.json();

    if (!name?.trim() || !email?.trim() || !password) {
      return NextResponse.json(
        { error: 'Nom, adresse email et mot de passe sont obligatoires' },
        { status: 400 }
      );
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return NextResponse.json({ error: 'Un collaborateur utilise déjà cette adresse email' }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);
    const validRoles = ['ADMIN', 'MANAGER', 'EMPLOYEE'];
    const resolvedRole = validRoles.includes(role) ? role : 'EMPLOYEE';
    const isDemo = isDemoAccount(currentUser.email);
    const teamOwnerId = isDemo ? null : (currentUser as any).ownerId || currentUser.id;

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          ownerId: teamOwnerId,
          name: String(name).trim(),
          email: cleanEmail,
          passwordHash,
          role: resolvedRole,
          active: true,
        },
      });

      const codesToAssign = Array.isArray(permissionCodes) ? permissionCodes : [];
      if (codesToAssign.length > 0) {
        const matchedPerms = await tx.permission.findMany({
          where: { code: { in: codesToAssign } },
          select: { id: true },
        });
        for (const perm of matchedPerms) {
          await tx.userPermission.create({
            data: { userId: user.id, permissionId: perm.id },
          });
        }
      }

      return await tx.user.findUnique({
        where: { id: user.id },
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
      action: 'CREATE_USER_COLLABORATOR',
      entity: 'User',
      entityId: created?.id || null,
      userId: currentUser.id,
      details: { email: cleanEmail, role: resolvedRole },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
