'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  ArrowUpRight,
  FileText,
  Package,
  Layers,
  Briefcase,
  Building2,
  Plus,
  Clock,
  Users,
  Calendar,
  AlertTriangle,
  Database,
  CheckCircle2,
  Settings,
  Mail,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatFCFA, formatNumber } from '@/lib/utils';

interface ServiceStatItem {
  id: string;
  name: string;
  category: string;
  defaultPrice: number;
  totalCount: number;
  activeCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  revenue: number;
}

interface RecentClientSubEntry {
  id: string;
  serviceName: string;
  startDate: string;
  endDate: string;
  computedStatus: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'CANCELLED';
  daysRemaining: number;
  sellingPrice: number;
}

interface RecentClientSubItem {
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  hasSubscription: boolean;
  serviceName: string | null;
  startDate: string | null;
  endDate: string | null;
  computedStatus: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'CANCELLED' | null;
  daysRemaining: number | null;
  sellingPrice: number;
  subscriptions?: RecentClientSubEntry[];
}

interface DashboardClientProps {
  userName: string;
  isDemo?: boolean;
  companyName?: string;
  kpis: {
    revenue: number;
    receipts: number;
    outstandingDebts: number;
    expenses: number;
    salesCount: number;
  };
  sales: any[];
  subscriptions: any[];
  serviceStats: ServiceStatItem[];
  subSummary: {
    totalSubscriptions: number;
    activeCount: number;
    expiringSoonCount: number;
    expiredCount: number;
    totalRecurringRevenue: number;
    servicesCatalogCount: number;
  };
  recentClientSubs: RecentClientSubItem[];
  products: any[];
  quotes?: any[];
  chartData?: Array<{ mois: string; ca: number; encaissement: number }>;
  businessType?: string;
  enableInventory: boolean;
  enableDigitalSubs: boolean;
  enablePurchases?: boolean;
  enableQuotes?: boolean;
}

const subStatusBadge: Record<
  'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'CANCELLED',
  { label: string; cls: string }
