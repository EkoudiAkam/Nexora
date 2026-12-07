'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Plus,
  Search,
  Phone,
  Mail,
  MapPin,
  Pencil,
  Trash2,
  Layers,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { CreateCustomerDrawer, type CustomerEditable } from '@/components/drawers/CreateCustomerDrawer';
import { formatFCFA } from '@/lib/utils';

interface CustomerItem {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  sales: Array<{ totalTTC: number | string; status: string }>;
  subscriptions: Array<{
    id: string;
    serviceName?: string | null;
    startDate: string;
    endDate: string;
    sellingPrice?: number | string;
    status: string;
    digitalService?: { name: string } | null;
    account?: { service?: { name: string } | null } | null;
  }>;
}

export function ClientsClient({ initialCustomers }: { initialCustomers: CustomerItem[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerEditable | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingSubId, setDeletingSubId] = useState<string | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearchTerm(q);
    if (searchParams.get('new') === '1') {
      setEditingCustomer(null);
      setIsDrawerOpen(true);
    }
  }, [searchParams]);

  const filtered = initialCustomers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.email && c.email.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.phone && c.phone.includes(searchTerm))
  );

  const handleDelete = async (c: CustomerItem) => {
    const confirmMsg =
      c.subscriptions.length > 0
        ? `Supprimer le client "${c.name}" ainsi que ses ${c.subscriptions.length} abonnement(s) ?`
        : `Supprimer le client "${c.name}" ?`;
    if (!confirm(confirmMsg)) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/customers/${c.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Impossible de supprimer ce client.');
        return;
      }
      router.refresh();
    } catch {
      setActionError('Erreur lors de la suppression.');
    }
  };

  const handleDeleteSub = async (customerName: string, subId: string, subName: string) => {
    if (!confirm(`Supprimer l'abonnement "${subName}" de ${customerName} ?`)) return;
    setActionError(null);
    setDeletingSubId(subId);
    try {
      const res = await fetch(`/api/subscriptions/${subId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Impossible de supprimer l'abonnement.");
        return;
      }
      router.refresh();
    } catch {
      setActionError("Erreur lors de la suppression de l'abonnement.");
    } finally {
      setDeletingSubId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Répertoire Clients</h1>
          <p className="text-xs text-slate-500 mt-1">
            Fiches clients, coordonnées de contact et suivi de leurs abonnements ou services actifs
          </p>
        </div>

        <Button
          onClick={() => {
            setEditingCustomer(null);
            setIsDrawerOpen(true);
          }}
          className="bg-indigo-600 hover:bg-indigo-700 font-semibold text-xs text-white shadow-sm"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Nouveau Client
        </Button>
      </div>

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="font-bold hover:underline">
            Fermer
          </button>
        </div>
      )}

      {/* Barre de recherche */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
        <Input
          placeholder="Rechercher par nom, email ou téléphone..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9 h-9 text-xs bg-white border-slate-200"
        />
      </div>

      {/* Grille des fiches clients */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.length === 0 ? (
          <div className="col-span-full py-12 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">
            Aucun client trouvé.
          </div>
        ) : (
          filtered.map((c) => {
            const totalSales = c.sales
              .filter((s) => s.status !== 'ANNULEE')
              .reduce((acc, s) => acc + Number(s.totalTTC), 0);
            const totalSubs = c.subscriptions
              .filter((sub) => sub.status !== 'CANCELLED')
              .reduce((acc, sub) => acc + Number(sub.sellingPrice || 0), 0);
            const totalSpent = c.sales.length > 0 ? Math.max(totalSales, totalSubs) : totalSubs;
            const activeCount = c.subscriptions.length;

            return (
              <Card key={c.id} className="border-slate-200/80 shadow-sm hover:border-indigo-200 transition-colors">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-700 font-bold text-sm flex items-center justify-center border border-indigo-100 shrink-0">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 text-sm truncate">{c.name}</h3>
                        <p className="text-[11px] text-slate-400">
                          {c.sales.length} facture(s) · {activeCount} abo(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCustomer(c);
                          setIsDrawerOpen(true);
                        }}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                        title="Modifier / Ajouter ou gérer les abonnements"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Supprimer le client"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{c.phone || 'Non renseigné'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{c.email || 'Aucun email'}</span>
                    </div>
                    {c.address && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{c.address}</span>
                      </div>
                    )}
                  </div>

                  {/* Liste complète des abonnements du client */}
                  {c.subscriptions.length > 0 ? (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                      {c.subscriptions.map((sub) => {
                        const subLabel =
                          sub.serviceName ||
                          sub.digitalService?.name ||
                          sub.account?.service?.name ||
                          'Abonnement';
                        const isSubExpired = new Date(sub.endDate) < new Date();
                        const subPrice = Number(sub.sellingPrice || 0);

                        return (
                          <div
                            key={sub.id}
                            className="p-2 rounded-xl bg-purple-50/70 border border-purple-200/80 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <Layers className="w-3 h-3 text-purple-600 shrink-0" />
                                <span className="font-bold text-slate-800 truncate">{subLabel}</span>
                              </div>
                              {subPrice > 0 && (
                                <div className="text-[10px] text-slate-500 pl-4 font-medium tabular-nums">
                                  {formatFCFA(subPrice)}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <Badge
                                variant="outline"
                                className={`text-[10px] flex items-center gap-1 ${
                                  isSubExpired
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                <Calendar className="w-2.5 h-2.5" />
                                Exp. {new Date(sub.endDate).toLocaleDateString('fr-FR')}
                              </Badge>
                              <button
                                type="button"
                                disabled={deletingSubId === sub.id}
                                onClick={() => handleDeleteSub(c.name, sub.id, subLabel)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors disabled:opacity-50"
                                title={`Supprimer ${subLabel}`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-400 italic">
                      Aucun abonnement actif
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 text-[11px]">Total Encaissé / Facturé :</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatFCFA(totalSpent)}</span>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      <CreateCustomerDrawer
        isOpen={isDrawerOpen}
        customer={editingCustomer}
        onClose={() => {
          setIsDrawerOpen(false);
          setEditingCustomer(null);
        }}
        onRefresh={() => router.refresh()}
        onSuccess={() => {
          setIsDrawerOpen(false);
          setEditingCustomer(null);
          router.refresh();
        }}
      />
    </div>
  );
}
