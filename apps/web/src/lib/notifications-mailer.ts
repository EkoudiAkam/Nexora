import prisma from '@/lib/prisma';
import { getCompanySettingsForUser, isDemoAccount } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { computeSubscriptionStatus } from '@/lib/subscriptions';
import { formatFCFA } from '@/lib/utils';
import {
  buildNexoraEmailLayout,
  escapeEmailHtml,
  isAutoDeliverableEmail,
  sendNexoraMail,
  type MailerUser,
} from '@/lib/mailer';

const BUSINESS_TYPE_NAMES: Record<string, string> = {
  DIGITAL_SERVICES: 'Abonnements & Services Numériques',
  RETAIL: 'Commerce Physique & Stocks',
  CONSULTING: 'Prestations & Conseil',
  HYBRID: 'Hybride (Tous les modules)',
};

async function deliverAutoMailSafe(params: {
  actorUser: MailerUser;
  to: string;
  subject: string;
  html: string;
  auditAction: string;
  entity: string;
  entityId?: string;
  auditDetails?: Record<string, any>;
}) {
  const canDeliver = isAutoDeliverableEmail(params.to);
  let mode: 'SMTP' | 'SIMULATED_LOCAL' = 'SIMULATED_LOCAL';
  let messageId: string | undefined;
  let errorMsg: string | undefined;

  if (canDeliver) {
    try {
      const res = await sendNexoraMail({
        user: params.actorUser,
        to: params.to,
        subject: params.subject,
        html: params.html,
      });
      mode = res.mode;
      messageId = res.messageId;
    } catch (err) {
      errorMsg = (err as Error).message;
      mode = 'SIMULATED_LOCAL';
    }
  }

  const auditUserId =
    params.actorUser?.id || (await prisma.user.findFirst({ select: { id: true } }))?.id;
  if (auditUserId) {
    await recordAuditLog({
      action: params.auditAction,
      entity: params.entity,
      entityId: params.entityId,
      userId: auditUserId,
      details: {
        to: params.to,
        subject: params.subject,
        mode,
        ...(messageId ? { messageId } : {}),
        ...(errorMsg ? { smtpError: errorMsg } : {}),
        ...(params.auditDetails || {}),
      },
    });
  }

  return { mode, messageId, errorMsg };
}

export async function sendWelcomeSignupEmail(opts: {
  user: { id: string; name: string; email: string; role: string };
  companyName?: string | null;
  businessType?: string | null;
}) {
  const brandName = opts.companyName?.trim() || 'NEXORA ERP';
  const modeLabel = BUSINESS_TYPE_NAMES[opts.businessType || 'HYBRID'] || 'Hybride';
  const html = buildNexoraEmailLayout({
    accentColor: '#4f46e5',
    brandName: 'NEXORA ERP',
    title: `Bienvenue sur NEXORA, ${opts.user.name} !`,
    subtitle: 'Votre espace de gestion local est prêt.',
    bodyHtml: `
      <p>Bonjour <strong>${escapeEmailHtml(opts.user.name)}</strong>,</p>
      <p>Votre compte entreprise <strong>${escapeEmailHtml(brandName)}</strong> vient d'être créé avec succès.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:16px 0;">
        <p style="margin:0 0 6px;"><strong>Identifiant de connexion :</strong> ${escapeEmailHtml(opts.user.email)}</p>
        <p style="margin:0 0 6px;"><strong>Profil activé :</strong> ${escapeEmailHtml(modeLabel)}</p>
        <p style="margin:0;"><strong>Sécurité :</strong> Chiffrement local Argon2id &amp; AES-256-GCM</p>
      </div>
      <p>Vous pouvez dès maintenant enregistrer vos clients, gérer vos abonnements et suivre leurs dates d'expiration en toute autonomie.</p>
    `,
  });

  return await deliverAutoMailSafe({
    actorUser: opts.user,
    to: opts.user.email,
    subject: `Bienvenue sur NEXORA ERP — ${brandName}`,
    html,
    auditAction: 'WELCOME_SIGNUP_EMAIL',
    entity: 'User',
    entityId: opts.user.id,
    auditDetails: { companyName: brandName, businessType: opts.businessType || 'HYBRID' },
  });
}

