import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { verifySmtpConnection, sendNexoraMail } from '@/lib/mailer';
import { recordAuditLog } from '@/lib/audit';

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const targetEmail = (body?.recipientEmail || user.email || '').trim();

    const verified = await verifySmtpConnection(user);
    if (!targetEmail || !targetEmail.includes('@')) {
      return NextResponse.json({ error: 'Adresse email destinataire requise pour le test' }, { status: 400 });
    }

    const result = await sendNexoraMail({
      user,
      to: targetEmail,
      subject: `[NEXORA] Test de connexion SMTP réussi`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:540px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <div style="background:#059669;color:#fff;padding:20px;">
            <h2 style="margin:0;font-size:17px;">Configuration E-mail NEXORA Opérationnelle</h2>
          </div>
          <div style="padding:20px;color:#1e293b;font-size:14px;line-height:1.6;">
            <p>Votre serveur SMTP <strong>${verified.host}:${verified.port}</strong> est correctement connecté avec le compte <strong>${verified.user}</strong>.</p>
            <p>Vous pouvez désormais envoyer vos factures PDF, devis et rappels d'expiration d'abonnement directement depuis l'application.</p>
          </div>
        </div>
      `,
    });

    await recordAuditLog({
      action: 'TEST_SMTP_EMAIL',
      entity: 'CompanySettings',
      userId: user.id,
      details: { host: verified.host, port: verified.port, targetEmail, messageId: result.messageId || null },
    });

    return NextResponse.json({
      success: true,
      message: `Connexion SMTP vérifiée et e-mail de test envoyé à ${targetEmail}.`,
      host: verified.host,
      port: verified.port,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Échec de connexion au serveur SMTP. Vérifiez votre e-mail et votre mot de passe d\'application.' },
      { status: 400 }
    );
  }
}