> = {
  ACTIVE: { label: 'Actif', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  EXPIRING_SOON: { label: 'Expire bientôt', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  EXPIRED: { label: 'Expiré', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  CANCELLED: { label: 'Annulé', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export function DashboardClient({
  userName,
  isDemo = false,
  kpis,
  sales,
  subscriptions,
  serviceStats,
  subSummary,
  recentClientSubs,
  products,
  quotes = [],
  chartData = [],
  businessType = 'HYBRID',
  enableInventory,
  enableDigitalSubs,
  enablePurchases = true,
  enableQuotes = true,
}: DashboardClientProps) {
  const isSubsOnly =
    businessType === 'DIGITAL_SERVICES' ||
    (enableDigitalSubs && !enableInventory && !enablePurchases);
  const isRetailOnly =
    businessType === 'RETAIL' || (enableInventory && !enableDigitalSubs && !enableQuotes);
  const isConsultingOnly =
    businessType === 'CONSULTING' && !enableInventory && !enableDigitalSubs && !enablePurchases;

  const getDefaultPole = () => {
    if (isSubsOnly) return 'DIGITAL';
    if (isRetailOnly) return 'RETAIL';
    if (isConsultingOnly) return 'CONSULTING';
    return 'ALL';
  };

  const [activePole, setActivePole] = useState<'ALL' | 'RETAIL' | 'DIGITAL' | 'CONSULTING'>(
    getDefaultPole()
  );
  const [sendingReminders, setSendingReminders] = useState(false);
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);

  const handleTriggerReminders = async () => {
    setSendingReminders(true);
    setReminderMsg(null);
    try {
      const res = await fetch('/api/subscriptions/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: false }),
      });
      const data = await res.json();
      if (res.ok) {
        setReminderMsg(
          data.checked === 0
            ? 'Aucun abonnement à relancer (< 7j).'
            : `${data.sentCount} rappel(s) envoyé(s) · ${data.skippedAlreadyReminded || 0} déjà relancé(s) aujourd'hui.`
        );
      }
    } finally {
      setSendingReminders(false);
    }
  };

  useEffect(() => {
    setActivePole(getDefaultPole());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessType, enableInventory, enableDigitalSubs, enablePurchases]);

  const lowStockProducts = products.filter(
    (p) => Number(p.stockQuantity) <= Number(p.alertThreshold)
  );

  const displayChartData =
    chartData.length > 0
      ? chartData
      : [{ mois: 'En cours', ca: kpis.revenue || 0, encaissement: kpis.receipts || 0 }];

  const physicalInventoryValue = products.reduce(
    (acc, p) => acc + Number(p.stockQuantity) * Number(p.sellingPrice),
    0
  );
  const consultingQuotesValue = quotes.reduce((acc, q) => acc + Number(q.totalTTC || 0), 0);

  const physicalSalesTTC = sales.reduce((acc, s) => {
    return (
      acc +
      (s.items || [])
        .filter((it: any) => it.productId)
        .reduce((sum: number, it: any) => sum + Number(it.totalTTC || 0), 0)
    );
  }, 0);

  const digitalSalesTTC = sales.reduce((acc, s) => {
    return (
      acc +
      (s.items || [])
        .filter((it: any) => it.digitalServiceId)
        .reduce((sum: number, it: any) => sum + Number(it.totalTTC || 0), 0)
    );
  }, 0);

  const pctPhysical = kpis.revenue > 0 ? Math.round((physicalSalesTTC / kpis.revenue) * 100) : isDemo ? 42 : 0;
  const pctDigital = kpis.revenue > 0 ? Math.round((digitalSalesTTC / kpis.revenue) * 100) : isDemo ? 34 : 0;
  const pctConsulting = kpis.revenue > 0 ? Math.max(0, 100 - (pctPhysical + pctDigital)) : isDemo ? 24 : 0;

  const consolidatedMargin =
    kpis.revenue > 0
      ? Math.max(0, Math.round(((kpis.revenue - kpis.expenses) / kpis.revenue) * 1000) / 10)
      : isDemo
      ? 68.4
      : 0;

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white p-3 border border-slate-200 rounded-xl shadow-lg text-xs space-y-1">
          <p className="font-bold text-slate-800">{label}</p>
          <p className="text-indigo-600 font-semibold">CA Facturé : {formatFCFA(payload[0]?.value)}</p>
          <p className="text-emerald-600 font-semibold">Encaissements : {formatFCFA(payload[1]?.value)}</p>
        </div>
      );
    }
    return null;
  };

  const showPoleSwitcher = !isSubsOnly && !isRetailOnly && !isConsultingOnly;
  const showSubscriptionsDashboardBlock =
    enableDigitalSubs && (isSubsOnly || activePole === 'ALL' || activePole === 'DIGITAL');

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. Entête & Actions directes selon le profil */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Bonjour, {userName}
            </h1>
            {isSubsOnly && (
              <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-[10px]">
                Mode Abonnements
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isSubsOnly
              ? 'Suivi direct de vos offres (Netflix, Prime, Starlink...), clients actifs et expirations.'
              : 'Pilotage consolidé de votre activité en temps réel.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {enableDigitalSubs && (
            <Link href="/subscriptions?new=1">
              <Button className="bg-purple-600 hover:bg-purple-700 font-semibold text-xs text-white shadow-sm h-9">
                <Plus className="w-3.5 h-3.5 mr-1" />
                Nouvel abonnement
              </Button>
            </Link>
          )}
          <Link href="/clients?new=1">
            <Button
              variant={isSubsOnly ? 'outline' : 'default'}
              className={
                isSubsOnly
                  ? 'gap-1.5 font-semibold text-xs border-slate-200 h-9'
                  : 'bg-indigo-600 hover:bg-indigo-700 font-semibold text-xs shadow-sm h-9'
              }
            >
              <Users className="w-3.5 h-3.5 mr-1" />
              Nouveau client
            </Button>
          </Link>
          {isSubsOnly ? (
            <Link href="/subscriptions?tab=catalog">
              <Button variant="outline" className="gap-1.5 font-semibold text-xs border-purple-200 text-purple-700 h-9">
                <Database className="w-3.5 h-3.5" />
                Gérer les offres
              </Button>
            </Link>
          ) : (
            <>
              <Link href="/sales">
                <Button variant="outline" className="font-semibold text-xs border-slate-200 h-9">
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Nouvelle vente
                </Button>
              </Link>
              {enableQuotes && (
                <Link href="/documents">
                  <Button variant="outline" className="gap-1.5 font-semibold text-xs border-slate-200 h-9">
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    Créer un devis
                  </Button>
                </Link>
              )}
            </>
          )}
        </div>
      </div>

      {/* 2. SÉLECTEUR DE PÔLE (Uniquement si plusieurs pôles actifs) */}
      {showPoleSwitcher && (
        <div className="bg-white p-1.5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center gap-1.5 overflow-x-auto text-xs font-semibold whitespace-nowrap">
          <button
            onClick={() => setActivePole('ALL')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${
              activePole === 'ALL'
                ? 'bg-indigo-600 text-white shadow-sm font-bold'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Vue Consolidée</span>
          </button>

          {enableDigitalSubs && (
            <button
              onClick={() => setActivePole('DIGITAL')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${
                activePole === 'DIGITAL'
                  ? 'bg-purple-600 text-white shadow-sm font-bold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Abonnements &amp; Services</span>
            </button>
          )}

          {enableInventory && (
            <button
              onClick={() => setActivePole('RETAIL')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${
                activePole === 'RETAIL'
                  ? 'bg-indigo-600 text-white shadow-sm font-bold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Stocks Physiques</span>
              {lowStockProducts.length > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    activePole === 'RETAIL' ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {lowStockProducts.length}
                </span>
              )}
            </button>
          )}

          {enableQuotes && (
            <button
              onClick={() => setActivePole('CONSULTING')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${
                activePole === 'CONSULTING'
                  ? 'bg-blue-600 text-white shadow-sm font-bold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Devis &amp; Conseil</span>
            </button>
          )}
        </div>
      )}

      {/* 3. KPIS DYNAMIQUES SELON LE PROFIL */}
      {isSubsOnly || activePole === 'DIGITAL' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-purple-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Abonnements Actifs</div>
              <CardTitle className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {subSummary.activeCount} actif(s)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-purple-700 font-semibold flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>{subSummary.servicesCatalogCount} offre(s) dans le catalogue</span>
            </CardContent>
          </Card>

          <Card className="border-amber-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Échéances &amp; Expirations</div>
              <CardTitle className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                {subSummary.expiringSoonCount} bientôt · {subSummary.expiredCount} expiré(s)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] font-medium">
              {subSummary.expiringSoonCount + subSummary.expiredCount > 0 ? (
                <Link href="/subscriptions" className="text-rose-600 hover:underline flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>À renouveler ou relancer</span>
                </Link>
              ) : (
                <span className="text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Toutes les échéances sont à jour</span>
                </span>
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Revenu des Abonnements</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatFCFA(subSummary.totalRecurringRevenue)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500 font-medium">
              Sur {subSummary.totalSubscriptions} souscription(s) client
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Encaissements Totaux</div>
              <CardTitle className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
                {formatFCFA(kpis.receipts)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500 font-medium flex items-center justify-between">
              <span>Créances : {formatFCFA(kpis.outstandingDebts)}</span>
              <Link href="/settings" className="text-indigo-600 hover:underline flex items-center gap-0.5">
                <Settings className="w-3 h-3" /> Config
              </Link>
            </CardContent>
          </Card>
        </div>
      ) : activePole === 'ALL' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Chiffre d’affaires Global (TTC)</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatFCFA(kpis.revenue)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>{kpis.revenue > 0 ? 'Activité enregistrée' : 'Nouvel exercice'}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Encaissements réels</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatFCFA(kpis.receipts)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">
              Règlements encaissés
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Nombre de ventes</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatNumber(kpis.salesCount)} facturées
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">
              {subSummary.activeCount} abonnement(s) actif(s)
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Créances en attente</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatFCFA(kpis.outstandingDebts)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                <Clock className="w-3.5 h-3.5" />
                <span>Reste à recouvrer</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Charges d&apos;exploitation</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatFCFA(kpis.expenses)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">
              Dépenses validées
            </CardContent>
          </Card>
        </div>
      ) : activePole === 'RETAIL' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Valeur du Stock</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatFCFA(physicalInventoryValue)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">
              {products.length} références répertoriées
            </CardContent>
          </Card>
          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Seuil Critique</div>
              <CardTitle className="text-xl font-bold mt-1 text-slate-900">
                {lowStockProducts.length} article(s)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">
              {lowStockProducts.length > 0 ? 'Réapprovisionnement requis' : 'Niveaux OK'}
            </CardContent>
          </Card>
          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Ventes</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1">{sales.length}</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">Opérations enregistrées</CardContent>
          </Card>
          <Card className="border-slate-200/80 shadow-sm bg-white flex flex-col justify-center p-4">
            <Link href="/inventory">
              <Button className="w-full bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold">
                <Package className="w-4 h-4 mr-1.5" />
                Gérer le Stock
              </Button>
            </Link>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Volume Devis en Cours</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatFCFA(consultingQuotesValue)}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">
              {quotes.length} devis émis
            </CardContent>
          </Card>
          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Factures</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1">{sales.length} missions</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">Prestations &amp; Conseil</CardContent>
          </Card>
          <Card className="border-slate-200/80 shadow-sm bg-white">
            <CardHeader className="p-4 pb-2">
              <div className="text-xs text-slate-500 font-medium">Conversion Devis</div>
              <CardTitle className="text-xl font-bold text-slate-900 mt-1">
                {quotes.length > 0
                  ? `${Math.round(
                      (quotes.filter((q) => q.status === 'CONVERTI' || q.status === 'ACCEPTE').length /
                        quotes.length) *
                        100
                    )} %`
                  : '0 %'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-[11px] text-slate-500">Devis convertis</CardContent>
          </Card>
          <Card className="border-slate-200/80 shadow-sm bg-white flex flex-col justify-center p-4">
            <Link href="/documents">
              <Button className="w-full bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white">
                <FileText className="w-4 h-4 mr-1.5" />
                Émettre un Devis
              </Button>
            </Link>
          </Card>
        </div>
      )}

      {/* 4. BLOC DIRECT SUR VUE D'ENSEMBLE : STATISTIQUES PAR ABONNEMENT + CLIENTS RÉCENTS & EXPIRATIONS */}
      {showSubscriptionsDashboardBlock && (
        <div className="space-y-6">
          {/* A) Statistiques pour chaque type d'abonnement (Netflix, Prime, Starlink, Canva...) */}
          <Card className="border-purple-200/80 shadow-sm bg-white">
            <CardHeader className="p-5 pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-purple-600" />
                  <span>Statistiques par Abonnement &amp; Service</span>
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chaque service ajouté dans votre catalogue apparaît ici avec ses abonnés et revenus réels.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/subscriptions?tab=catalog">
                  <Button variant="outline" size="sm" className="text-xs border-purple-200 text-purple-700 hover:bg-purple-50 h-8">
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Ajouter un service (Netflix, Starlink...)
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-5">
              {serviceStats.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Aucun type d&apos;abonnement configuré pour le moment.{' '}
                  <Link href="/subscriptions?tab=catalog" className="text-purple-700 font-semibold underline">
                    Ajoutez votre premier service
                  </Link>
                  .
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {serviceStats.map((svc) => {
                    const sharePct =
                      subSummary.totalSubscriptions > 0
                        ? Math.round((svc.totalCount / subSummary.totalSubscriptions) * 100)
                        : 0;
                    return (
                      <Link
                        key={svc.id}
                        href={`/subscriptions?q=${encodeURIComponent(svc.name)}`}
                        className="group p-4 rounded-xl border border-slate-200/90 hover:border-purple-400 hover:bg-purple-50/30 transition-all space-y-2.5 bg-slate-50/40"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-purple-700 bg-purple-100/80 px-2 py-0.5 rounded-full">
                              {svc.category}
                            </span>
                            <h3 className="font-bold text-sm text-slate-900 mt-1.5 truncate group-hover:text-purple-800">
                              {svc.name}
                            </h3>
                          </div>
                          <span className="text-xs font-extrabold text-slate-900 tabular-nums shrink-0">
                            {svc.totalCount}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {svc.activeCount} actif(s)
                          </span>
                          {svc.expiringSoonCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              {svc.expiringSoonCount} bientôt
                            </span>
                          )}
                          {svc.expiredCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                              {svc.expiredCount} expiré(s)
                            </span>
                          )}
                        </div>

                        <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-purple-600 rounded-full transition-all"
                            style={{ width: `${Math.max(svc.totalCount > 0 ? 8 : 0, sharePct)}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/60">
                          <span className="text-slate-500">Revenu généré</span>
                          <span className="font-bold text-slate-900 tabular-nums">{formatFCFA(svc.revenue)}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* B) Clients récents, leurs abonnements et dates d'expiration */}
          <Card className="border-slate-200 shadow-sm bg-white overflow-hidden">
            <CardHeader className="p-5 pb-3 border-b border-slate-100 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  <span>Clients Récents, Abonnements &amp; Expirations</span>
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Visualisez directement chaque client, son service actif et sa date d&apos;échéance.
                </p>
                {reminderMsg && (
                  <p className="text-[11px] font-semibold text-emerald-700 mt-1">{reminderMsg}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {subSummary.expiringSoonCount + subSummary.expiredCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={sendingReminders}
                    onClick={handleTriggerReminders}
                    className="text-xs border-amber-200 text-amber-800 hover:bg-amber-50 h-8 gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {sendingReminders ? 'Envoi...' : 'Relancer expirations'}
                  </Button>
                )}
                <Link href="/subscriptions">
                  <Button variant="ghost" size="sm" className="text-purple-700 hover:text-purple-900 text-xs font-semibold">
                    Tout gérer &rarr;
                  </Button>
                </Link>
              </div>
            </CardHeader>

            {/* Mobile */}
            <div className="block md:hidden divide-y divide-slate-100">
              {recentClientSubs.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Aucun client enregistré pour le moment.
                </div>
              ) : (
                recentClientSubs.map((row) => {
                  const rowSubs = row.subscriptions || [];
                  const badge = row.computedStatus ? subStatusBadge[row.computedStatus] : null;
                  return (
                    <div key={row.customerId} className="p-4 space-y-2 bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-xs text-slate-900">{row.customerName}</div>
                          <div className="text-[11px] text-slate-500">
                            {rowSubs.length > 0 ? `${rowSubs.length} abonnement(s)` : 'Aucun abonnement'}
                          </div>
                        </div>
                        {badge && rowSubs.length <= 1 && (
                          <Badge variant="outline" className={`text-[10px] ${badge.cls}`}>
                            {badge.label}
                          </Badge>
                        )}
                      </div>
                      {rowSubs.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-slate-100">
                          {rowSubs.map((s) => (
                            <div key={s.id} className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-purple-700 truncate">{s.serviceName}</span>
                              <span className="font-bold text-slate-800 shrink-0">
                                Exp. {new Date(s.endDate).toLocaleDateString('fr-FR')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Client Récent</th>
                    <th className="py-3 px-4">Abonnement / Service</th>
                    <th className="py-3 px-4">Date Début</th>
                    <th className="py-3 px-4">Date d&apos;Expiration</th>
                    <th className="py-3 px-4 text-right">Montant</th>
                    <th className="py-3 px-4 text-center">Statut</th>
                    <th className="py-3 px-4 text-center">Accès Rapide</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {recentClientSubs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Aucun client enregistré. Commencez par{' '}
                        <Link href="/clients?new=1" className="text-indigo-600 font-semibold underline">
                          ajouter un client
                        </Link>
                        .
                      </td>
                    </tr>
                  ) : (
                    recentClientSubs.map((row) => {
                      const rowSubs = row.subscriptions || [];
                      const badge = row.computedStatus ? subStatusBadge[row.computedStatus] : null;

                      return (
                        <tr key={row.customerId} className="hover:bg-slate-50 transition-colors align-top">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{row.customerName}</div>
                            <div className="text-[11px] text-slate-400">
                              {row.customerPhone || row.customerEmail || '—'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {rowSubs.length > 0 ? (
                              <div className="space-y-1">
                                {rowSubs.map((sub) => (
                                  <div key={sub.id} className="font-semibold text-purple-800 flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0"></span>
                                    <span>{sub.serviceName}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">Sans abonnement</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            {rowSubs.length > 0 ? (
                              <div className="space-y-1">
                                {rowSubs.map((sub) => (
                                  <div key={sub.id}>
                                    {new Date(sub.startDate).toLocaleDateString('fr-FR', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {rowSubs.length > 0 ? (
                              <div className="space-y-1">
                                {rowSubs.map((sub) => {
                                  const countdown =
                                    sub.daysRemaining < 0
                                      ? `Expiré (${Math.abs(sub.daysRemaining)} j)`
                                      : sub.daysRemaining === 0
                                      ? "Expire aujourd'hui"
                                      : `Dans ${sub.daysRemaining} j`;
                                  return (
                                    <div key={sub.id} className="flex items-center gap-2">
                                      <span className="font-bold text-slate-900">
                                        {new Date(sub.endDate).toLocaleDateString('fr-FR', {
                                          day: 'numeric',
                                          month: 'short',
                                          year: 'numeric',
                                        })}
                                      </span>
                                      <span
                                        className={`text-[10px] font-semibold ${
                                          sub.daysRemaining < 0
                                            ? 'text-rose-600'
                                            : sub.daysRemaining <= 7
                                            ? 'text-amber-600'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        {countdown}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                            {row.hasSubscription ? formatFCFA(row.sellingPrice) : '—'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {rowSubs.length > 0 ? (
                              <div className="flex flex-col items-center gap-1">
                                {rowSubs.map((sub) => {
                                  const subB = subStatusBadge[sub.computedStatus];
                                  return subB ? (
                                    <Badge
                                      key={sub.id}
                                      variant="outline"
                                      className={`text-[10px] font-semibold py-0.5 px-2 ${subB.cls}`}
                                    >
                                      {subB.label}
                                    </Badge>
                                  ) : null;
                                })}
                              </div>
                            ) : badge ? (
                              <Badge variant="outline" className={`text-[10px] font-semibold py-0.5 px-2 ${badge.cls}`}>
                                {badge.label}
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px]">
                                Client
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Link
                              href={`/subscriptions?q=${encodeURIComponent(row.customerName)}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-purple-50 text-purple-700 hover:bg-purple-100 font-semibold text-[11px]"
                            >
                              {row.hasSubscription ? 'Gérer / Renouveler' : 'Attribuer Abo'}
                            </Link>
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
      )}

      {/* 5. GRAPHIQUE MENSUEL + RÉPARTITION ADAPTÉE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-slate-200 shadow-sm">
          <CardHeader className="p-5 flex flex-row items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">
                Évolution commerciale &amp; encaissements
              </CardTitle>
              <div className="text-xs text-slate-500 mt-0.5">
                Comparatif semestriel : Chiffre d&apos;affaires vs Encaissements effectifs (FCFA)
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                <span className="text-slate-600 font-medium">Facturé</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                <span className="text-slate-600 font-medium">Encaissé</span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-5">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart data={displayChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="mois"
                    tickLine={false}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tick={{ fill: '#64748B', fontSize: 11, fontWeight: 500 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#64748B', fontSize: 10 }}
                    tickFormatter={(val) => `${Math.round(val / 1000)}k`}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Bar dataKey="ca" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="encaissement" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Répartition stricte selon le mode */}
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="p-5 pb-2 border-b border-slate-100">
            <CardTitle className="text-sm font-semibold text-slate-900">
              {isSubsOnly ? 'Part des Abonnements' : "Répartition par Pôle d'Activité"}
            </CardTitle>
            <div className="text-xs text-slate-500 mt-0.5">
              {isSubsOnly ? 'Poids de chaque offre dans vos abonnés' : 'Ventilation du chiffre d’affaires'}
            </div>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            {isSubsOnly ? (
              <div className="space-y-3 text-xs">
                {serviceStats.length === 0 ? (
                  <p className="text-slate-400 italic">Aucun abonnement dans le catalogue.</p>
                ) : (
                  serviceStats.slice(0, 5).map((svc) => {
                    const pct =
                      subSummary.totalSubscriptions > 0
                        ? Math.round((svc.totalCount / subSummary.totalSubscriptions) * 100)
                        : 0;
                    return (
                      <div key={svc.id}>
                        <div className="flex justify-between text-slate-700 font-medium mb-1">
                          <span className="truncate pr-2">{svc.name}</span>
                          <span className="text-purple-700 font-bold shrink-0">
                            {svc.totalCount} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-purple-600 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="space-y-3.5 text-xs">
                {enableInventory && (
                  <div>
                    <div className="flex justify-between text-slate-700 font-medium mb-1">
                      <span className="flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-indigo-600" />
                        Commerce Physique
                      </span>
                      <span className="text-indigo-600 font-semibold">{pctPhysical}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${pctPhysical}%` }} />
                    </div>
                  </div>
                )}

                {enableDigitalSubs && (
                  <div>
                    <div className="flex justify-between text-slate-700 font-medium mb-1">
                      <span className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-purple-600" />
                        Abonnements Numériques
                      </span>
                      <span className="text-purple-600 font-semibold">{pctDigital}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-purple-600 rounded-full" style={{ width: `${pctDigital}%` }} />
                    </div>
                  </div>
                )}

                {enableQuotes && (
                  <div>
                    <div className="flex justify-between text-slate-700 font-medium mb-1">
                      <span className="flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-blue-600" />
                        Prestations &amp; Conseil
                      </span>
                      <span className="text-blue-600 font-semibold">{pctConsulting}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pctConsulting}%` }} />
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                  <span>Marge commerciale consolidée :</span>
                  <span className="font-semibold text-slate-900 text-xs tabular-nums">{consolidatedMargin} %</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 6. DERNIÈRES FACTURES (Masqué en mode Abonnements uniquement pour zéro encombrement) */}
      {!isSubsOnly && (
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="p-5 pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">
                Dernières Ventes &amp; Factures Commerciales
              </CardTitle>
              <div className="text-xs text-slate-500 mt-0.5">
                Historique récent synchronisé directement avec la base SQLite locale.
              </div>
            </div>
            <Link href="/sales">
              <Button variant="ghost" size="sm" className="text-indigo-600 hover:text-indigo-800 text-xs font-semibold">
                Tout voir &rarr;
              </Button>
            </Link>
          </CardHeader>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Réf Vente</th>
                  <th className="py-3 px-4">Facture</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4 text-right">Montant TTC</th>
                  <th className="py-3 px-4 text-center">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Aucune vente enregistrée pour le moment.
                    </td>
                  </tr>
                ) : (
                  sales.slice(0, 5).map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900">{sale.reference}</td>
                      <td className="py-3 px-4 font-semibold text-indigo-600">{sale.invoiceNumber || '—'}</td>
                      <td className="py-3 px-4 font-medium text-slate-800">{sale.customer?.name}</td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                        {formatFCFA(Number(sale.totalTTC))}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge
                          variant={sale.status === 'PAYEE' ? 'default' : 'secondary'}
                          className={`text-[10px] font-medium ${
                            sale.status === 'PAYEE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {sale.status === 'PAYEE' ? 'Payée' : sale.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="block md:hidden divide-y divide-slate-100">
            {sales.slice(0, 5).map((sale) => (
              <div key={sale.id} className="p-3.5 space-y-1.5 bg-white">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">{sale.invoiceNumber || sale.reference}</span>
                  <span className="font-bold text-slate-900 tabular-nums">{formatFCFA(Number(sale.totalTTC))}</span>
                </div>
                <div className="text-[11px] text-slate-500">{sale.customer?.name || 'Client Direct'}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
