'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Plus,
  ArrowDownToLine,
  Mail,
  ArrowRightCircle,
  Search,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { CreateQuoteDrawer } from '@/components/drawers/CreateQuoteDrawer';
import { SendEmailModal } from '@/components/modals/SendEmailModal';
import { formatFCFA } from '@/lib/utils';

interface DocItem {
  id: string;
  ref: string;
  type: string;
  client: string;
  customerEmail?: string;
  date: string;
  amount: number;
  status: string;
  convertedSaleId?: string | null;
}

export function DocumentsClient({
  initialDocs,
  customers,
}: {
  initialDocs: DocItem[];
  customers: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
  const [isQuoteDrawerOpen, setIsQuoteDrawerOpen] = useState(false);
  const [selectedDocForEmail, setSelectedDocForEmail] = useState<DocItem | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearchTerm(q);
  }, [searchParams]);

  const filtered = initialDocs.filter(
    (d) =>
      d.ref.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.client.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.type.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleConvertQuote = async (doc: DocItem) => {
    if (!confirm(`Convertir le devis ${doc.ref} en facture commerciale définitive ?`)) return;
    setConvertingId(doc.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/quotes/${doc.id}/convert`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ ok: false, msg: data.error || 'Échec de conversion.' });
        return;
      }
      setBanner({
        ok: true,
        msg: `Devis ${doc.ref} converti en facture ${data.invoiceNumber || data.reference} !`,
      });
      router.refresh();
    } catch {
      setBanner({ ok: false, msg: 'Erreur réseau lors de la conversion.' });
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Documents Commerciaux</h1>
          <p className="text-xs text-slate-500 mt-1">
            Devis commerciaux, conversion en facture, exports PDF OHADA et envoi e-mail
          </p>
        </div>

        <Button
          onClick={() => setIsQuoteDrawerOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-700 font-semibold text-xs text-white shadow-sm"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Nouveau Devis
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
          placeholder="Rechercher par référence ou client..."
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
              Aucun document commercial trouvé.
            </div>
          ) : (
            filtered.map((d) => (
              <div key={d.id} className="p-4 space-y-2.5 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={d.type === 'FACTURE' ? 'default' : 'outline'}
                      className={
                        d.type === 'FACTURE'
                          ? 'bg-indigo-600 text-white text-[10px]'
                          : 'border-indigo-300 text-indigo-700 text-[10px]'
                      }
                    >
                      {d.type}
                    </Badge>
                    <span className="font-bold text-slate-900 text-xs">{d.ref}</span>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">
                    {d.status}
                  </Badge>
                </div>

                <div className="text-xs text-slate-600 flex justify-between">
                  <span className="font-semibold text-slate-800">{d.client}</span>
                  <span className="text-slate-400">
                    {new Date(d.date).toLocaleDateString('fr-FR')}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="font-bold text-slate-900 text-xs tabular-nums">
                    {formatFCFA(d.amount)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {d.type === 'DEVIS' && d.status !== 'CONVERTI' && (
                      <button
                        type="button"
                        disabled={convertingId === d.id}
                        onClick={() => handleConvertQuote(d)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold text-[11px]"
                      >
                        {convertingId === d.id ? '...' : 'Convertir'}
                      </button>
                    )}
                    <a
                      href={`/api/documents/${d.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold text-[11px]"
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                      PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => setSelectedDocForEmail(d)}
                      className="p-1.5 rounded-lg bg-slate-100 text-slate-700"
                    >
                      <Mail className="w-3.5 h-3.5" />
                    </button>
                  </div>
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
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Référence</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Date Émission</th>
                <th className="py-3 px-4 text-right">Montant TTC</th>
                <th className="py-3 px-4 text-center">Statut</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Aucun document commercial trouvé.
                  </td>
                </tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4">
                      <Badge
                        variant={d.type === 'FACTURE' ? 'default' : 'outline'}
                        className={
                          d.type === 'FACTURE'
                            ? 'bg-indigo-600 text-white font-medium text-[10px]'
                            : 'border-indigo-300 text-indigo-700 font-medium text-[10px]'
                        }
                      >
                        {d.type}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{d.ref}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{d.client}</td>
                    <td className="py-3 px-4 text-slate-500">
                      {new Date(d.date).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                      {formatFCFA(d.amount)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Badge
                        variant="secondary"
                        className={`text-[10px] font-medium ${
                          d.status === 'CONVERTI'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : d.status === 'ANNULEE'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : ''
                        }`}
                      >
                        {d.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {d.type === 'DEVIS' && d.status !== 'CONVERTI' && (
                          <button
                            type="button"
                            disabled={convertingId === d.id}
                            onClick={() => handleConvertQuote(d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-[11px]"
                            title="Convertir ce devis en facture"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" />
                            {convertingId === d.id ? '...' : 'Convertir en Facture'}
                          </button>
                        )}
                        <a
                          href={`/api/documents/${d.id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold text-[11px]"
                          title="Télécharger / Aperçu PDF"
                        >
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                          PDF
                        </a>
                        <button
                          type="button"
                          onClick={() => setSelectedDocForEmail(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
                          title="Envoyer par e-mail"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Email
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <CreateQuoteDrawer
        isOpen={isQuoteDrawerOpen}
        onClose={() => setIsQuoteDrawerOpen(false)}
        onSuccess={() => {
          setIsQuoteDrawerOpen(false);
          router.refresh();
        }}
        customers={customers}
      />

      <SendEmailModal
        isOpen={!!selectedDocForEmail}
        onClose={() => setSelectedDocForEmail(null)}
        emailType={selectedDocForEmail?.type === 'DEVIS' ? 'CUSTOMER_QUOTE' : 'CUSTOMER_INVOICE'}
        defaultRecipient={selectedDocForEmail?.customerEmail || ''}
        entityId={selectedDocForEmail?.id}
      />
    </div>
  );
}