export async function sendLoginAlertEmail(opts: {
  user: { id: string; name: string; email: string; role: string };
  userAgent?: string | null;
  ipAddress?: string | null;
}) {
  const company = await getCompanySettingsForUser(opts.user);
  const brandName = company?.businessName || 'NEXORA ERP';
  const nowStr = new Date().toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const html = buildNexoraEmailLayout({
    accentColor: '#0f172a',
    brandName,
    title: 'Confirmation de connexion',
    subtitle: `Accès à votre espace ${brandName}`,
    bodyHtml: `
      <p>Bonjour <strong>${escapeEmailHtml(opts.user.name)}</strong>,</p>
      <p>Votre compte <strong>${escapeEmailHtml(opts.user.email)}</strong> vient d'ouvrir une session sur ${escapeEmailHtml(brandName)}.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:16px 0;">
        <p style="margin:0 0 6px;"><strong>Date &amp; heure :</strong> ${escapeEmailHtml(nowStr)}</p>
        <p style="margin:0 0 6px;"><strong>Rôle :</strong> ${escapeEmailHtml(opts.user.role)}</p>
        ${opts.ipAddress ? `<p style="margin:0 0 6px;"><strong>Adresse IP :</strong> ${escapeEmailHtml(opts.ipAddress)}</p>` : ''}
        <p style="margin:0;"><strong>Poste :</strong> ${escapeEmailHtml((opts.userAgent || 'Application NEXORA').slice(0, 110))}</p>
      </div>
      <p style="color:#64748b;font-size:12px;">Si c'est bien vous, vous pouvez ignorer ce message. Sinon, modifiez votre mot de passe depuis la section Utilisateurs.</p>
    `,
  });

  return await deliverAutoMailSafe({
    actorUser: opts.user,
    to: opts.user.email,
    subject: `Connexion à votre espace ${brandName}`,
    html,
    auditAction: 'LOGIN_NOTIFICATION_EMAIL',
    entity: 'User',
    entityId: opts.user.id,
    auditDetails: { ipAddress: opts.ipAddress || null },
  });
}

