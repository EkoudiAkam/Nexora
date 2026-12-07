import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ensureSqliteSchemaCompat } from '@/lib/sqlite-compat';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await ensureSqliteSchemaCompat(prisma);
    return NextResponse.json({
      status: 'UP',
      architecture: 'Next.js 14 App Router + TypeScript',
      database: 'SQLite Local connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json({
      status: 'DEGRADED',
      database: 'SQLite connection failed',
      error: (error as Error).message,
    }, { status: 500 });
  }
}
