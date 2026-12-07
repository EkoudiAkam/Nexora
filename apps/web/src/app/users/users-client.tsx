'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  UserPlus,
  ShieldCheck,
  X,
  CheckCircle2,
  AlertCircle,
  Power,
  LogOut,
  Trash2,
} from 'lucide-react';

interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  permissions: Array<{ permission: { code: string; description: string; category: string } }>;
  sessions: Array<{ id: string }>;
}

interface PermissionRecord {
  id: string;
  code: string;
  description: string;
  category: string;
}

interface CompanyFlags {
  businessType: string;
  enableInventory: boolean;
  enableDigitalSubs: boolean;
  enablePurchases: boolean;
  enableQuotes: boolean;
}

const INVENTORY_CODES = ['PRODUCTS_READ', 'PRODUCTS_CREATE', 'INVENTORY_READ', 'INVENTORY_ADJUST'];
const PURCHASE_CODES = ['SUPPLIERS_READ', 'SUPPLIERS_CREATE', 'PURCHASES_READ', 'PURCHASES_CREATE', 'PURCHASES_RECEIVE'];
const QUOTE_CODES = ['QUOTES_READ', 'QUOTES_CREATE', 'QUOTES_CONVERT'];
const SUB_CODES = ['SUBSCRIPTIONS_READ', 'SUBSCRIPTIONS_MANAGE', 'SUBSCRIPTION_SECRETS_READ'];

