'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Package,
  Layers,
  Receipt,
  TrendingUp,
  CheckCircle2,
  Database,
  Download,
  ShieldCheck,
  Mail,
  Send,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  Save,
  RefreshCw,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface SettingsClientProps {
  initialSettings: any;
}

function inferSmtpFromEmail(email: string) {
  const domain = email.trim().toLowerCase().split('@')[1] || '';
  if (domain === 'gmail.com' || domain === 'googlemail.com') return { host: 'smtp.gmail.com', port: '465' };
  if (['outlook.com', 'hotmail.com', 'hotmail.fr', 'live.com', 'live.fr', 'msn.com'].includes(domain)) {
    return { host: 'smtp.office365.com', port: '587' };
  }
  if (domain === 'yahoo.com' || domain === 'yahoo.fr') return { host: 'smtp.mail.yahoo.com', port: '465' };
  if (['icloud.com', 'me.com'].includes(domain)) return { host: 'smtp.mail.me.com', port: '587' };
  return null;
}

const BUSINESS_MODES = [
  {
    key: 'DIGITAL_SERVICES' as const,
    title: 'Abonnements & Services uniquement',
    desc: 'Affiche uniquement les abonnements (Netflix, Prime, Starlink...), clients, expirations et paiements sans aucun encombrement stock/achats.',
    icon: Layers,
    activeCls: 'border-purple-600 bg-purple-50/70 ring-2 ring-purple-500/20',
    iconCls: 'text-purple-600',
    flags: { enableInventory: false, enableDigitalSubs: true, enablePurchases: false, enableQuotes: false },
  },
  {
    key: 'RETAIL' as const,
    title: 'Commerce Physique & Stocks',
    desc: 'Gestion des stocks physiques, seuils d\'alerte, achats et fournisseurs.',
    icon: Package,
    activeCls: 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-500/20',
    iconCls: 'text-indigo-600',
    flags: { enableInventory: true, enableDigitalSubs: false, enablePurchases: true, enableQuotes: true },
  },
  {
    key: 'CONSULTING' as const,
    title: 'Prestations & Facturation',
    desc: 'Devis, factures d\'honoraires et encaissements, sans gestion de stock.',
    icon: Receipt,
    activeCls: 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20',
    iconCls: 'text-blue-600',
    flags: { enableInventory: false, enableDigitalSubs: false, enablePurchases: false, enableQuotes: true },
  },
  {
    key: 'HYBRID' as const,
    title: 'Hybride / Tous les modules',
    desc: 'Active l\'ensemble des modules physiques, abonnements numériques et financiers.',
    icon: TrendingUp,
    activeCls: 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20',
    iconCls: 'text-emerald-600',
    flags: { enableInventory: true, enableDigitalSubs: true, enablePurchases: true, enableQuotes: true },
  },
];

