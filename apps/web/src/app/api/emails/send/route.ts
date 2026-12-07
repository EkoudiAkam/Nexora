import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, getCompanySettingsForUser } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { generateInvoicePDF } from '@/lib/pdf-generator';
import { sendNexoraMail } from '@/lib/mailer';
import { formatFCFA } from '@/lib/utils';

type EmailType = 'REPORT_DIGEST' | 'CUSTOMER_INVOICE' | 'CUSTOMER_QUOTE' | 'SUBSCRIPTION_EXPIRY';

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const { recipientEmail, type, entityId, customMessage } = await req.json();

    if (!recipientEmail || !String(recipientEmail).includes('@')) {
      return NextResponse.json({ error: 'Adresse email destinataire valide requise' }, { status: 400 });
    }

    const company = await getCompanySettingsForUser(user);
    const companyName = company?.businessName || 'NEXORA Entreprise';
    const currency = company?.currency || 'FCFA';
    const emailType: EmailType = type || 'REPORT_DIGEST';

    let subject = `[${companyName}] Notification`;
    let htmlBody = '';
    const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];

    if (emailType === 'CUSTOMER_INVOICE' && entityId) {
      const sale = await prisma.sale.findFirst({
        where: { OR: [{ id: entityId }, { reference: entityId }, { invoiceNumber: entityId }] },
        include: { customer: true, items: true },
      });

      const ref = sale?.invoiceNumber || sale?.reference || entityId;
      subject = `Facture ${ref} — ${companyName}`;
      const customerName = escapeHtml(sale?.customer?.name || 'Cher(e) client(e)');
      const total = sale ? formatFCFA(Number(sale.totalTTC)) : '—';
      const remaining = sale ? formatFCFA(Number(sale.remainingBalance)) : '0 FCFA';

      htmlBody = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <div style="background:#4f46e5;color:#fff;padding:24px;">
            <h2 style="margin:0;font-size:18px;">${escapeHtml(companyName)}</h2>
            <p style="margin:6px 0 0;opacity:0.9;font-size:13px;">Facture commerciale ${escapeHtml(ref)}</p>
          </div>
          <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6;">
            <p>Bonjour <strong>${customerName}</strong>,</p>
            <p>${customMessage ? escapeHtml(customMessage) : 'Veuillez trouver ci-joint votre facture détaillée.'}</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:16px 0;">
              <p style="margin:0 0 6px;"><strong>Référence :</strong> ${escapeHtml(ref)}</p>
              <p style="margin:0 0 6px;"><strong>Montant TTC :</strong> ${total}</p>
              <p style="margin:0;"><strong>Reste à régler :</strong> ${remaining}</p>
            </div>
            <p style="color:#64748b;font-size:12px;margin-top:24px;">Cordialement,<br/>L'équipe ${escapeHtml(companyName)}</p>
          </div>
        </div>
      `;

      if (sale) {
        try {
          const pdfBuffer = await generateInvoicePDF(
            {
              reference: sale.reference,
              invoiceNumber: sale.invoiceNumber || sale.reference,
              createdAt: sale.createdAt,
              dueDate: sale.dueDate,
              status: sale.status,
              subtotalHT: Number(sale.subtotalHT),
              taxAmount: Number(sale.taxAmount),
              totalTTC: Number(sale.totalTTC),
              paidAmount: Number(sale.paidAmount),
              remainingBalance: Number(sale.remainingBalance),
              notes: sale.notes,
              customer: sale.customer,
              items: sale.items.map((it) => ({
                productName: it.productName,
                quantity: Number(it.quantity),
                unitPrice: Number(it.unitPrice),
                totalHT: Number(it.totalHT),
                totalTTC: Number(it.totalTTC),
              })),
            },
            {
              businessName: companyName,
              legalName: company?.legalName || companyName,
              phone: company?.phone,
              email: company?.email,
              address: company?.address,
              taxId: company?.taxId,
              currency,
            }
          );
          attachments.push({
            filename: `${ref}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf',
          });
        } catch {
          // Ne pas bloquer l'envoi email si le PDF échoue
        }
      }
    } else if (emailType === 'CUSTOMER_QUOTE' && entityId) {
      const quote = await prisma.quote.findFirst({
        where: { OR: [{ id: entityId }, { reference: entityId }] },
        include: { customer: true, items: true },
      });
      const ref = quote?.reference || entityId;
      subject = `Devis commercial ${ref} — ${companyName}`;
      htmlBody = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <div style="background:#0f172a;color:#fff;padding:24px;">
            <h2 style="margin:0;font-size:18px;">${escapeHtml(companyName)}</h2>
            <p style="margin:6px 0 0;opacity:0.85;font-size:13px;">Proposition commerciale ${escapeHtml(ref)}</p>
          </div>
          <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6;">
            <p>Bonjour <strong>${escapeHtml(quote?.customer?.name || 'Cher(e) client(e)')}</strong>,</p>
            <p>${customMessage ? escapeHtml(customMessage) : 'Nous avons le plaisir de vous transmettre notre devis commercial.'}</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:16px 0;">
              <p style="margin:0 0 6px;"><strong>Référence Devis :</strong> ${escapeHtml(ref)}</p>
              <p style="margin:0;"><strong>Montant estimatif :</strong> ${quote ? formatFCFA(Number(quote.totalTTC)) : '—'}</p>
            </div>
            <p style="color:#64748b;font-size:12px;">Cordialement,<br/>${escapeHtml(companyName)}</p>
          </div>
        </div>
      `;
    } else if (emailType === 'SUBSCRIPTION_EXPIRY') {
      const sub = entityId
        ? await prisma.subscriptionAssignment.findUnique({
            where: { id: entityId },
            include: { customer: true, digitalService: true, account: { include: { service: true } } },
          })
        : null;
      const serviceTitle = sub?.serviceName || sub?.digitalService?.name || sub?.account?.service?.name || 'Abonnement';
      const expiryStr = sub?.endDate ? new Date(sub.endDate).toLocaleDateString('fr-FR') : 'prochainement';
      subject = `Rappel d'échéance : ${serviceTitle} — ${companyName}`;
      htmlBody = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <div style="background:#d97706;color:#fff;padding:24px;">
            <h2 style="margin:0;font-size:18px;">Rappel de renouvellement</h2>
            <p style="margin:6px 0 0;font-size:13px;">${escapeHtml(companyName)} · ${escapeHtml(serviceTitle)}</p>
          </div>
          <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6;">
            <p>Bonjour <strong>${escapeHtml(sub?.customer?.name || 'Cher(e) client(e)')}</strong>,</p>
            <p>${customMessage ? escapeHtml(customMessage) : `Votre abonnement <strong>${escapeHtml(serviceTitle)}</strong> arrive à expiration le <strong>${escapeHtml(expiryStr)}</strong>.`}</p>
            <p>N'hésitez pas à nous contacter pour procéder au renouvellement sans interruption de service.</p>
          </div>
        </div>
      `;
    } else {
      const [salesCount, subsCount, customersCount] = await Promise.all([
        prisma.sale.count(),
        prisma.subscriptionAssignment.count(),
        prisma.customer.count(),
      ]);
      subject = `Synthèse d'activité — ${companyName}`;
      htmlBody = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <div style="background:#4f46e5;color:#fff;padding:24px;">
            <h2 style="margin:0;font-size:18px;">Synthèse NEXORA — ${escapeHtml(companyName)}</h2>
          </div>
          <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6;">
            <p>${customMessage ? escapeHtml(customMessage) : 'Voici le récapitulatif instantané de votre gestion :'}</p>
            <ul>
              <li>Clients enregistrés : <strong>${customersCount}</strong></li>
              <li>Ventes & Factures : <strong>${salesCount}</strong></li>
              <li>Abonnements suivis : <strong>${subsCount}</strong></li>
            </ul>
          </div>
        </div>
      `;
    }

    const sendResult = await sendNexoraMail({
      user,
      to: String(recipientEmail).trim(),
      subject,
      html: htmlBody,
      attachments: attachments.length ? attachments : undefined,
    });

    const auditUserId =
      user?.id || (await prisma.user.findFirst({ select: { id: true } }))?.id;
    if (auditUserId) {
      await recordAuditLog({
        action: sendResult.sentViaSmtp ? 'SEND_SMTP_EMAIL' : 'SIMULATE_EMAIL_NOTIFICATION',
        entity: 'EmailNotification',
        entityId: entityId || undefined,
        userId: auditUserId,
        details: {
          type: emailType,
          recipientEmail: String(recipientEmail).trim(),
          subject,
          mode: sendResult.mode,
          messageId: sendResult.messageId || null,
        },
      });
    }

    return NextResponse.json({
      success: true,
      mode: sendResult.mode,
      smtpConfigured: sendResult.sentViaSmtp,
      messageId: sendResult.messageId || null,
      message: sendResult.sentViaSmtp
        ? `E-mail envoyé avec succès à ${recipientEmail} via SMTP.`
        : `E-mail journalisé en mode local (SMTP non configuré dans Paramètres) pour ${recipientEmail}.`,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