export async function sendSubscriptionCreatedEmail(opts: {
  actorUser: MailerUser;
  customer: { id: string; name: string; email?: string | null };
  subscription: {
    id: string;
    serviceName?: string | null;
    startDate: Date | string;
    endDate: Date | string;
    sellingPrice: number | any;
    durationMonths?: number | null;
    digitalService?: { name: string } | null;
    account?: { accountIdentifier?: string | null; service?: { name: string } | null } | null;
  };
  isRenewal?: boolean;
}) {
  if (!opts.customer.email || !String(opts.customer.email).includes('@')) {
    return { skipped: true, reason: 'Client sans adresse e-mail' };
  }

  const company = await getCompanySettingsForUser(opts.actorUser);
  const brandName = company?.businessName || 'NEXORA Services';
  const serviceTitle =
    opts.subscription.serviceName ||
    opts.subscription.digitalService?.name ||
    opts.subscription.account?.service?.name ||
    'Abonnement & Service';
  const startStr = new Date(opts.subscription.startDate).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const endStr = new Date(opts.subscription.endDate).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const priceStr = formatFCFA(Number(opts.subscription.sellingPrice || 0));
  const actionWord = opts.isRenewal ? 'renouvelé' : 'activé';

  const html = buildNexoraEmailLayout({
    accentColor: '#7c3aed',
    brandName,
    title: opts.isRenewal
      ? `Renouvellement confirmé : ${serviceTitle}`
      : `Confirmation d'abonnement : ${serviceTitle}`,
    subtitle: `${brandName} · Suivi client`,
    bodyHtml: `
      <p>Bonjour <strong>${escapeEmailHtml(opts.customer.name)}</strong>,</p>
      <p>Nous vous confirmons que votre abonnement <strong>${escapeEmailHtml(serviceTitle)}</strong> a bien été ${actionWord}.</p>
      <div style="background:#faf5ff;border:1px solid #e9d5ff;border-radius:10px;padding:16px;margin:16px 0;">
        <p style="margin:0 0 6px;"><strong>Service souscrit :</strong> ${escapeEmailHtml(serviceTitle)}</p>
        <p style="margin:0 0 6px;"><strong>Date d'activation :</strong> ${escapeEmailHtml(startStr)}</p>
        <p style="margin:0 0 6px;"><strong>Date d'expiration :</strong> <span style="color:#6d28d9;font-weight:bold;">${escapeEmailHtml(endStr)}</span></p>
        <p style="margin:0;"><strong>Montant :</strong> ${escapeEmailHtml(priceStr)}</p>
      </div>
      <p>Vous recevrez automatiquement un rappel avant la date d'échéance afin d'éviter toute interruption de service.</p>
      <p>Merci pour votre confiance !<br/><strong>${escapeEmailHtml(brandName)}</strong></p>
    `,
  });

  return await deliverAutoMailSafe({
    actorUser: opts.actorUser,
    to: String(opts.customer.email).trim(),
    subject: opts.isRenewal
      ? `Abonnement ${serviceTitle} renouvelé jusqu'au ${endStr} — ${brandName}`
      : `Confirmation de votre abonnement ${serviceTitle} — ${brandName}`,
    html,
    auditAction: opts.isRenewal ? 'SUBSCRIPTION_RENEWAL_EMAIL' : 'SUBSCRIPTION_CONFIRMATION_EMAIL',
    entity: 'SubscriptionAssignment',
    entityId: opts.subscription.id,
    auditDetails: {
      customerId: opts.customer.id,
      customerName: opts.customer.name,
      serviceTitle,
      endDate: endStr,
    },
  });
}