export function SettingsClient({ initialSettings }: SettingsClientProps) {
  const router = useRouter();

  const [businessName, setBusinessName] = useState(initialSettings?.businessName || 'Mon Entreprise');
  const [legalName, setLegalName] = useState(initialSettings?.legalName || '');
  const [phone, setPhone] = useState(initialSettings?.phone || '');
  const [companyEmail, setCompanyEmail] = useState(initialSettings?.email || '');
  const [address, setAddress] = useState(initialSettings?.address || '');
  const [currency, setCurrency] = useState(initialSettings?.currency || 'FCFA');
  const [defaultVatRate, setDefaultVatRate] = useState(Number(initialSettings?.defaultVatRate ?? 18.0));

  const [businessType, setBusinessType] = useState<'RETAIL' | 'DIGITAL_SERVICES' | 'CONSULTING' | 'HYBRID'>(
    initialSettings?.businessType || 'HYBRID'
  );
  const [enableInventory, setEnableInventory] = useState(initialSettings?.enableInventory ?? true);
  const [enableDigitalSubs, setEnableDigitalSubs] = useState(initialSettings?.enableDigitalSubs ?? true);
  const [enablePurchases, setEnablePurchases] = useState(initialSettings?.enablePurchases ?? true);
  const [enableQuotes, setEnableQuotes] = useState(initialSettings?.enableQuotes ?? true);

  // Configuration E-mail SMTP
  const [smtpUser, setSmtpUser] = useState(initialSettings?.smtpUser || '');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [hasSmtpPassword, setHasSmtpPassword] = useState(Boolean(initialSettings?.hasSmtpPassword));
  const [smtpHost, setSmtpHost] = useState(initialSettings?.smtpHost || '');
  const [smtpPort, setSmtpPort] = useState(String(initialSettings?.smtpPort || 465));
  const [smtpFromName, setSmtpFromName] = useState(
    initialSettings?.smtpFromName || initialSettings?.businessName || ''
  );
  const [showSmtpPass, setShowSmtpPass] = useState(false);

  const [testRecipient, setTestRecipient] = useState(initialSettings?.smtpUser || initialSettings?.email || '');
  const [testingEmail, setTestingEmail] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasDesktopUpdater, setHasDesktopUpdater] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    const desktopApi = (window as any)?.nexoraDesktop;
    if (desktopApi?.isDesktop && typeof desktopApi.checkForUpdates === 'function') {
      setHasDesktopUpdater(true);
    }
  }, []);

  const handleCheckUpdates = async () => {
    const desktopApi = (window as any)?.nexoraDesktop;
    if (!desktopApi?.checkForUpdates) return;
    setCheckingUpdate(true);
    try {
      await desktopApi.checkForUpdates();
    } finally {
      setCheckingUpdate(false);
    }
  };

  const persistSettings = async (override?: Partial<Record<string, any>>, customMsg?: string) => {
    setSaving(true);
    setStatusMessage(null);
    setSaveError(null);

    try {
      const payload: Record<string, any> = {
        businessName: businessName.trim() || 'Mon Entreprise',
        legalName: legalName.trim() || null,
        phone: phone.trim() || null,
        email: companyEmail.trim() || null,
        address: address.trim() || null,
        currency,
        defaultVatRate: Number(defaultVatRate) || 0,
        businessType,
        enableInventory,
        enableDigitalSubs,
        enablePurchases,
        enableQuotes,
        smtpUser: smtpUser.trim() || null,
        smtpHost: smtpHost.trim() || null,
        smtpPort: Number(smtpPort) || 465,
        smtpFromName: smtpFromName.trim() || businessName.trim() || 'NEXORA',
        ...override,
      };
      if (smtpPassword.trim()) {
        payload.smtpPassword = smtpPassword.trim();
      }

      const res = await fetch('/api/company/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || 'Erreur lors de la sauvegarde');
        return false;
      }

      setHasSmtpPassword(Boolean(data.hasSmtpPassword));
      setSmtpPassword('');
      setStatusMessage(customMsg || 'Paramètres enregistrés et appliqués immédiatement !');

      // Notifier instantanément AppShell / Sidebar / QuickActions et rafraîchir les pages serveur
      window.dispatchEvent(new CustomEvent('nexora:settings-updated', { detail: data }));
      router.refresh();
      return true;
    } catch (e: any) {
      setSaveError(e?.message || 'Erreur réseau');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSelectMode = async (mode: (typeof BUSINESS_MODES)[number]) => {
    setBusinessType(mode.key);
    setEnableInventory(mode.flags.enableInventory);
    setEnableDigitalSubs(mode.flags.enableDigitalSubs);
    setEnablePurchases(mode.flags.enablePurchases);
    setEnableQuotes(mode.flags.enableQuotes);

    await persistSettings(
      {
        businessType: mode.key,
        ...mode.flags,
      },
      `Mode « ${mode.title} » activé ! Le menu et le tableau de bord ont été adaptés.`
    );
  };

  const handleToggleFlag = async (
    field: 'enableInventory' | 'enableDigitalSubs' | 'enablePurchases' | 'enableQuotes',
    value: boolean
  ) => {
    if (field === 'enableInventory') setEnableInventory(value);
    if (field === 'enableDigitalSubs') setEnableDigitalSubs(value);
    if (field === 'enablePurchases') setEnablePurchases(value);
    if (field === 'enableQuotes') setEnableQuotes(value);

    await persistSettings({ [field]: value }, 'Module mis à jour et appliqué immédiatement.');
  };

  const handleSmtpEmailChange = (val: string) => {
    setSmtpUser(val);
    if (!testRecipient) setTestRecipient(val);
    const inferred = inferSmtpFromEmail(val);
    if (inferred) {
      setSmtpHost(inferred.host);
      setSmtpPort(inferred.port);
    }
  };

  const handleTestSmtp = async () => {
    setTestingEmail(true);
    setTestResult(null);
    try {
      const okSave = await persistSettings(undefined, 'Configuration SMTP sauvegardée.');
      if (!okSave) {
        setTestingEmail(false);
        return;
      }

      const res = await fetch('/api/emails/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientEmail: testRecipient || smtpUser }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResult({ ok: false, msg: data.error || 'Échec du test SMTP.' });
      } else {
        setTestResult({ ok: true, msg: data.message });
      }
    } catch {
      setTestResult({ ok: false, msg: 'Impossible de contacter le serveur SMTP.' });
    } finally {
      setTestingEmail(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-10">
      {/* Barre supérieure sticky avec bouton d'enregistrement direct */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sticky top-0 z-20 bg-slate-50/95 backdrop-blur py-2 border-b border-slate-200/70">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Paramètres &amp; Profil Métier</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Chaque changement de profil s&apos;applique instantanément dans la base SQLite et l&apos;interface.
          </p>
        </div>
        <Button
          onClick={() => persistSettings()}
          disabled={saving}
          className="bg-indigo-600 hover:bg-indigo-700 text-xs font-bold shrink-0 gap-1.5"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Application...' : 'Enregistrer tout'}
        </Button>
      </div>

      {statusMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {saveError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Profil Métier avec sauvegarde instantanée */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Mode d&apos;Activité (Cliquez pour activer immédiatement)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {BUSINESS_MODES.map((m) => {
              const Icon = m.icon;
              const isSelected = businessType === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  disabled={saving}
                  onClick={() => handleSelectMode(m)}
                  className={`p-4 rounded-xl border text-left transition-all relative ${
                    isSelected ? m.activeCls : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Icon className={`w-5 h-5 ${m.iconCls}`} />
                    {isSelected && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">
                        Actif
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-xs text-slate-900">{m.title}</div>
                  <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">{m.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl space-y-3">
            <div className="font-semibold text-xs text-slate-800">Personnalisation fine des modules :</div>

            <label className="flex items-center justify-between text-xs py-1 cursor-pointer">
              <div>
                <span className="font-bold text-slate-900">Abonnements &amp; Services Numériques</span>
                <p className="text-[11px] text-slate-500">
                  Suivi des abonnements clients, dates d&apos;expiration, statistiques par offre et coffre AES-256.
                </p>
              </div>
              <input
                type="checkbox"
                checked={enableDigitalSubs}
                onChange={(e) => handleToggleFlag('enableDigitalSubs', e.target.checked)}
                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
              />
            </label>

            <label className="flex items-center justify-between text-xs py-1 cursor-pointer">
              <div>
                <span className="font-bold text-slate-900">Gestion des Stocks Physiques</span>
                <p className="text-[11px] text-slate-500">Catalogue produits physiques et alertes de réapprovisionnement.</p>
              </div>
              <input
                type="checkbox"
                checked={enableInventory}
                onChange={(e) => handleToggleFlag('enableInventory', e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
            </label>

            <label className="flex items-center justify-between text-xs py-1 cursor-pointer">
              <div>
                <span className="font-bold text-slate-900">Achats &amp; Fournisseurs</span>
                <p className="text-[11px] text-slate-500">Bons de commande fournisseurs et réceptions en stock.</p>
              </div>
              <input
                type="checkbox"
                checked={enablePurchases}
                onChange={(e) => handleToggleFlag('enablePurchases', e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
            </label>

            <label className="flex items-center justify-between text-xs py-1 cursor-pointer">
              <div>
                <span className="font-bold text-slate-900">Devis Commerciaux</span>
                <p className="text-[11px] text-slate-500">Création et conversion de devis clients.</p>
              </div>
              <input
                type="checkbox"
                checked={enableQuotes}
                onChange={(e) => handleToggleFlag('enableQuotes', e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Informations Entreprise & Devise */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-sm">Informations Entreprise &amp; Facturation</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => persistSettings(undefined, 'Informations entreprise enregistrées !')}
            disabled={saving}
            className="h-8 text-xs font-semibold"
          >
            Enregistrer ces infos
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Nom commercial *</Label>
              <Input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Ex: Nexora Stream Pro"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Raison sociale (affichée sur PDF)</Label>
              <Input
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Ex: Nexora Services SARL"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Téléphone entreprise</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+221 77 000 00 00"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Email de contact (sur factures)</Label>
              <Input
                type="email"
                value={companyEmail}
                onChange={(e) => setCompanyEmail(e.target.value)}
                placeholder="contact@monentreprise.com"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-xs">Adresse complète</Label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ville, Quartier, Pays"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Devise Principale</Label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="FCFA">FCFA (Franc CFA - XOF / XAF)</option>
                <option value="EUR">EUR (€ - Euro)</option>
                <option value="USD">USD ($ - Dollar US)</option>
                <option value="MAD">MAD (Dirham Marocain)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Taux de TVA Standard (%)</Label>
              <Input
                type="number"
                value={defaultVatRate}
                onChange={(e) => setDefaultVatRate(Number(e.target.value))}
                className="text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Messagerie E-mail SMTP */}
      <Card className="border-indigo-200/80 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-indigo-600" />
              <CardTitle className="text-sm">Configuration E-mail Professionnel (SMTP)</CardTitle>
            </div>
            {hasSmtpPassword && smtpUser ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" />
                Mot de passe enregistré (AES-256)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                Prêt — Renseignez votre email + code d&apos;application
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Adresse E-mail d&apos;envoi (Gmail, Outlook, Pro...)</Label>
              <Input
                type="email"
                value={smtpUser}
                onChange={(e) => handleSmtpEmailChange(e.target.value)}
                placeholder="ex: votre.entreprise@gmail.com"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Code d&apos;application / Mot de passe SMTP</Label>
              <div className="relative">
                <Input
                  type={showSmtpPass ? 'text' : 'password'}
                  value={smtpPassword}
                  onChange={(e) => setSmtpPassword(e.target.value)}
                  placeholder={hasSmtpPassword ? '•••••••• (laisser vide pour conserver)' : 'Ex: xxxx xxxx xxxx xxxx'}
                  className="text-xs pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowSmtpPass(!showSmtpPass)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                >
                  {showSmtpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Nom d&apos;expéditeur affiché au client</Label>
              <Input
                value={smtpFromName}
                onChange={(e) => setSmtpFromName(e.target.value)}
                placeholder="Ex: Service Facturation NEXORA"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1.5">
                <Label className="text-xs">Serveur SMTP (auto-détecté)</Label>
                <Input
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.gmail.com"
                  className="text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Port</Label>
                <Input
                  type="number"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  placeholder="465"
                  className="text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
            <Input
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder="Destinataire du test (ex: vous@gmail.com)"
              className="h-9 text-xs flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleTestSmtp}
              disabled={testingEmail || saving}
              className="h-9 text-xs font-semibold border-indigo-200 text-indigo-700 hover:bg-indigo-50 shrink-0 flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              {testingEmail ? 'Vérification SMTP...' : "Sauvegarder & Tester l'envoi"}
            </Button>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
                testResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{testResult.msg}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sauvegarde SQLite */}
      <Card className="border-emerald-200/80 shadow-sm bg-gradient-to-br from-white to-emerald-50/30">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600" />
              <CardTitle className="text-sm">Sauvegarde Base de Données (SQLite Locale)</CardTitle>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" /> Intégrité Garantie
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Téléchargez une sauvegarde autonome de votre base locale{' '}
            <span className="font-mono font-bold text-slate-800">SQLite (.db)</span> incluant clients, abonnements, factures et secrets AES-256.
          </p>
          <a
            href="/api/admin/backup"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Télécharger une sauvegarde complète (.db)</span>
          </a>
        </CardContent>
      </Card>

      {/* Mises à jour logicielles (Desktop uniquement) */}
      {hasDesktopUpdater && (
        <Card className="border-indigo-200/80 shadow-sm bg-white">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-indigo-600" />
              <CardTitle className="text-sm">Mises à jour automatiques (Desktop)</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              Vérifiez manuellement si une nouvelle version de NEXORA est disponible en ligne. Vos données locales ne sont jamais supprimées lors d&apos;une mise à jour.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={handleCheckUpdates}
              disabled={checkingUpdate}
              className="text-xs font-semibold border-indigo-200 text-indigo-700 hover:bg-indigo-50 shrink-0 gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              {checkingUpdate ? 'Vérification...' : 'Vérifier les mises à jour'}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
