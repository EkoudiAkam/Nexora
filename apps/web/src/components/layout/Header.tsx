'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bell,
  Plus,
  Menu,
  X,
  Users,
  Package,
  Receipt,
  FileText,
  Layers,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';

interface HeaderProps {
  currentPageTitle?: string;
  onOpenMobileMenu: () => void;
  onOpenQuickAction: () => void;
  onOpenNotifications?: () => void;
  userInitials?: string;
  userName?: string;
}

interface SearchResultItem {
  id: string;
  type: 'CLIENT' | 'PRODUIT' | 'VENTE' | 'DEVIS' | 'ABONNEMENT';
  title: string;
  subtitle: string;
  href: string;
}

const routeTitles: Record<string, string> = {
  '/': 'Tableau de bord',
  '/sales': 'Ventes & Facturation',
  '/documents': 'Documents Commerciaux',
  '/clients': 'Répertoire Clients',
  '/inventory': 'Catalogue & Stocks',
  '/subscriptions': 'Abonnements & Services',
  '/payments': 'Paiements & Encaissements',
  '/purchases': 'Achats & Fournisseurs',
  '/reports': 'Rapports & Exportations',
  '/settings': 'Paramètres & Configuration',
  '/users': 'Équipe & Permissions',
};

const typeBadgeStyles: Record<SearchResultItem['type'], string> = {
  CLIENT: 'bg-blue-50 text-blue-700 border-blue-200',
  PRODUIT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  VENTE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  DEVIS: 'bg-amber-50 text-amber-700 border-amber-200',
  ABONNEMENT: 'bg-purple-50 text-purple-700 border-purple-200',
};

function TypeIcon({ type }: { type: SearchResultItem['type'] }) {
  switch (type) {
    case 'CLIENT':
      return <Users className="w-3.5 h-3.5 text-blue-600" />;
    case 'PRODUIT':
      return <Package className="w-3.5 h-3.5 text-emerald-600" />;
    case 'VENTE':
      return <Receipt className="w-3.5 h-3.5 text-indigo-600" />;
    case 'DEVIS':
      return <FileText className="w-3.5 h-3.5 text-amber-600" />;
    case 'ABONNEMENT':
      return <Layers className="w-3.5 h-3.5 text-purple-600" />;
  }
}

export function Header({
  currentPageTitle,
  onOpenMobileMenu,
  onOpenQuickAction,
  onOpenNotifications: _onOpenNotifications,
  userInitials = 'AD',
  userName = 'Admin',
}: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const currentTitle = currentPageTitle || routeTitles[pathname] || 'Gestion NEXORA';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [alerts, setAlerts] = useState<Array<{ id: string; label: string; sub: string; href: string }>>([]);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(clean)}`);
        if (res.ok) {
          const data = await res.json();
          setResults(data.results || []);
        }
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [query]);

  const loadAlerts = async () => {
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (!nextOpen) return;

    try {
      const [subsRes, prodRes] = await Promise.all([
        fetch('/api/subscriptions'),
        fetch('/api/products'),
      ]);
      const items: Array<{ id: string; label: string; sub: string; href: string }> = [];

      if (subsRes.ok) {
        const subs = await subsRes.json();
        for (const s of subs) {
          if (s.computedStatus === 'EXPIRING_SOON' || s.computedStatus === 'EXPIRED') {
            items.push({
              id: `sub-${s.id}`,
              label: `${s.resolvedServiceName} · ${s.customer?.name || 'Client'}`,
              sub:
                s.daysRemaining < 0
                  ? `Expiré depuis ${Math.abs(s.daysRemaining)} j`
                  : `Expire dans ${s.daysRemaining} j`,
              href: '/subscriptions',
            });
          }
        }
      }

      if (prodRes.ok) {
        const prods = await prodRes.json();
        for (const p of prods) {
          if (Number(p.stockQuantity) <= Number(p.alertThreshold)) {
            items.push({
              id: `prod-${p.id}`,
              label: `Stock faible : ${p.name}`,
              sub: `${Number(p.stockQuantity)} ${p.unit} restant(s)`,
              href: '/inventory',
            });
          }
        }
      }

      setAlerts(items.slice(0, 6));
    } catch {
      setAlerts([]);
    }
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200/80 px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      {/* Gauche : Menu mobile + Fil d'Ariane */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          aria-label="Ouvrir le menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-xs text-slate-400 font-medium truncate">
          <span className="hidden sm:inline">NEXORA</span>
          <span className="hidden sm:inline text-slate-300">/</span>
          <span className="text-slate-900 font-bold text-sm sm:text-xs truncate">
            {currentTitle}
          </span>
        </div>
      </div>

      {/* Droite : Barre de recherche globale, Action Rapide, Notifications */}
      <div className="flex items-center gap-2 md:gap-3">
        {/* Recherche globale connectée */}
        <div ref={searchRef} className="hidden md:block relative w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearchOpen(false);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Rechercher client, produit, facture..."
            className="w-full h-9 pl-9 pr-8 bg-slate-50 border border-slate-200/80 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Effacer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {searchOpen && query.trim().length >= 2 && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden max-h-80 overflow-y-auto">
              {searching ? (
                <div className="p-4 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                  Recherche en cours...
                </div>
              ) : results.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400 italic">
                  Aucun résultat pour « {query.trim()} »
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {results.map((item) => (
                    <button
                      key={`${item.type}-${item.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setQuery('');
                        router.push(item.href);
                      }}
                      className="w-full px-3 py-2.5 flex items-center gap-2.5 text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                        <TypeIcon type={item.type} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.subtitle}
                        </div>
                      </div>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${typeBadgeStyles[item.type]}`}
                      >
                        {item.type}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bouton Action Rapide (+) */}
        <button
          onClick={onOpenQuickAction}
          className="h-9 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-indigo-200/60 transition-all hover:scale-[1.01] active:scale-[0.98]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Action Rapide</span>
        </button>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            onClick={loadAlerts}
            className="relative p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            title="Alertes & échéances"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-1.5 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <span className="text-xs font-bold text-slate-800">Alertes & Échéances</span>
                <span className="text-[10px] text-slate-500 font-medium">{alerts.length} élément(s)</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {alerts.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    Aucune alerte d&apos;expiration ou de stock pour le moment.
                  </div>
                ) : (
                  alerts.map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        router.push(al.href);
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">{al.label}</p>
                        <p className="text-[11px] text-slate-500">{al.sub}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Avatar utilisateur */}
        <div
          className="h-8 w-8 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0"
          title={userName}
        >
          {userInitials}
        </div>
      </div>
    </header>
  );
}
