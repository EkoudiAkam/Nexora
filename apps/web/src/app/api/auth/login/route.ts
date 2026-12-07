import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyPassword } from '@/lib/crypto';
import { ensureSqliteSchemaCompat } from '@/lib/sqlite-compat';
import { sendLoginAlertEmail } from '@/lib/notifications-mailer';
import crypto from 'crypto';

export async function POST(req: Request) {
  try {
    await ensureSqliteSchemaCompat(prisma);
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ error: 'Email et mot de passe requis' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        permissions: { include: { permission: true } }
      }
    });

    if (!user || !user.active) {
      return NextResponse.json({ error: 'Identifiants incorrects ou compte inactif' }, { status: 401 });
    }

    const isValid = await verifyPassword(user.passwordHash, password);
    if (!isValid) {
      return NextResponse.json({ error: 'Identifiants incorrects' }, { status: 401 });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      null;
    const userAgent = req.headers.get('user-agent') || undefined;

    await prisma.userSession.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        ipAddress: ipAddress || undefined,
        userAgent,
      }
    });

    // Notification automatique de connexion (non-bloquante si hors-ligne)
    void sendLoginAlertEmail({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      userAgent,
      ipAddress,
    }).catch(() => {});

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        permissions: user.permissions.map((p: any) => p.permission.code),
      },
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: user.permissions.map((p: any) => p.permission.code),
    });

    const isHttps = req.headers.get('x-forwarded-proto') === 'https';
    response.cookies.set('nexora_session', rawToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
