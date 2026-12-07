import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, getCompanySettingsForUser, isDemoAccount } from '@/lib/auth';
import { encryptSecret } from '@/lib/crypto';
import { sanitizeCompanySettingsForClient, detectSmtpProvider } from '@/lib/mailer';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const settings = await getCompanySettingsForUser(user);
    return NextResponse.json(await sanitizeCompanySettingsForClient(settings));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const isDemo = isDemoAccount(user?.email);

    const {
      smtpPassword,
      clearSmtpPassword,
      hasSmtpPassword: _ignoredFlag,
      smtpPassEncrypted: _ignoredSecret,
      id: _ignoredId,
      userId: _ignoredUserId,
      createdAt: _ignoredCreated,
      updatedAt: _ignoredUpdated,
      ...rest
    } = body;

    const updateData: Record<string, any> = { ...rest };

    // Auto-détecter hôte/port si l'utilisateur fournit une adresse Gmail/Outlook/Yahoo sans hôte explicite
    if (typeof updateData.smtpUser === 'string' && updateData.smtpUser.trim()) {
      const cleanEmail = updateData.smtpUser.trim();
      updateData.smtpUser = cleanEmail;
      if (!updateData.smtpHost || !String(updateData.smtpHost).trim()) {
        const detected = detectSmtpProvider(cleanEmail);
        if (detected) {
          updateData.smtpHost = detected.host;
          if (!updateData.smtpPort) updateData.smtpPort = detected.port;
        }
      }
    }

    if (updateData.smtpPort !== undefined && updateData.smtpPort !== null) {
      updateData.smtpPort = Number(updateData.smtpPort) || 465;
    }

    if (clearSmtpPassword) {
      updateData.smtpPassEncrypted = null;
    } else if (typeof smtpPassword === 'string' && smtpPassword.trim().length > 0) {
      updateData.smtpPassEncrypted = encryptSecret(smtpPassword.trim());
    }

    const settings = user && !isDemo
      ? await prisma.companySettings.findFirst({ where: { userId: user.id } })
      : await prisma.companySettings.findFirst({ where: { userId: null } });

    const updated = settings
      ? await prisma.companySettings.update({
          where: { id: settings.id },
          data: updateData,
        })
      : await prisma.companySettings.create({
          data: {
            userId: !isDemo && user?.id ? user.id : null,
            businessName: 'Mon Entreprise',
            currency: 'FCFA',
            businessType: 'HYBRID',
            enableInventory: true,
            enableDigitalSubs: true,
            enablePurchases: true,
            enableQuotes: true,
            ...updateData,
          },
        });

    return NextResponse.json(await sanitizeCompanySettingsForClient(updated));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