export function UsersClient({
  initialUsers,
  permissions,
  currentUserId,
  companySettings,
}: {
  initialUsers: UserRecord[];
  permissions: PermissionRecord[];
  currentUserId: string;
  companySettings: CompanyFlags;
}) {
  const router = useRouter();

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'MANAGER' | 'EMPLOYEE'>('EMPLOYEE');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Filtrer uniquement les permissions utiles pour les modules actifs de l'entreprise
  const relevantPermissions = permissions.filter((perm) => {
    if (!companySettings.enableInventory && INVENTORY_CODES.includes(perm.code)) return false;
    if (!companySettings.enablePurchases && PURCHASE_CODES.includes(perm.code)) return false;
    if (!companySettings.enableQuotes && QUOTE_CODES.includes(perm.code)) return false;
    if (!companySettings.enableDigitalSubs && SUB_CODES.includes(perm.code)) return false;
    if (perm.code === 'SUBSCRIPTION_SECRETS_READ' && companySettings.businessType === 'DIGITAL_SERVICES') {
      return false;
    }
    return true;
  });

  const handleToggleCode = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setBanner(null);

    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          permissionCodes: selectedCodes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erreur lors de la création.');
        setSaving(false);
        return;
      }

      setName('');
      setEmail('');
      setPassword('');
      setRole('EMPLOYEE');
      setSelectedCodes([]);
      setIsDrawerOpen(false);
      setBanner(`Collaborateur "${data.name}" ajouté à votre équipe !`);
      router.refresh();
    } catch {
      setError('Erreur réseau.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: UserRecord) => {
    const res = await fetch(`/api/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !u.active }),
    });
    if (res.ok) router.refresh();
  };

  const handleRevokeSessions = async (u: UserRecord) => {
    const res = await fetch(`/api/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ revokeSessions: true }),
    });
    if (res.ok) {
      setBanner(`Sessions révoquées pour ${u.name}.`);
      router.refresh();
    }
  };

  const handleDeleteUser = async (u: UserRecord) => {
    if (!confirm(`Retirer le collaborateur "${u.name}" de votre équipe ?`)) return;
    const res = await fetch(`/api/users/${u.id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      setBanner(data.message || `Collaborateur "${u.name}" retiré.`);
      router.refresh();
    }
  };

  const renderUserAccess = (u: UserRecord) => {
    if (u.role === 'ADMIN') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] text-indigo-700 font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          Accès Administrateur complet
        </span>
      );
    }
    const readable = u.permissions
      .filter((up) => relevantPermissions.some((rp) => rp.code === up.permission.code))
      .map((up) => up.permission.description);

    if (readable.length === 0) {
      return <span className="text-[11px] text-slate-400">Accès standard ({u.role.toLowerCase()})</span>;
    }
    return (
      <div className="flex flex-wrap gap-1 max-w-xs">
        {readable.slice(0, 2).map((label, idx) => (
          <span key={idx} className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
            {label}
          </span>
        ))}
        {readable.length > 2 && (
          <span className="text-[10px] px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold">
            +{readable.length - 2}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Équipe &amp; Contrôle d&apos;Accès
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Gérez uniquement les comptes de votre entreprise et leurs accès autorisés
          </p>
        </div>

        <Button
          onClick={() => {
            setError(null);
            setIsDrawerOpen(true);
          }}
          className="bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold"
        >
          <UserPlus className="w-3.5 h-3.5 mr-1.5" />
          Ajouter un collaborateur
        </Button>
      </div>

      {banner && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {/* Liste des Utilisateurs */}
      <Card className="border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">Collaborateur</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Rôle Principal</th>
                <th className="py-3 px-4">Droits</th>
                <th className="py-3 px-4">Sessions Actives</th>
                <th className="py-3 px-4 text-center">Statut</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {initialUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px] flex items-center justify-center border border-indigo-100">
                        {u.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <span className="font-bold text-slate-900">{u.name}</span>
                        {u.id === currentUserId && (
                          <span className="ml-1.5 text-[10px] text-emerald-700 font-semibold">(Vous)</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">{u.email}</td>
                  <td className="py-3 px-4">
                    <Badge
                      variant={u.role === 'ADMIN' ? 'default' : 'secondary'}
                      className={u.role === 'ADMIN' ? 'bg-indigo-600 text-white text-[10px]' : 'text-[10px]'}
                    >
                      {u.role === 'ADMIN' ? 'Administrateur' : u.role === 'MANAGER' ? 'Manager' : 'Collaborateur'}
                    </Badge>
                  </td>
                  <td className="py-3 px-4">{renderUserAccess(u)}</td>
                  <td className="py-3 px-4 text-slate-500">{u.sessions.length} session(s)</td>
                  <td className="py-3 px-4 text-center">
                    <Badge
                      variant={u.active ? 'default' : 'outline'}
                      className={`text-[10px] py-0.5 px-2 ${
                        u.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {u.active ? 'Actif' : 'Désactivé'}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {u.id !== currentUserId && (
                        <button
                          onClick={() => handleToggleActive(u)}
                          className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                          title={u.active ? 'Désactiver le compte' : 'Réactiver le compte'}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {u.sessions.length > 0 && (
                        <button
                          onClick={() => handleRevokeSessions(u)}
                          className="p-1.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-700"
                          title="Déconnecter ses sessions actives"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {u.id !== currentUserId && (
                        <button
                          onClick={() => handleDeleteUser(u)}
                          className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600"
                          title="Retirer ce collaborateur"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Drawer Ajouter un collaborateur (uniquement droits utiles en français) */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">Ajouter un Collaborateur</h3>
              </div>
              <button onClick={() => setIsDrawerOpen(false)} className="text-slate-400 hover:text-slate-700 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs font-bold">Nom complet *</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required className="h-9 text-xs" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Email professionnel *</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Mot de passe initial *</Label>
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="h-9 text-xs" />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Rôle</Label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as any)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                >
                  <option value="EMPLOYEE">Collaborateur (Gestion courante)</option>
                  <option value="MANAGER">Manager (Supervision & Finance)</option>
                  <option value="ADMIN">Administrateur (Accès complet)</option>
                </select>
              </div>

              {role !== 'ADMIN' && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <Label className="text-xs font-bold">Actions autorisées pour ce collaborateur</Label>
                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl p-3 space-y-1.5 bg-slate-50/40">
                    {relevantPermissions.map((perm) => (
                      <label key={perm.id} className="flex items-center gap-2.5 text-xs cursor-pointer hover:bg-white p-1.5 rounded-lg">
                        <input
                          type="checkbox"
                          checked={selectedCodes.includes(perm.code)}
                          onChange={() => handleToggleCode(perm.code)}
                          className="rounded text-indigo-600"
                        />
                        <span className="font-medium text-slate-800">{perm.description}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsDrawerOpen(false)} className="text-xs">
                  Annuler
                </Button>
                <Button type="submit" size="sm" disabled={saving} className="bg-indigo-600 text-white text-xs font-bold">
                  {saving ? 'Création...' : 'Créer le collaborateur'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
