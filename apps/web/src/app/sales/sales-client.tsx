'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Plus,
  Search,
  ArrowDownToLine,
  Mail,
  Ban,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { CreateSaleDrawer } from '@/components/drawers/CreateSaleDrawer';
import { SendEmailModal } from '@/components/modals/SendEmailModal';
import { formatFCFA } from '@/lib/utils';

interface SaleRecord {
  id: string;
  reference: string;
  invoiceNumber?: string | null;
  createdAt: string;
  totalTTC: number | string;
  paidAmount: number | string;
  remainingBalance: number | string;
  status: string;
  customer?: { name: string; email?: string | null } | null;
  creditNotes?: Array<{ reference: string }>;
}

const statusMap: Record<string, { label: string; style: string }> = {
  PAYEE: { label: 'Payée', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PARTIELLEMENT_PAYEE: { label: 'Partielle', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  CONFIRMEE: { label: 'Confirmée', style: 'bg-blue-50 text-blue-700 border-blue-200' },
  BROUILLON: { label: 'Brouillon', style: 'bg-slate-100 text-slate-600 border-slate-200' },
  ANNULEE: { label: 'Annulée (Avoir)', style: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export function SalesClient({
  initialSales,
  customers,
  products,
  businessType = 'HYBRID',
}: {
  initialSales: SaleRecord[];
  customers: Array<{ id: string; name: string }>;
  products: Array<{ sku: string; name: string; price: number }>;
  businessType?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
  const [isSaleDrawerOpen, setIsSaleDrawerOpen] = useState(false);
  const [selectedSaleForEmail, setSelectedSaleForEmail] = useState<SaleRecord | null>(null);

  // Modal annulation / avoir
  const [cancellingSale, setCancellingSale] = useState<SaleRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('Annulation commerciale / Erreur de saisie');
  const [cancelLoading, setCancelLoading] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearchTerm(q);
  }, [searchParams]);

  const filtered = initialSales.filter(
    (s) =>
      s.reference.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.invoiceNumber && s.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (s.customer?.name && s.customer.name.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingSale) return;
    setCancelLoading(true);
    setBanner(null);

    try {
      const res = await fetch(`/api/sales/${cancellingSale.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ ok: false, msg: data.error || "Impossible d'annuler cette vente." });
        setCancellingSale(null);
        return;
      }

      setBanner({
        ok: true,
        msg: `Facture annulée et avoir ${data.creditNote?.reference || ''} émis avec succès.`,
      });
      setCancellingSale(null);
      router.refresh();
    } catch {
      setBanner({ ok: false, msg: 'Erreur réseau lors de l\'annulation.' });
    } finally {
      setCancelLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Ventes &amp; Facturation</h1>
          <p className="text-xs text-slate-500 mt-1">
            Registre des factures commerciales OHADA, encaissements, avoirs et envoi client
          </p>
        </div>

        <Button
          onClick={() => setIsSaleDrawerOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-700 font-semibold text-xs text-white shadow-sm"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Nouvelle Vente
        </Button>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {banner.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{banner.msg}</span>
        </div>
      )}

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
        <Input
          placeholder="Rechercher par N° facture ou client..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9 h-9 text-xs bg-white border-slate-200"
        />
      </div>

      <Card className="border-slate-200/80 shadow-sm overflow-hidden">
        {/* Mobile */}
        <div className="block md:hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Aucune facture enregistrée.
            </div>
          ) : (
            filtered.map((s) => {
              const st = statusMap[s.status] || {
                label: s.status,
                style: 'bg-slate-100 text-slate-700 border-slate-200',
              };
              return (
                <div key={s.id} className="p-4 space-y-2.5 bg-white">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 text-xs block">
                        {s.invoiceNumber || s.reference}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {s.customer?.name || 'Client'} · {new Date(s.createdAt).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                    <Badge variant="outline" className={`text-[10px] ${st.style}`}>
                      {st.label}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Total TTC</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatFCFA(Number(s.totalTTC))}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`/api/sales/${s.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold text-[11px]"
                      >
                        <ArrowDownToLine className="w-3 h-3" />
                        PDF
                      </a>
                      <button
                        type="button"
                        onClick={() => setSelectedSaleForEmail(s)}
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-700"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </button>
                      {s.status !== 'ANNULEE' && (
                        <button
                          type="button"
                          onClick={() => setCancellingSale(s)}
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-600"
                          title="Annuler / Émettre avoir"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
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
                <th className="py-3 px-4">Référence</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Total TTC</th>
                <th className="py-3 px-4 text-right">Reste à Payer</th>
                <th className="py-3 px-4 text-center">Statut</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Aucune vente trouvée.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const st = statusMap[s.status] || {
                    label: s.status,
                    style: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{s.invoiceNumber || s.reference}</div>
                        {s.creditNotes && s.creditNotes.length > 0 && (
                          <div className="text-[10px] text-rose-600 font-semibold">
                            Avoir {s.creditNotes[0].reference}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{s.customer?.name || 'Client'}</td>
                      <td className="py-3 px-4 text-slate-500">
                        {new Date(s.createdAt).toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                        {formatFCFA(Number(s.totalTTC))}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-600">
                        {formatFCFA(Number(s.remainingBalance))}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant="outline" className={`text-[10px] font-medium py-0.5 px-2 ${st.style}`}>
                          {st.label}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <a
                            href={`/api/sales/${s.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold text-[11px]"
                            title="Télécharger facture PDF"
                          >
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                            PDF
                          </a>
                          <button
                            type="button"
                            onClick={() => setSelectedSaleForEmail(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
                            title="Envoyer facture par e-mail"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            Email
                          </button>
                          {s.status !== 'ANNULEE' && (
                            <button
                              type="button"
                              onClick={() => setCancellingSale(s)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-[11px]"
                              title="Annuler la facture et générer un avoir"
                            >
                              <Ban className="w-3 h-3" />
                              Avoir
                            </button>
                          )}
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

      <CreateSaleDrawer
        isOpen={isSaleDrawerOpen}
        onClose={() => setIsSaleDrawerOpen(false)}
        onSuccess={() => {
          setIsSaleDrawerOpen(false);
          router.refresh();
        }}
        customers={customers}
        products={products}
        businessType={businessType}
      />

      <SendEmailModal
        isOpen={!!selectedSaleForEmail}
        onClose={() => setSelectedSaleForEmail(null)}
        emailType="CUSTOMER_INVOICE"
        defaultRecipient={selectedSaleForEmail?.customer?.email || ''}
        entityId={selectedSaleForEmail?.id}
      />

      {/* Modal Annulation / Émission Avoir */}
      {cancellingSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/60">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Annuler {cancellingSale.invoiceNumber || cancellingSale.reference}
                </h3>
                <p className="text-[11px] text-rose-700">Génère un avoir comptable et remet en stock si applicable</p>
              </div>
              <button onClick={() => setCancellingSale(null)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmCancel} className="p-5 space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Motif d&apos;annulation / avoir *</Label>
                <Input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setCancellingSale(null)} className="text-xs">
                  Retour
                </Button>
                <Button type="submit" size="sm" disabled={cancelLoading} className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">
                  {cancelLoading ? 'Annulation...' : "Confirmer l'avoir"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
