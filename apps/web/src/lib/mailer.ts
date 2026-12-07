import nodemailer from 'nodemailer';
import prisma from '@/lib/prisma';
import { decryptSecret } from '@/lib/crypto';
import { getCompanySettingsForUser } from '@/lib/auth';

export type MailerUser = { id: string; name?: string; email: string; role?: string } | null;

export interface ResolvedSmtpConfig {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  source: 'database' | 'env' | 'none';
}

export function detectSmtpProvider(email: string): { host: string; port: number; secure: boolean; label: string } | null {
  const domain = email.trim().toLowerCase().split('@')[1] || '';
  if (!domain) return null;

  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return { host: 'smtp.gmail.com', port: 465, secure: true, label: 'Gmail (Google Workspace)' };
  }
  if (['outlook.com', 'hotmail.com', 'hotmail.fr', 'live.com', 'live.fr', 'msn.com'].includes(domain)) {
    return { host: 'smtp.office365.com', port: 587, secure: false, label: 'Outlook / Microsoft 365' };
  }
  if (domain === 'yahoo.com' || domain === 'yahoo.fr') {
    return { host: 'smtp.mail.yahoo.com', port: 465, secure: true, label: 'Yahoo Mail' };
  }
  if (['icloud.com', 'me.com', 'mac.com'].includes(domain)) {
    return { host: 'smtp.mail.me.com', port: 587, secure: false, label: 'Apple iCloud Mail' };
  }
  if (domain === 'zoho.com' || domain === 'zohomail.com') {
    return { host: 'smtp.zoho.com', port: 465, secure: true, label: 'Zoho Mail' };
  }
  return null;
}

export function isAutoDeliverableEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = String(email).trim().toLowerCase();
  if (!clean || !clean.includes('@')) return false;
  if (clean === 'admin@nexora.com') return false;
  const domain = clean.split('@')[1] || '';
  if (
    domain.endsWith('.local') ||
    domain.endsWith('.test') ||
    domain.endsWith('.invalid') ||
    domain === 'example.com' ||
    domain === 'entreprise-demo.com'
  ) {
    return false;
  }
  return true;
}

