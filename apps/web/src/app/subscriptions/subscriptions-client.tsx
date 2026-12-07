'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { addMonths, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Plus,
  Search,
  KeyRound,
  ShieldCheck,
  Mail,
  RefreshCw,
  Trash2,
  Pencil,
  Layers,
  CalendarClock,
  X,
  AlertCircle,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { RevealSecretModal } from '@/components/modals/RevealSecretModal';
import { SendEmailModal } from '@/components/modals/SendEmailModal';
import { formatFCFA } from '@/lib/utils';

interface AssignmentItem {
  id: string;
  customerId: string;
  digitalServiceId?: string | null;
  serviceName?: string | null;
  resolvedServiceName: string;
  startDate: string;
  endDate: string;
  durationMonths: number;
  sellingPrice: number;
  status: string;
  computedStatus: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'CANCELLED';
  daysRemaining: number;
  notes?: string | null;
  customer?: { id: string; name: string; email?: string | null };
  account?: {
    id: string;
    accountIdentifier: string;
    profileName?: string | null;
    service?: { name: string; category: string };
  };
}

interface DigitalServiceItem {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  defaultPrice: number;
  defaultDurationMonths: number;
  active: boolean;
  _count: { accounts: number; assignments: number };
}

interface CustomerOption {
  id: string;
  name: string;
  email?: string | null;
}

const statusBadgeMap: Record<
  AssignmentItem['computedStatus'],
  { label: string; className: string }