export async function runSubscriptionReminders(opts: {
  user: MailerUser;
  throttleHours?: number;
  includeExpiredDays?: number;
  isAuto?: boolean;
}) {
  const user = opts.user;
  const isDemo = isDemoAccount(user?.email);
  const throttleHours = opts.throttleHours ?? 20;
  const includeExpiredDays = opts.includeExpiredDays ?? 14;

  const assignments = await prisma.subscriptionAssignment.findMany({
    where: {
      status: { not: 'CANCELLED' },
      ...(isDemo ? {} : { customer: { userId: user?.id || '__none__' } }),
    },
    include: {
      customer: true,
      digitalService: true,
      account: { include: { service: true } },
    },
    orderBy: { endDate: 'asc' },
  });

  const dueItems = assignments.filter((a) => {
    const { status, daysRemaining } = computeSubscriptionStatus(a.endDate, a.status);
    if (status === 'EXPIRING_SOON') return true;
    if (status === 'EXPIRED' && daysRemaining >= -includeExpiredDays) return true;
    return false;
  });

  const sinceDate = new Date(Date.now() - throttleHours * 60 * 60 * 1000);
  const recentLogs =
    throttleHours > 0 && dueItems.length > 0
      ? await prisma.auditLog.findMany({
          where: {
            action: { in: ['SEND_SUBSCRIPTION_REMINDER', 'SIMULATE_EMAIL_NOTIFICATION', 'SEND_SMTP_EMAIL'] },
            entityId: { in: dueItems.map((d) => d.id) },
            createdAt: { gte: sinceDate },
          },
          select: { entityId: true },
        })
      : [];
  const recentlyRemindedIds = new Set(recentLogs.map((l) => l.entityId).filter(Boolean));

  const company = await getCompanySettingsForUser(user);
  const brandName = company?.businessName || 'NEXORA Services';

  let sentCount = 0;
  let skippedNoEmail = 0;
  let skippedAlreadyReminded = 0;
  const results: Array<{
    subscriptionId: string;
    customerName: string;
    email?: string | null;
    serviceName: string;
    status: string;
    mode?: string;
  }> = [];

  for (const sub of dueItems) {
    const serviceTitle =
      sub.serviceName || sub.digitalService?.name || sub.account?.service?.name || 'Abonnement';

    if (!sub.customer?.email || !String(sub.customer.email).includes('@')) {
      skippedNoEmail++;
      results.push({
        subscriptionId: sub.id,
        customerName: sub.customer?.name || 'Client',
        email: null,
        serviceName: serviceTitle,
        status: 'SKIPPED_NO_EMAIL',
      });
      continue;
    }

    if (throttleHours > 0 && recentlyRemindedIds.has(sub.id)) {
      skippedAlreadyReminded++;
      results.push({
        subscriptionId: sub.id,
        customerName: sub.customer.name,
        email: sub.customer.email,
        serviceName: serviceTitle,
        status: 'SKIPPED_ALREADY_REMINDED',
      });
      continue;
    }

    const { daysRemaining } = computeSubscriptionStatus(sub.endDate, sub.status);
    const expiryStr = new Date(sub.endDate).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const urgencyLine =
      daysRemaining < 0
        ? `Votre abonnement <strong>${escapeEmailHtml(serviceTitle)}</strong> a expiré le <strong>${escapeEmailHtml(expiryStr)}</strong> (il y a ${Math.abs(daysRemaining)} jour(s)).`
        : daysRemaining === 0
        ? `Votre abonnement <strong>${escapeEmailHtml(serviceTitle)}</strong> expire <strong>aujourd'hui (${escapeEmailHtml(expiryStr)})</strong>.`
        : `Votre abonnement <strong>${escapeEmailHtml(serviceTitle)}</strong> arrive à échéance dans <strong>${daysRemaining} jour(s)</strong> (le <strong>${escapeEmailHtml(expiryStr)}</strong>).`;

    const html = buildNexoraEmailLayout({
      accentColor: daysRemaining < 0 ? '#dc2626' : '#d97706',
      brandName,
      title:
        daysRemaining < 0
          ? `Abonnement expiré : ${serviceTitle}`
          : `Rappel d'expiration : ${serviceTitle}`,
      subtitle: `${brandName} · Renouvellement`,
      bodyHtml: `
        <p>Bonjour <strong>${escapeEmailHtml(sub.customer.name)}</strong>,</p>
        <p>${urgencyLine}</p>
        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:16px;margin:16px 0;">
          <p style="margin:0 0 6px;"><strong>Service :</strong> ${escapeEmailHtml(serviceTitle)}</p>
          <p style="margin:0 0 6px;"><strong>Date d'expiration :</strong> ${escapeEmailHtml(expiryStr)}</p>
          <p style="margin:0;"><strong>Tarif de renouvellement :</strong> ${escapeEmailHtml(formatFCFA(Number(sub.sellingPrice || 0)))}</p>
        </div>
        <p>Contactez-nous dès maintenant pour renouveler votre abonnement et conserver votre accès sans coupure.</p>
        <p>Cordialement,<br/><strong>${escapeEmailHtml(brandName)}</strong></p>
      `,
    });

    const delivered = await deliverAutoMailSafe({
      actorUser: user,
      to: String(sub.customer.email).trim(),
      subject:
        daysRemaining < 0
          ? `Abonnement ${serviceTitle} expiré — ${brandName}`
          : `Rappel d'échéance ${serviceTitle} (${expiryStr}) — ${brandName}`,
      html,
      auditAction: 'SEND_SUBSCRIPTION_REMINDER',
      entity: 'SubscriptionAssignment',
      entityId: sub.id,
      auditDetails: {
        customerName: sub.customer.name,
        serviceTitle,
        daysRemaining,
        isAuto: Boolean(opts.isAuto),
      },
    });

    sentCount++;
    results.push({
      subscriptionId: sub.id,
      customerName: sub.customer.name,
      email: sub.customer.email,
      serviceName: serviceTitle,
      status: 'SENT',
      mode: delivered.mode,
    });
  }

  return {
    checked: dueItems.length,
    sentCount,
    skippedNoEmail,
    skippedAlreadyReminded,
    items: results,
  };
}
