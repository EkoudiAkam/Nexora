'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Plus,
  Building2,
  PackageCheck,
  X,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { formatFCFA } from '@/lib/utils';

interface SupplierItem {
  id: string;
  name: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
}

interface PurchaseOrderItem {
  id: string;
  reference: string;
  status: string;
  totalAmount: number | string;
  createdAt: string;
  supplier?: { name: string } | null;
  items: Array<{ id: string; productName: string; quantityOrdered: number | string }>;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  purchasePrice: number | string;
}

export function PurchasesClient({
  initialSuppliers,
  initialPurchases,
  products,
}: {
  initialSuppliers: SupplierItem[];
  initialPurchases: PurchaseOrderItem[];
  products: ProductOption[];
}) {
  const router = useRouter();

  // Drawer Nouveau Fournisseur
  const [isSupplierOpen, setIsSupplierOpen] = useState(false);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supSaving, setSupSaving] = useState(false);

  // Drawer Passer Commande
  const [isOrderOpen, setIsOrderOpen] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState(initialSuppliers[0]?.id || '');
  const [orderItems, setOrderItems] = useState<
    Array<{ productId: string; productName: string; quantityOrdered: number; unitPrice: number }>
  >([
    products[0]
      ? {
          productId: products[0].id,
          productName: products[0].name,
          quantityOrdered: 5,
          unitPrice: Number(products[0].purchasePrice) || 0,
        }
      : { productId: '', productName: 'Article approvisionnement', quantityOrdered: 1, unitPrice: 10000 },
  ]);
  const [orderSaving, setOrderSaving] = useState(false);

  const [receivingId, setReceivingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    setSupSaving(true);
    setBanner(null);

    try {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: supName.trim(),
          contactName: supContact.trim() || null,
          phone: supPhone.trim() || null,
          email: supEmail.trim() || null,
          address: supAddress.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ ok: false, msg: data.error || 'Erreur création fournisseur.' });
        return;
      }

      setSupName('');
      setSupContact('');
      setSupPhone('');
      setSupEmail('');
      setSupAddress('');
      setIsSupplierOpen(false);
      setBanner({ ok: true, msg: `Fournisseur "${data.name}" enregistré !` });
      router.refresh();
    } finally {
      setSupSaving(false);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierId || orderItems.length === 0) {
      setBanner({ ok: false, msg: 'Veuillez choisir un fournisseur et au moins un article.' });
      return;
    }

    setOrderSaving(true);
    setBanner(null);
    try {
      const res = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: selectedSupplierId,
          items: orderItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ ok: false, msg: data.error || 'Erreur création commande.' });
        return;
      }
      setIsOrderOpen(false);
      setBanner({ ok: true, msg: `Commande ${data.reference} créée !` });
      router.refresh();
    } finally {
      setOrderSaving(false);
    }
  };

  const handleReceiveStock = async (po: PurchaseOrderItem) => {
    if (!confirm(`Réceptionner la commande ${po.reference} et incrémenter le stock automatiquement ?`)) return;
    setReceivingId(po.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/purchases/${po.id}/receive`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ ok: false, msg: data.error || 'Échec de réception.' });
        return;
      }
      setBanner({
        ok: true,
        msg: `Commande ${po.reference} réceptionnée ! Stocks mis à jour automatiquement.`,
      });
      router.refresh();
    } finally {
      setReceivingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Achats &amp; Fournisseurs</h1>
          <p className="text-xs text-slate-500 mt-1">
            Commandes fournisseurs, réceptions automatisées en stock et répertoire des partenaires
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setIsSupplierOpen(true)}
            className="text-xs font-semibold"
          >
            <Building2 className="w-3.5 h-3.5 mr-1.5" />
            Nouveau Fournisseur
          </Button>
          <Button
            onClick={() => {
              setSelectedSupplierId(initialSuppliers[0]?.id || '');
              setIsOrderOpen(true);
            }}
            className="bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Passer Commande
          </Button>
        </div>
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

      {/* Répertoire Fournisseurs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {initialSuppliers.map((sup) => (
          <Card key={sup.id} className="border-slate-200/80 shadow-sm">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-sm shrink-0">
                  <Building2 className="w-4 h-4 text-slate-500" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 text-sm truncate">{sup.name}</h3>
                  <p className="text-[11px] text-slate-500 truncate">{sup.contactName || 'Contact principal'}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">{sup.phone || sup.email || '—'}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Bons de commande */}
      <Card className="border-slate-200/80 shadow-sm overflow-hidden">
        <CardHeader className="pb-2 border-b border-slate-100">
          <CardTitle className="text-sm font-semibold text-slate-900">Bons de Commande Fournisseurs</CardTitle>
        </CardHeader>

        {/* Mobile */}
        <div className="block md:hidden divide-y divide-slate-100">
          {initialPurchases.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Aucune commande fournisseur enregistrée.
            </div>
          ) : (
            initialPurchases.map((po) => (
              <div key={po.id} className="p-4 space-y-2.5 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 text-xs block">{po.reference}</span>
                    <span className="text-[11px] text-slate-500">{po.supplier?.name || 'Fournisseur'}</span>
                  </div>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      po.status === 'RECEPTIONNE'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {po.status === 'RECEPTIONNE' ? 'Réceptionnée' : po.status}
                  </Badge>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatFCFA(Number(po.totalAmount))}
                  </span>
                  {po.status !== 'RECEPTIONNE' && po.status !== 'ANNULE' && (
                    <button
                      onClick={() => handleReceiveStock(po)}
                      disabled={receivingId === po.id}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold text-[11px]"
                    >
                      {receivingId === po.id ? '...' : 'Réceptionner stock'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">Référence</th>
                <th className="py-3 px-4">Fournisseur</th>
                <th className="py-3 px-4">Articles</th>
                <th className="py-3 px-4">Date Commande</th>
                <th className="py-3 px-4 text-right">Montant Total</th>
                <th className="py-3 px-4 text-center">Statut</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {initialPurchases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Aucune commande fournisseur enregistrée.
                  </td>
                </tr>
              ) : (
                initialPurchases.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">{po.reference}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{po.supplier?.name}</td>
                    <td className="py-3 px-4 text-slate-500">{po.items.length} ligne(s)</td>
                    <td className="py-3 px-4 text-slate-500">
                      {new Date(po.createdAt).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                      {formatFCFA(Number(po.totalAmount))}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-medium py-0.5 px-2 ${
                          po.status === 'RECEPTIONNE'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {po.status === 'RECEPTIONNE' ? 'Réceptionnée' : 'En attente'}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {po.status !== 'RECEPTIONNE' && po.status !== 'ANNULE' ? (
                        <button
                          onClick={() => handleReceiveStock(po)}
                          disabled={receivingId === po.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-[11px]"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          {receivingId === po.id ? 'Réception...' : 'Réceptionner le stock'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">Clôturée</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Drawer Nouveau Fournisseur */}
      {isSupplierOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">Nouveau Fournisseur</h3>
              </div>
              <button onClick={() => setIsSupplierOpen(false)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSupplier} className="flex-1 overflow-y-auto p-5 space-y-3.5">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Raison sociale / Nom *</Label>
                <Input value={supName} onChange={(e) => setSupName(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Personne de contact</Label>
                <Input value={supContact} onChange={(e) => setSupContact(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Téléphone</Label>
                  <Input value={supPhone} onChange={(e) => setSupPhone(e.target.value)} className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Email</Label>
                  <Input type="email" value={supEmail} onChange={(e) => setSupEmail(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Adresse</Label>
                <Input value={supAddress} onChange={(e) => setSupAddress(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="pt-4 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsSupplierOpen(false)} className="text-xs">
                  Annuler
                </Button>
                <Button type="submit" size="sm" disabled={supSaving} className="bg-indigo-600 text-white text-xs font-bold">
                  {supSaving ? 'Enregistrement...' : 'Enregistrer'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Drawer Passer Commande */}
      {isOrderOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">Passer une Commande Fournisseur</h3>
              </div>
              <button onClick={() => setIsOrderOpen(false)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Fournisseur *</Label>
                <select
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                >
                  {initialSuppliers.length === 0 ? (
                    <option value="">Créez d&apos;abord un fournisseur</option>
                  ) : (
                    initialSuppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold">Articles commandés</Label>
                  <button
                    type="button"
                    onClick={() =>
                      setOrderItems([
                        ...orderItems,
                        products[0]
                          ? {
                              productId: products[0].id,
                              productName: products[0].name,
                              quantityOrdered: 1,
                              unitPrice: Number(products[0].purchasePrice) || 0,
                            }
                          : { productId: '', productName: 'Article', quantityOrdered: 1, unitPrice: 0 },
                      ])
                    }
                    className="text-[11px] font-bold text-indigo-600 hover:underline"
                  >
                    + Ajouter une ligne
                  </button>
                </div>

                {orderItems.map((it, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                    <div className="flex items-center gap-2">
                      <select
                        value={it.productId}
                        onChange={(e) => {
                          const p = products.find((pr) => pr.id === e.target.value);
                          const copy = [...orderItems];
                          copy[idx] = {
                            ...copy[idx],
                            productId: e.target.value,
                            productName: p ? p.name : copy[idx].productName,
                            unitPrice: p ? Number(p.purchasePrice) : copy[idx].unitPrice,
                          };
                          setOrderItems(copy);
                        }}
                        className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      >
                        <option value="">— Saisie libre —</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku})
                          </option>
                        ))}
                      </select>
                      {orderItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setOrderItems(orderItems.filter((_, i) => i !== idx))}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px] text-slate-500">Quantité</Label>
                        <Input
                          type="number"
                          min="1"
                          value={it.quantityOrdered}
                          onChange={(e) => {
                            const copy = [...orderItems];
                            copy[idx].quantityOrdered = Math.max(1, Number(e.target.value) || 1);
                            setOrderItems(copy);
                          }}
                          className="h-8 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-slate-500">Prix Achat Unitaire (FCFA)</Label>
                        <Input
                          type="number"
                          min="0"
                          value={it.unitPrice}
                          onChange={(e) => {
                            const copy = [...orderItems];
                            copy[idx].unitPrice = Number(e.target.value) || 0;
                            setOrderItems(copy);
                          }}
                          className="h-8 text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-indigo-50 rounded-xl flex items-center justify-between text-xs font-bold text-indigo-900">
                <span>Total Commande :</span>
                <span className="tabular-nums">
                  {formatFCFA(orderItems.reduce((s, it) => s + it.quantityOrdered * it.unitPrice, 0))}
                </span>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsOrderOpen(false)} className="text-xs">
                  Annuler
                </Button>
                <Button type="submit" size="sm" disabled={orderSaving || !selectedSupplierId} className="bg-indigo-600 text-white text-xs font-bold">
                  {orderSaving ? 'Enregistrement...' : 'Valider la commande'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