> = {
  ACTIVE: {
    label: 'Actif',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  EXPIRING_SOON: {
    label: 'Expire bientôt',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  EXPIRED: {
    label: 'Expiré',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  CANCELLED: {
    label: 'Annulé',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export function SubscriptionsClient({
  initialAssignments,
  initialServices,
  customers,
  businessType = 'HYBRID',
  businessName = 'Mon Entreprise',
}: {
  initialAssignments: AssignmentItem[];
  initialServices: DigitalServiceItem[];
  customers: CustomerOption[];
  businessType?: string;
  businessName?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<'assignments' | 'catalog'>('assignments');
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED'>('ALL');

  const [selectedSubReveal, setSelectedSubReveal] = useState<{ id: string; serviceName: string } | null>(null);
  const [emailSub, setEmailSub] = useState<AssignmentItem | null>(null);

  // Drawer Création Nouvel Abonnement Client
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [assignCustomerId, setAssignCustomerId] = useState(customers[0]?.id || '');
  const [assignServiceId, setAssignServiceId] = useState(initialServices[0]?.id || '__NEW__');
  const [assignCustomName, setAssignCustomName] = useState('');
  const [assignUseCurrentDate, setAssignUseCurrentDate] = useState(true);
  const [assignStartDate, setAssignStartDate] = useState<Date | undefined>(new Date());
  const [assignDurationMonths, setAssignDurationMonths] = useState(1);
  const [assignEndDate, setAssignEndDate] = useState<Date | undefined>(addMonths(new Date(), 1));
  const [assignPrice, setAssignPrice] = useState(
    initialServices[0] && Number(initialServices[0].defaultPrice) > 0
      ? String(initialServices[0].defaultPrice)
      : ''
  );
  const [assignPaymentChoice, setAssignPaymentChoice] = useState('PAID:MOBILE_MONEY');
  const [assignAccountId, setAssignAccountId] = useState('');
  const [assignPassword, setAssignPassword] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Drawer Édition / Renouvellement Abonnement existant
  const [editingSub, setEditingSub] = useState<AssignmentItem | null>(null);
  const [editStartDate, setEditStartDate] = useState<Date | undefined>();
  const [editEndDate, setEditEndDate] = useState<Date | undefined>();
  const [editPrice, setEditPrice] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Formulaire Catalogue des Abonnements (BD)
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [editingService, setEditingService] = useState<DigitalServiceItem | null>(null);
  const [svcName, setSvcName] = useState('');
  const [svcCategory, setSvcCategory] = useState('Licence logicielle');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcDuration, setSvcDuration] = useState('1');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcSaving, setSvcSaving] = useState(false);
  const [svcError, setSvcError] = useState<string | null>(null);
  const [remindingAll, setRemindingAll] = useState(false);
  const [reminderFeedback, setReminderFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearchTerm(q);
    if (searchParams.get('tab') === 'catalog') {
      setActiveTab('catalog');
    }
    if (searchParams.get('new') === '1') {
      openNewAssign();
    }
  }, [searchParams]);

  const filtered = initialAssignments.filter((a) => {
    const matchesSearch =
      a.resolvedServiceName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.customer?.name && a.customer.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (a.account?.accountIdentifier &&
        a.account.accountIdentifier.toLowerCase().includes(searchTerm.toLowerCase()));

    if (!matchesSearch) return false;
    if (statusFilter === 'ALL') return true;
    return a.computedStatus === statusFilter;
  });

  const activeCount = initialAssignments.filter((a) => a.computedStatus === 'ACTIVE').length;
  const expiringCount = initialAssignments.filter((a) => a.computedStatus === 'EXPIRING_SOON').length;
  const expiredCount = initialAssignments.filter((a) => a.computedStatus === 'EXPIRED').length;
  const totalValue = initialAssignments
    .filter((a) => a.computedStatus !== 'CANCELLED')
    .reduce((acc, a) => acc + Number(a.sellingPrice || 0), 0);

  const openNewAssign = () => {
    const now = new Date();
    const defaultSvc = initialServices[0];
    const months = defaultSvc?.defaultDurationMonths || 1;
    setAssignCustomerId(customers[0]?.id || '');
    setAssignServiceId(defaultSvc?.id || '__NEW__');
    setAssignCustomName('');
    setAssignUseCurrentDate(true);
    setAssignStartDate(now);
    setAssignDurationMonths(months);
    setAssignEndDate(addMonths(now, months));
    setAssignPrice(
      defaultSvc && Number(defaultSvc.defaultPrice) > 0 ? String(defaultSvc.defaultPrice) : ''
    );
    setAssignAccountId('');
    setAssignPassword('');
    setAssignError(null);
    setIsAssignOpen(true);
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignCustomerId) {
      setAssignError('Veuillez sélectionner un client.');
      return;
    }
    if (assignServiceId === '__NEW__' && !assignCustomName.trim()) {
      setAssignError("Veuillez saisir le nom du service.");
      return;
    }

    setAssignSaving(true);
    setAssignError(null);
    try {
      const res = await fetch('/api/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: assignCustomerId,
          serviceId: assignServiceId !== '__NEW__' ? assignServiceId : null,
          customServiceName: assignServiceId === '__NEW__' ? assignCustomName.trim() : null,
          useCurrentDate: assignUseCurrentDate,
          startDate: (assignUseCurrentDate ? new Date() : assignStartDate || new Date()).toISOString(),
          endDate: (assignEndDate || addMonths(new Date(), assignDurationMonths)).toISOString(),
          durationMonths: assignDurationMonths,
          sellingPrice: Number(assignPrice) || 0,
          paymentStatus: assignPaymentChoice === 'PENDING' ? 'PENDING' : 'PAID',
          paymentMethod: assignPaymentChoice.includes(':') ? assignPaymentChoice.split(':')[1] : 'MOBILE_MONEY',
          accountIdentifier: assignAccountId.trim() || null,
          password: assignPassword.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAssignError(data.error || "Erreur lors de l'attribution.");
        setAssignSaving(false);
        return;
      }
      setIsAssignOpen(false);
      router.refresh();
    } catch {
      setAssignError('Erreur réseau.');
    } finally {
      setAssignSaving(false);
    }
  };

  const openEditAssignment = (sub: AssignmentItem) => {
    setEditingSub(sub);
    setEditStartDate(new Date(sub.startDate));
    setEditEndDate(new Date(sub.endDate));
    setEditPrice(String(sub.sellingPrice));
  };

  const handleUpdateAssignment = async (renewMonths?: number) => {
    if (!editingSub) return;
    setEditSaving(true);
    try {
      const payload: Record<string, any> = renewMonths
        ? { renewMonths }
        : {
            startDate: editStartDate?.toISOString(),
            endDate: editEndDate?.toISOString(),
            sellingPrice: Number(editPrice) || 0,
          };
      const res = await fetch(`/api/subscriptions/${editingSub.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setEditingSub(null);
        router.refresh();
      }
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteAssignment = async (sub: AssignmentItem) => {
    if (!confirm(`Supprimer l'abonnement "${sub.resolvedServiceName}" de ${sub.customer?.name || 'ce client'} ?`)) return;
    const res = await fetch(`/api/subscriptions/${sub.id}`, { method: 'DELETE' });
    if (res.ok) router.refresh();
  };

  const openCatalogModal = (svc: DigitalServiceItem | null = null) => {
    setEditingService(svc);
    setSvcName(svc?.name || '');
    setSvcCategory(svc?.category || 'Licence logicielle');
    setSvcPrice(svc ? String(svc.defaultPrice) : '');
    setSvcDuration(svc ? String(svc.defaultDurationMonths) : '1');
    setSvcDesc(svc?.description || '');
    setSvcError(null);
    setIsCatalogOpen(true);
  };

  const handleSaveCatalogService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcName.trim()) {
      setSvcError("Le nom du type d'abonnement est requis.");
      return;
    }
    setSvcSaving(true);
    setSvcError(null);
    try {
      const endpoint = editingService ? `/api/digital-services/${editingService.id}` : '/api/digital-services';
      const method = editingService ? 'PATCH' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: svcName.trim(),
          category: svcCategory.trim() || 'Abonnement Numérique',
          defaultPrice: Number(svcPrice) || 0,
          defaultDurationMonths: Math.max(1, Number(svcDuration) || 1),
          description: svcDesc.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSvcError(data.error || 'Erreur lors de la sauvegarde.');
        setSvcSaving(false);
        return;
      }
      setIsCatalogOpen(false);
      router.refresh();
    } catch {
      setSvcError('Erreur réseau.');
    } finally {
      setSvcSaving(false);
    }
  };

  const handleDeleteCatalogService = async (svc: DigitalServiceItem) => {
    if (!confirm(`Supprimer "${svc.name}" du catalogue des abonnements ?`)) return;
    const res = await fetch(`/api/digital-services/${svc.id}`, { method: 'DELETE' });
    if (res.ok) router.refresh();
  };

  const handleSendAllReminders = async () => {
    setRemindingAll(true);
    setReminderFeedback(null);
    try {
      const res = await fetch('/api/subscriptions/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReminderFeedback({ ok: false, msg: data.error || 'Erreur lors de la relance.' });
        return;
      }
      if (data.checked === 0) {
        setReminderFeedback({
          ok: true,
          msg: 'Aucun abonnement à relancer pour le moment (toutes les échéances sont > 7 jours).',
        });
      } else {
        setReminderFeedback({
          ok: true,
          msg: `${data.sentCount} rappel(s) envoyé(s) par e-mail · ${data.skippedAlreadyReminded || 0} déjà relancé(s) aujourd'hui · ${data.skippedNoEmail || 0} sans adresse e-mail.`,
        });
      }
    } catch {
      setReminderFeedback({ ok: false, msg: 'Erreur réseau.' });
    } finally {
      setRemindingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {businessType === 'DIGITAL_SERVICES'
              ? `Abonnements & Licences — ${businessName}`
              : 'Abonnements Clients & Catalogue'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Suivi des clients, dates d&apos;expiration, rappels et gestion continue de vos types d&apos;abonnements en BD
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={handleSendAllReminders}
            disabled={remindingAll}
            className="text-xs font-semibold border-amber-200 text-amber-800 hover:bg-amber-50"
          >
            <Mail className="w-3.5 h-3.5 mr-1.5" />
            {remindingAll ? 'Envoi rappels...' : 'Relancer les expirations'}
          </Button>
          <Button
            variant="outline"
            onClick={() => openCatalogModal(null)}
            className="text-xs font-semibold border-purple-200 text-purple-700 hover:bg-purple-50"
          >
            <Database className="w-3.5 h-3.5 mr-1.5" />
            Ajouter un type d&apos;abonnement
          </Button>
          <Button
            onClick={openNewAssign}
            className="bg-indigo-600 hover:bg-indigo-700 font-semibold text-xs text-white shadow-sm"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Nouvel Abonnement Client
          </Button>
        </div>
      </div>

      {reminderFeedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
            reminderFeedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {reminderFeedback.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{reminderFeedback.msg}</span>
          </div>
          <button onClick={() => setReminderFeedback(null)} className="text-[11px] underline">
            Fermer
          </button>
        </div>
      )}

      {/* KPI Synthèse */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-slate-200/80 shadow-sm">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Actifs</span>
            <div className="text-2xl font-bold text-emerald-700 mt-1">{activeCount}</div>
          </CardContent>
        </Card>
        <Card className="border-amber-200/80 bg-amber-50/30 shadow-sm">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-amber-800 uppercase">Expirent (&le; 7j)</span>
            <div className="text-2xl font-bold text-amber-700 mt-1">{expiringCount}</div>
          </CardContent>
        </Card>
        <Card className="border-rose-200/80 bg-rose-50/30 shadow-sm">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-rose-700 uppercase">Expirés</span>
            <div className="text-2xl font-bold text-rose-600 mt-1">{expiredCount}</div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 shadow-sm">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Volume Suivi</span>
            <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {formatFCFA(totalValue)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Onglets */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('assignments')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'assignments'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Clients &amp; Échéances ({initialAssignments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'catalog'
                ? 'bg-white text-purple-700 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Catalogue des Abonnements BD ({initialServices.length})
          </button>
        </div>

        <div className="hidden md:flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-700 rounded-full text-[11px] font-semibold border border-purple-200">
          <ShieldCheck className="w-3.5 h-3.5" />
          Coffre AES-256-GCM
        </div>
      </div>

      {activeTab === 'assignments' ? (
        <div className="space-y-4">
          {/* Recherche & filtres */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <Input
                placeholder="Rechercher un client ou un service..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-9 text-xs bg-white border-slate-200"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'ALL', label: 'Tous' },
                  { key: 'ACTIVE', label: 'Actifs' },
                  { key: 'EXPIRING_SOON', label: 'Expire bientôt' },
                  { key: 'EXPIRED', label: 'Expirés' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    statusFilter === f.key
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <Card className="border-slate-200/80 shadow-sm overflow-hidden">
            {/* Mobile Cards */}
            <div className="block md:hidden divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 italic">
                  Aucun abonnement client trouvé.
                </div>
              ) : (
                filtered.map((sub) => {
                  const badge = statusBadgeMap[sub.computedStatus];
                  const remLabel =
                    sub.daysRemaining < 0
                      ? `Expiré depuis ${Math.abs(sub.daysRemaining)} j`
                      : sub.daysRemaining === 0
                      ? "Expire aujourd'hui"
                      : `${sub.daysRemaining} j restant(s)`;

                  return (
                    <div key={sub.id} className="p-4 space-y-2.5 bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 text-xs block truncate">
                            {sub.customer?.name || 'Client'}
                          </span>
                          <span className="text-[11px] font-semibold text-purple-700">
                            {sub.resolvedServiceName}
                          </span>
                        </div>
                        <Badge variant="outline" className={`text-[10px] ${badge.className}`}>
                          {badge.label}
                        </Badge>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Début :</span>
                          <span>{new Date(sub.startDate).toLocaleDateString('fr-FR')}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Expiration :</span>
                          <span className="font-bold text-slate-900">
                            {new Date(sub.endDate).toLocaleDateString('fr-FR')} ({remLabel})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <span className="font-bold text-slate-900 text-xs tabular-nums">
                          {formatFCFA(Number(sub.sellingPrice))}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEditAssignment(sub)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold text-[11px]"
                          >
                            Renouveler
                          </button>
                          {sub.account && (
                            <button
                              onClick={() =>
                                setSelectedSubReveal({ id: sub.id, serviceName: sub.resolvedServiceName })
                              }
                              className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 font-semibold text-[11px]"
                            >
                              Clés
                            </button>
                          )}
                          <button
                            onClick={() => setEmailSub(sub)}
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-700"
                            title="Envoyer rappel email"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Abonnement / Service</th>
                    <th className="py-3 px-4">Date Début</th>
                    <th className="py-3 px-4">Date Expiration</th>
                    <th className="py-3 px-4 text-right">Tarif</th>
                    <th className="py-3 px-4 text-center">Statut</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 italic">
                        Aucun abonnement enregistré.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((sub) => {
                      const badge = statusBadgeMap[sub.computedStatus];
                      const remLabel =
                        sub.daysRemaining < 0
                          ? `Expiré depuis ${Math.abs(sub.daysRemaining)} j`
                          : sub.daysRemaining === 0
                          ? "Aujourd'hui"
                          : `Dans ${sub.daysRemaining} j`;

                      return (
                        <tr key={sub.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{sub.customer?.name || 'Client'}</div>
                            {sub.customer?.email && (
                              <div className="text-[11px] text-slate-400">{sub.customer.email}</div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2 font-semibold text-purple-800">
                              <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                              <span>{sub.resolvedServiceName}</span>
                            </div>
                            {sub.account?.accountIdentifier && (
                              <div className="text-[10px] font-mono text-slate-400 ml-4">
                                {sub.account.accountIdentifier}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            {new Date(sub.startDate).toLocaleDateString('fr-FR', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">
                              {new Date(sub.endDate).toLocaleDateString('fr-FR', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </div>
                            <div
                              className={`text-[10px] font-semibold ${
                                sub.daysRemaining < 0
                                  ? 'text-rose-600'
                                  : sub.daysRemaining <= 7
                                  ? 'text-amber-600'
                                  : 'text-slate-400'
                              }`}
                            >
                              {remLabel}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                            {formatFCFA(Number(sub.sellingPrice))}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Badge variant="outline" className={`text-[10px] font-semibold py-0.5 px-2 ${badge.className}`}>
                              {badge.label}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => openEditAssignment(sub)}
                                className="inline-flex items-center gap-1 text-[11px] text-indigo-700 hover:bg-indigo-100 font-semibold bg-indigo-50 px-2.5 py-1 rounded-md transition-colors"
                                title="Renouveler ou modifier les dates"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Gérer
                              </button>
                              <button
                                onClick={() => setEmailSub(sub)}
                                className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700"
                                title="Envoyer un rappel par email"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </button>
                              {sub.account && (
                                <button
                                  onClick={() =>
                                    setSelectedSubReveal({ id: sub.id, serviceName: sub.resolvedServiceName })
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] text-purple-700 hover:bg-purple-100 font-semibold bg-purple-50 px-2 py-1 rounded-md"
                                  title="Déchiffrer les accès AES-256"
                                >
                                  <KeyRound className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                onClick={() => handleDeleteAssignment(sub)}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                title="Supprimer l'abonnement"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : (
        /* TAB 2 : CATALOGUE CONTINU DES ABONNEMENTS EN BASE DE DONNÉES */
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Layers className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-xs font-bold text-slate-900">
                  Catalogue des Types d&apos;Abonnements &amp; Services (Base SQLite)
                </h2>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Ajoutez continuellement vos offres ici. Elles seront immédiatement sélectionnables lors de la création de chaque client.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => openCatalogModal(null)}
              className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shrink-0"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Ajouter au catalogue
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {initialServices.map((svc) => (
              <Card key={svc.id} className="border-slate-200/80 shadow-sm hover:border-purple-200 transition-colors">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Badge variant="outline" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200 mb-1.5">
                        {svc.category}
                      </Badge>
                      <h3 className="font-bold text-sm text-slate-900 truncate">{svc.name}</h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => openCatalogModal(svc)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                        title="Modifier"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteCatalogService(svc)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {svc.description && (
                    <p className="text-[11px] text-slate-500 line-clamp-2">{svc.description}</p>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Tarif standard</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatFCFA(Number(svc.defaultPrice))} / {svc.defaultDurationMonths} mois
                      </span>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                      {svc._count.assignments} client(s)
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Drawer : Nouvel Abonnement Client */}
      {isAssignOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex justify-end animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-md h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Attribuer un Abonnement</h3>
                  <p className="text-[11px] text-slate-500">Client, type de service &amp; calendrier</p>
                </div>
              </div>
              <button onClick={() => setIsAssignOpen(false)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAssignment} className="flex-1 overflow-y-auto p-5 space-y-4">
              {assignError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{assignError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Client *</Label>
                <select
                  value={assignCustomerId}
                  onChange={(e) => setAssignCustomerId(e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Type d&apos;abonnement / service *</Label>
                <select
                  value={assignServiceId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAssignServiceId(val);
                    const found = initialServices.find((s) => s.id === val);
                    if (found) {
                      setAssignPrice(String(found.defaultPrice));
                      setAssignDurationMonths(found.defaultDurationMonths);
                      const base = assignUseCurrentDate ? new Date() : assignStartDate || new Date();
                      setAssignEndDate(addMonths(base, found.defaultDurationMonths));
                    }
                  }}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                >
                  {initialServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatFCFA(s.defaultPrice)})
                    </option>
                  ))}
                  <option value="__NEW__">+ Nouveau type d&apos;abonnement...</option>
                </select>
              </div>

              {assignServiceId === '__NEW__' && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Nom du nouvel abonnement *</Label>
                  <Input
                    value={assignCustomName}
                    onChange={(e) => setAssignCustomName(e.target.value)}
                    placeholder="Ex: Adobe Creative Cloud"
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Date de début</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      setAssignUseCurrentDate(true);
                      setAssignStartDate(now);
                      setAssignEndDate(addMonths(now, assignDurationMonths));
                    }}
                    className={`py-2 px-3 rounded-xl border text-[11px] font-semibold ${
                      assignUseCurrentDate
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Aujourd&apos;hui ({format(new Date(), 'dd MMM', { locale: fr })})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignUseCurrentDate(false)}
                    className={`py-2 px-3 rounded-xl border text-[11px] font-semibold ${
                      !assignUseCurrentDate
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Calendrier personnalisé
                  </button>
                </div>
              </div>

              {!assignUseCurrentDate && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Date début (Calendrier shadcn)</Label>
                  <DatePicker
                    date={assignStartDate}
                    onSelect={(d) => {
                      setAssignStartDate(d);
                      if (d) setAssignEndDate(addMonths(d, assignDurationMonths));
                    }}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-slate-700">Date d&apos;expiration (Calendrier)</Label>
                  <div className="flex gap-1">
                    {[1, 3, 6, 12].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setAssignDurationMonths(m);
                          const base = assignUseCurrentDate ? new Date() : assignStartDate || new Date();
                          setAssignEndDate(addMonths(base, m));
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          assignDurationMonths === m
                            ? 'bg-purple-600 text-white border-purple-600'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
                <DatePicker date={assignEndDate} onSelect={setAssignEndDate} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Tarif facturé (FCFA)</Label>
                  <Input
                    type="number"
                    value={assignPrice}
                    onChange={(e) => setAssignPrice(e.target.value)}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Règlement Finance</Label>
                  <select
                    value={assignPaymentChoice}
                    onChange={(e) => setAssignPaymentChoice(e.target.value)}
                    className="flex h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                  >
                    <option value="PAID:MOBILE_MONEY">Payé (Mobile Money)</option>
                    <option value="PAID:CASH">Payé (Espèces)</option>
                    <option value="PAID:BANK_TRANSFER">Payé (Virement / Carte)</option>
                    <option value="PENDING">À encaisser plus tard</option>
                  </select>
                </div>
              </div>
              <p className="text-[10px] text-slate-500">
                Encaissement comptabilisé automatiquement dans Finance (Paiements &amp; Rapports).
              </p>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Login accès (Optionnel)</Label>
                  <Input
                    value={assignAccountId}
                    onChange={(e) => setAssignAccountId(e.target.value)}
                    placeholder="user@service.com"
                    className="h-8 text-xs rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Mot de passe AES</Label>
                  <Input
                    type="password"
                    value={assignPassword}
                    onChange={(e) => setAssignPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-8 text-xs rounded-lg"
                  />
                </div>
              </div>
            </form>

            <div className="p-5 border-t border-slate-100 flex justify-end gap-2 bg-slate-50/70">
              <Button variant="outline" size="sm" onClick={() => setIsAssignOpen(false)} className="text-xs">
                Annuler
              </Button>
              <Button
                size="sm"
                onClick={handleCreateAssignment}
                disabled={assignSaving}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                {assignSaving ? 'Enregistrement...' : 'Enregistrer'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal : Renouveler / Ajuster dates abonnement */}
      {editingSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Gérer l&apos;abonnement — {editingSub.customer?.name}
                </h3>
                <p className="text-[11px] text-purple-700 font-semibold">{editingSub.resolvedServiceName}</p>
              </div>
              <button onClick={() => setEditingSub(null)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold text-slate-700">Renouvellement rapide</Label>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 3, 12].map((m) => (
                    <Button
                      key={m}
                      type="button"
                      variant="outline"
                      disabled={editSaving}
                      onClick={() => handleUpdateAssignment(m)}
                      className="text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                    >
                      + {m} mois
                    </Button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold text-slate-700">Date début (Calendrier)</Label>
                  <DatePicker date={editStartDate} onSelect={setEditStartDate} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold text-slate-700">Date d&apos;expiration (Calendrier)</Label>
                  <DatePicker date={editEndDate} onSelect={setEditEndDate} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold text-slate-700">Tarif (FCFA)</Label>
                  <Input
                    type="number"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 flex justify-end gap-2 bg-slate-50/70">
              <Button variant="outline" size="sm" onClick={() => setEditingSub(null)} className="text-xs">
                Fermer
              </Button>
              <Button
                size="sm"
                disabled={editSaving}
                onClick={() => handleUpdateAssignment()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                {editSaving ? 'Mise à jour...' : 'Sauvegarder les dates'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal : Ajouter / Éditer un Type d'Abonnement dans la BD */}
      {isCatalogOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  {editingService ? "Modifier le type d'abonnement" : 'Nouvel Abonnement dans le Catalogue BD'}
                </h3>
              </div>
              <button onClick={() => setIsCatalogOpen(false)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCatalogService} className="p-5 space-y-3.5">
              {svcError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs">
                  {svcError}
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Nom du service / abonnement *</Label>
                <Input
                  value={svcName}
                  onChange={(e) => setSvcName(e.target.value)}
                  placeholder="Ex: IPTV Premium, Adobe Pro, Hébergement Web..."
                  required
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Catégorie</Label>
                <Input
                  value={svcCategory}
                  onChange={(e) => setSvcCategory(e.target.value)}
                  placeholder="Ex: Licence logicielle, Streaming, Support IT"
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-slate-700">Prix par défaut (FCFA)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={svcPrice}
                    onChange={(e) => setSvcPrice(e.target.value)}
                    placeholder="15000"
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-slate-700">Durée par défaut (mois)</Label>
                  <Input
                    type="number"
                    min="1"
                    value={svcDuration}
                    onChange={(e) => setSvcDuration(e.target.value)}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Description (Optionnel)</Label>
                <Input
                  value={svcDesc}
                  onChange={(e) => setSvcDesc(e.target.value)}
                  placeholder="Détails de l'offre..."
                  className="h-9 text-xs rounded-xl"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsCatalogOpen(false)} className="text-xs">
                  Annuler
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={svcSaving}
                  className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {svcSaving ? 'Enregistrement...' : 'Enregistrer en BD'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedSubReveal && (
        <RevealSecretModal
          isOpen={!!selectedSubReveal}
          onClose={() => setSelectedSubReveal(null)}
          subId={selectedSubReveal.id}
          serviceName={selectedSubReveal.serviceName}
        />
      )}

      {emailSub && (
        <SendEmailModal
          isOpen={!!emailSub}
          onClose={() => setEmailSub(null)}
          defaultRecipient={emailSub.customer?.email || ''}
          emailType="SUBSCRIPTION_EXPIRY"
          entityId={emailSub.id}
          title={`Rappel Expiration : ${emailSub.resolvedServiceName}`}
          description={`Prévenir ${emailSub.customer?.name || 'le client'} de l'échéance du ${new Date(
            emailSub.endDate
          ).toLocaleDateString('fr-FR')}`}
        />
      )}
    </div>
  );
}
