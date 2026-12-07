import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ensureSqliteSchemaCompat } from '@/lib/sqlite-compat';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureSqliteSchemaCompat(prisma);
    const [userCount, demoUser] = await Promise.all([
      prisma.user.count(),
      prisma.user.findUnique({
        where: { email: 'admin@nexora.com' },
        select: { id: true },
      }),
    ]);

    return NextResponse.json({
      hasUsers: userCount > 0,
      hasDemo: Boolean(demoUser),
    });
  } catch (error) {
    return NextResponse.json(
      { hasUsers: true, hasDemo: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
