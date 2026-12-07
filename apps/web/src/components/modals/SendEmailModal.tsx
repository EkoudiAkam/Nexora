'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { X, Mail, Send, CheckCircle2, AlertCircle, Settings } from 'lucide-react';
import Link from 'next/link';

interface SendEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRecipient?: string;
  emailType?: 'REPORT_DIGEST' | 'CUSTOMER_INVOICE' | 'CUSTOMER_QUOTE' | 'SUBSCRIPTION_EXPIRY';
  defaultType?: 'REPORT_DIGEST' | 'CUSTOMER_INVOICE' | 'CUSTOMER_QUOTE' | 'SUBSCRIPTION_EXPIRY';
  entityId?: string;
  targetReference?: string;
  title?: string;
  description?: string;
}

export function SendEmailModal({
  isOpen,
  onClose,
  defaultRecipient = '',
  emailType,
  defaultType,
  entityId,
  targetReference,
  title = 'Envoyer par E-mail',
  description = 'Transmettre le document ou rappel directement au destinataire',
}: SendEmailModalProps) {
  const resolvedType = emailType || defaultType || 'REPORT_DIGEST';
  const resolvedEntityId = entityId || targetReference;
  const [recipientEmail, setRecipientEmail] = useState(defaultRecipient);
  const [customMessage, setCustomMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [hasSmtp, setHasSmtp] = useState<boolean | null>(null);

  useEffect(() => {
    setRecipientEmail(defaultRecipient);
  }, [defaultRecipient, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/company/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (s) setHasSmtp(Boolean(s.smtpUser && s.hasSmtpPassword));
      })
      .catch(() => setHasSmtp(null));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch('/api/emails/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail,
          type: resolvedType,
          entityId: resolvedEntityId,
          customMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'envoi de l'e-mail.");
        setLoading(false);
        return;
      }

      setSuccessMsg(data.message || `E-mail envoyé à ${recipientEmail} !`);
      setTimeout(() => {
        setSuccessMsg(null);
        setCustomMessage('');
        onClose();
      }, 1800);
    } catch {
      setError('Erreur réseau ou serveur injoignable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm leading-tight">{title}</h3>
              <p className="text-[11px] text-slate-500">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-200/50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSend} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="recipient" className="text-xs font-bold text-slate-700">
              Adresse e-mail du destinataire *
            </Label>
            <Input
              id="recipient"
              type="email"
              required
              placeholder="client@entreprise.com"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="h-10 text-xs rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="message" className="text-xs font-bold text-slate-700">
              Message d&apos;accompagnement (Optionnel)
            </Label>
            <textarea
              id="message"
              rows={3}
              placeholder="Bonjour, veuillez trouver ci-joint votre document..."
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          {hasSmtp ? (
            <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-[11px] text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Envoi SMTP réel actif (avec pièce jointe PDF pour les factures).</span>
            </div>
          ) : (
            <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-center justify-between gap-2">
              <span>Mode local (SMTP non renseigné).</span>
              <Link
                href="/settings"
                onClick={onClose}
                className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline shrink-0"
              >
                <Settings className="w-3 h-3" />
                Configurer
              </Link>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
              Fermer
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={loading}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl px-4 flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{loading ? 'Envoi...' : "Envoyer l'E-mail"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