export function escapeEmailHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildNexoraEmailLayout(opts: {
  accentColor?: string;
  brandName: string;
  title: string;
  subtitle?: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const accent = opts.accentColor || '#4f46e5';
  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-top:4px solid ${accent};border-radius:10px;overflow:hidden;background:#ffffff;">
      <div style="background:#f8fafc;color:#0f172a;padding:20px 24px;border-bottom:1px solid #e2e8f0;">
        <div style="font-size:12px;font-weight:700;color:${accent};margin-bottom:4px;">${escapeEmailHtml(opts.brandName)}</div>
        <h2 style="margin:0;font-size:18px;font-weight:700;color:#0f172a;">${escapeEmailHtml(opts.title)}</h2>
        ${opts.subtitle ? `<p style="margin:4px 0 0;color:#475569;font-size:13px;">${escapeEmailHtml(opts.subtitle)}</p>` : ''}
      </div>
      <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.65;">
        ${opts.bodyHtml}
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 16px;" />
        <p style="color:#64748b;font-size:12px;margin:0;">
          ${escapeEmailHtml(opts.footerNote || `${opts.brandName} · Notification de suivi client`)}
        </p>
      </div>
    </div>
  `;
}

export function htmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/?(p|div|h[1-6]|li|tr|br|hr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function getResolvedSmtpConfig(user: MailerUser): Promise<ResolvedSmtpConfig> {
  const company = await getCompanySettingsForUser(user);

  // Fallback si un nouvel utilisateur ou collaborateur n'a pas encore configuré son propre SMTP
  let smtpSourceCompany: any = company;
  if (!smtpSourceCompany?.smtpUser || !smtpSourceCompany?.smtpPassEncrypted) {
    const globalConfigured = await prisma.companySettings.findFirst({
      where: {
        smtpUser: { not: null },
        smtpPassEncrypted: { not: null },
      },
      orderBy: [{ userId: 'asc' }, { updatedAt: 'desc' }],
    });
    if (globalConfigured) {
      smtpSourceCompany = globalConfigured;
    }
  }

  const dbUser = smtpSourceCompany?.smtpUser?.trim() || '';
  const dbPassEnc = smtpSourceCompany?.smtpPassEncrypted || '';
  const dbHost = smtpSourceCompany?.smtpHost?.trim() || '';
  const dbPort = Number(smtpSourceCompany?.smtpPort) || 0;
  const dbFromName =
    company?.smtpFromName?.trim() ||
    company?.businessName ||
    smtpSourceCompany?.smtpFromName?.trim() ||
    smtpSourceCompany?.businessName ||
    'NEXORA ERP';

  let dbPass = '';
  if (dbPassEnc) {
    try {
      dbPass = decryptSecret(dbPassEnc);
    } catch {
      dbPass = '';
    }
  }

  if (dbUser && dbPass) {
    const detected = detectSmtpProvider(dbUser);
    const host = dbHost || detected?.host || '';
    const port = dbPort || detected?.port || 465;
    return {
      configured: Boolean(host && dbUser && dbPass),
      host,
      port,
      secure: port === 465,
      user: dbUser,
      pass: dbPass,
      fromName: dbFromName,
      source: 'database',
    };
  }

  const envUser = process.env.SMTP_USER?.trim() || '';
  const envPass = process.env.SMTP_PASS?.trim() || '';
  const envDetected = detectSmtpProvider(envUser);
  const envHost = process.env.SMTP_HOST?.trim() || envDetected?.host || '';
  const envPort = Number(process.env.SMTP_PORT) || envDetected?.port || 465;

  if (envHost && envUser && envPass) {
    return {
      configured: true,
      host: envHost,
      port: envPort,
      secure: envPort === 465,
      user: envUser,
      pass: envPass,
      fromName: dbFromName,
      source: 'env',
    };
  }

  return {
    configured: false,
    host: dbHost || detectSmtpProvider(dbUser)?.host || '',
    port: dbPort || 465,
    secure: true,
    user: dbUser,
    pass: '',
    fromName: dbFromName,
    source: 'none',
  };
}

export interface SendNexoraMailInput {
  user: MailerUser;
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }>;
}

export interface SendNexoraMailResult {
  sentViaSmtp: boolean;
  mode: 'SMTP' | 'SIMULATED_LOCAL';
  messageId?: string;
  from?: string;
  reason?: string;
}

export async function sendNexoraMail(input: SendNexoraMailInput): Promise<SendNexoraMailResult> {
  const cfg = await getResolvedSmtpConfig(input.user);

  if (!cfg.configured) {
    return {
      sentViaSmtp: false,
      mode: 'SIMULATED_LOCAL',
      reason: "Serveur SMTP non configuré — enregistrement local effectué.",
    };
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
  });

  const fromHeader = `"${cfg.fromName.replace(/"/g, '')}" <${cfg.user}>`;
  const plainText = htmlToPlainText(input.html);
  const info = await transporter.sendMail({
    from: fromHeader,
    replyTo: cfg.user,
    to: input.to,
    subject: input.subject,
    text: plainText,
    html: input.html,
    attachments: input.attachments,
  });

  return {
    sentViaSmtp: true,
    mode: 'SMTP',
    messageId: info.messageId,
    from: cfg.user,
  };
}

export async function sanitizeCompanySettingsForClient(settings: any) {
  if (!settings) return null;
  const { smtpPassEncrypted, ...safe } = settings;
  return {
    ...safe,
    hasSmtpPassword: Boolean(smtpPassEncrypted || process.env.SMTP_PASS),
  };
}

export async function verifySmtpConnection(user: MailerUser) {
  const cfg = await getResolvedSmtpConfig(user);
  if (!cfg.configured) {
    throw new Error(
      "Identifiants SMTP incomplets : veuillez renseigner l'adresse e-mail, le serveur SMTP et le mot de passe d'application."
    );
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
  });

  await transporter.verify();
  return {
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    fromName: cfg.fromName,
  };
}

export { prisma };
