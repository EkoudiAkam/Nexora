import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, getCompanySettingsForUser, isDemoAccount } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    const settings = await getCompanySettingsForUser(user);
    return NextResponse.json(settings);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const isDemo = isDemoAccount(user?.email);

    let settings = user && !isDemo
      ? await prisma.companySettings.findFirst({ where: { userId: user.id } })
      : await prisma.companySettings.findFirst({ where: { userId: null } });

    const updated = settings
      ? await prisma.companySettings.update({
          where: { id: settings.id },
          data: body,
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
            ...body,
          },
        });
    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
