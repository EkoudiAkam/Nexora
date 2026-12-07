import { cookies } from 'next/headers';
import crypto from 'crypto';
import prisma from './prisma';
import { ensureSqliteSchemaCompat } from './sqlite-compat';

export function isDemoAccount(email?: string | null): boolean {
  if (!email) return false;
  return email === 'collab.google@entreprise-demo.com' || email === 'admin@nexora.com';
}

export function getUserScopeFilter(user?: { id?: string; email?: string } | null) {
  if (!user || isDemoAccount(user.email)) {
    return undefined; // Le compte collaborateur démo conserve le jeu complet de démonstration
  }
  return { userId: user.id };
}

export async function getCompanySettingsForUser(user?: { id?: string; email?: string; name?: string } | null) {
  if (!user) {
    return (await prisma.companySettings.findFirst({ where: { userId: null } })) || (await prisma.companySettings.findFirst());
  }

  const isDemo = isDemoAccount(user.email);
  if (isDemo) {
    return (await prisma.companySettings.findFirst({ where: { userId: null } })) || (await prisma.companySettings.findFirst());
  }

  let settings = await prisma.companySettings.findFirst({
    where: { userId: user.id }
  });

  if (!settings) {
    try {
      const defaultName = user.name?.trim() ? `${user.name.trim()}` : 'Mon Entreprise';
      settings = await prisma.companySettings.create({
        data: {
          userId: user.id,
          businessName: defaultName,
          legalName: `${defaultName} SARL`,
          currency: 'FCFA',
          businessType: 'HYBRID',
          enableInventory: true,
          enableDigitalSubs: true,
          enablePurchases: true,
          enableQuotes: true,
        }
      });
    } catch {
      settings = await prisma.companySettings.findFirst({ where: { userId: user.id } });
    }
  }

  return settings;
}

export async function getCurrentUser() {
  const cookieStore = cookies();
  const token = cookieStore.get('nexora_session')?.value;
  if (!token) return null;

  try {
    await ensureSqliteSchemaCompat(prisma);
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const session = await prisma.userSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            permissions: { include: { permission: true } }
          }
        }
      }
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      return null;
    }

    if (!session.user.active) return null;

    return {
      id: session.user.id,
      ownerId: (session.user as any).ownerId || null,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      permissions: session.user.permissions.map((p: any) => p.permission.code),
    };
  } catch {
    return null;
  }
}
