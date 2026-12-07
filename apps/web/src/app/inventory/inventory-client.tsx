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
  Pencil,
  Trash2,
  ArrowUpDown,
  X,
  AlertCircle,
} from 'lucide-react';
import { CreateProductDrawer } from '@/components/drawers/CreateProductDrawer';
import { formatFCFA } from '@/lib/utils';

interface ProductItem {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  category: string;
  purchasePrice: number | string;
  sellingPrice: number | string;
  stockQuantity: number | string;
  alertThreshold: number | string;
  unit: string;
}

export function InventoryClient({
  initialProducts,
  company,
}: {
  initialProducts: ProductItem[];
  company: any;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Modal édition produit
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editSku, setEditSku] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPurchasePrice, setEditPurchasePrice] = useState('');
  const [editSellingPrice, setEditSellingPrice] = useState('');
  const [editThreshold, setEditThreshold] = useState('');
  const [editUnit, setEditUnit] = useState('unité');
  const [editSaving, setEditSaving] = useState(false);

  // Modal ajustement stock
  const [stockProduct, setStockProduct] = useState<ProductItem | null>(null);
  const [adjustMode, setAdjustMode] = useState<'ADD' | 'SUBTRACT' | 'SET'>('ADD');
  const [adjustQty, setAdjustQty] = useState('1');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSaving, setAdjustSaving] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearchTerm(q);
  }, [searchParams]);

  const filtered = initialProducts.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openEditModal = (p: ProductItem) => {
    setEditingProduct(p);
    setEditName(p.name);
    setEditSku(p.sku);
    setEditCategory(p.category);
    setEditPurchasePrice(String(p.purchasePrice));
    setEditSellingPrice(String(p.sellingPrice));
    setEditThreshold(String(p.alertThreshold));
    setEditUnit(p.unit || 'unité');
    setActionError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setEditSaving(true);
    try {
      const res = await fetch(`/api/products/${editingProduct.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName,
          sku: editSku,
          category: editCategory,
          purchasePrice: Number(editPurchasePrice) || 0,
          sellingPrice: Number(editSellingPrice) || 0,
          alertThreshold: Number(editThreshold) || 0,
          unit: editUnit,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Erreur lors de la modification.');
        return;
      }
      setEditingProduct(null);
      router.refresh();
    } finally {
      setEditSaving(false);
    }
  };

  const openStockModal = (p: ProductItem) => {
    setStockProduct(p);
    setAdjustMode('ADD');
    setAdjustQty('1');
    setAdjustReason('Réajustement inventaire physique');
    setActionError(null);
  };

  const handleSaveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockProduct) return;
    setAdjustSaving(true);
    try {
      const res = await fetch(`/api/products/${stockProduct.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stockAdjustment: {
            mode: adjustMode,
            quantity: Number(adjustQty) || 0,
            reason: adjustReason,
          },
        }),
      });
      if (res.ok) {
        setStockProduct(null);
        router.refresh();
      }
    } finally {
      setAdjustSaving(false);
    }
  };

  const handleDeleteProduct = async (p: ProductItem) => {
    if (!confirm(`Supprimer / archiver "${p.name}" ?`)) return;
    const res = await fetch(`/api/products/${p.id}`, { method: 'DELETE' });
    if (res.ok) router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Catalogue &amp; Stocks</h1>
          <p className="text-xs text-slate-500 mt-1">
            {company?.businessName || 'Mon Entreprise'} — Articles physiques, ajustements &amp; seuils d&apos;alerte
          </p>
        </div>

        <Button
          onClick={() => setIsDrawerOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-700 font-semibold text-xs text-white shadow-sm"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Ajouter un Produit
        </Button>
      </div>

      {actionError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
        <Input
          placeholder="Rechercher par nom, SKU ou catégorie..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9 h-9 text-xs bg-white border-slate-200"
        />
      </div>

      <Card className="border-slate-200/80 shadow-sm overflow-hidden">
        {/* Vue Mobile */}
        <div className="block md:hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Aucun produit trouvé.
            </div>
          ) : (
            filtered.map((p) => {
              const isLow = Number(p.stockQuantity) <= Number(p.alertThreshold);
              return (
                <div key={p.id} className="p-4 space-y-2.5 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 text-xs block truncate">{p.name}</span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {p.sku} · {p.category}
                      </span>
                    </div>
                    <Badge
                      variant={isLow ? 'destructive' : 'default'}
                      className={`text-[10px] py-0.5 px-2 shrink-0 ${
                        isLow
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {isLow ? 'Stock faible' : 'Disponible'}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Prix Vente</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatFCFA(Number(p.sellingPrice))}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">En stock</span>
                      <span className={`font-bold tabular-nums ${isLow ? 'text-rose-600' : 'text-slate-800'}`}>
                        {Number(p.stockQuantity)} {p.unit}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      onClick={() => openStockModal(p)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold text-[11px]"
                    >
                      Ajuster stock
                    </button>
                    <button
                      onClick={() => openEditModal(p)}
                      className="p-1.5 rounded-lg bg-slate-100 text-slate-700"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteProduct(p)}
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Vue Desktop */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">SKU / Réf</th>
                <th className="py-3 px-4">Désignation</th>
                <th className="py-3 px-4">Catégorie</th>
                <th className="py-3 px-4 text-right">Prix Achat</th>
                <th className="py-3 px-4 text-right">Prix Vente</th>
                <th className="py-3 px-4 text-center">Quantité</th>
                <th className="py-3 px-4 text-center">Seuil</th>
                <th className="py-3 px-4 text-center">Statut</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Aucun produit trouvé dans le catalogue.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const isLow = Number(p.stockQuantity) <= Number(p.alertThreshold);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{p.sku}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{p.name}</td>
                      <td className="py-3 px-4 text-slate-500">{p.category}</td>
                      <td className="py-3 px-4 text-right text-slate-500 tabular-nums">
                        {formatFCFA(Number(p.purchasePrice))}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                        {formatFCFA(Number(p.sellingPrice))}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900 tabular-nums">
                        {Number(p.stockQuantity)} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-center text-slate-400 tabular-nums">
                        {Number(p.alertThreshold)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge
                          variant={isLow ? 'destructive' : 'default'}
                          className={`text-[10px] font-medium py-0.5 px-2 ${
                            isLow
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isLow ? 'Stock faible' : 'Disponible'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => openStockModal(p)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold text-[11px]"
                            title="Ajuster la quantité en stock"
                          >
                            <ArrowUpDown className="w-3 h-3" />
                            Stock
                          </button>
                          <button
                            onClick={() => openEditModal(p)}
                            className="p-1.5 rounded text-slate-500 hover:text-indigo-700 hover:bg-slate-100"
                            title="Modifier le produit"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(p)}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Supprimer / Archiver"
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

      <CreateProductDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSuccess={() => {
          setIsDrawerOpen(false);
          router.refresh();
        }}
      />

      {/* Modal : Modifier Produit */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h3 className="font-bold text-slate-900 text-sm">Modifier — {editingProduct.name}</h3>
              <button onClick={() => setEditingProduct(null)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">SKU *</Label>
                  <Input value={editSku} onChange={(e) => setEditSku(e.target.value)} required className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Catégorie</Label>
                  <Input value={editCategory} onChange={(e) => setEditCategory(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Désignation *</Label>
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Prix d&apos;achat (FCFA)</Label>
                  <Input type="number" value={editPurchasePrice} onChange={(e) => setEditPurchasePrice(e.target.value)} className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Prix de vente (FCFA)</Label>
                  <Input type="number" value={editSellingPrice} onChange={(e) => setEditSellingPrice(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Seuil alerte</Label>
                  <Input type="number" value={editThreshold} onChange={(e) => setEditThreshold(e.target.value)} className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Unité</Label>
                  <Input value={editUnit} onChange={(e) => setEditUnit(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingProduct(null)} className="text-xs">
                  Annuler
                </Button>
                <Button type="submit" size="sm" disabled={editSaving} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
                  {editSaving ? 'Sauvegarde...' : 'Enregistrer'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal : Ajuster Stock */}
      {stockProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Ajuster le stock — {stockProduct.name}</h3>
                <p className="text-[11px] text-slate-500">
                  Stock actuel : {Number(stockProduct.stockQuantity)} {stockProduct.unit}
                </p>
              </div>
              <button onClick={() => setStockProduct(null)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStock} className="p-5 space-y-3.5">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: 'ADD', label: '+ Entrée' },
                  { key: 'SUBTRACT', label: '- Sortie' },
                  { key: 'SET', label: '= Définir' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setAdjustMode(m.key as any)}
                    className={`py-2 rounded-xl border text-xs font-bold ${
                      adjustMode === m.key
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Quantité ({stockProduct.unit})</Label>
                <Input
                  type="number"
                  min="0"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Motif du mouvement</Label>
                <Input
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Ex: Inventaire, perte, retour client..."
                  className="h-9 text-xs"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setStockProduct(null)} className="text-xs">
                  Annuler
                </Button>
                <Button type="submit" size="sm" disabled={adjustSaving} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
                  {adjustSaving ? 'Validation...' : 'Valider le mouvement'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
