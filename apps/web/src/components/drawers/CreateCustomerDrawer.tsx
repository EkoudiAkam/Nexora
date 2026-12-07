'use client';

import React, { useState, useEffect } from 'react';
import { addMonths, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import {
  X,
  UserPlus,
  UserCog,
  AlertCircle,
  CheckCircle2,
  Layers,
  CalendarClock,
  KeyRound,
  Plus,
  Trash2,
} from 'lucide-react';

export interface CustomerSubItem {
  id: string;
  serviceName?: string | null;
  startDate: string;
  endDate: string;
  sellingPrice?: number | string;
  status: string;
  digitalService?: { name: string } | null;
  account?: { service?: { name: string } | null } | null;
}

export interface CustomerEditable {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  subscriptions?: CustomerSubItem[];
}

interface DigitalServiceOption {
  id: string;
  name: string;
  category: string;
  defaultPrice: number | string;
  defaultDurationMonths: number;
}

interface CreateCustomerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onRefresh?: () => void;
  customer?: CustomerEditable | null;
}

export function CreateCustomerDrawer({
  isOpen,
  onClose,
  onSuccess,
  onRefresh,
  customer = null,
}: CreateCustomerDrawerProps) {
  const isEditing = Boolean(customer?.id);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [existingSubs, setExistingSubs] = useState<CustomerSubItem[]>([]);
  const [deletingSubId, setDeletingSubId] = useState<string | null>(null);

  // Catalogue des abonnements / services en BD
  const [services, setServices] = useState<DigitalServiceOption[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [customServiceName, setCustomServiceName] = useState('');
  const [customServicePrice, setCustomServicePrice] = useState('');

  // Dates d'abonnement (Date actuelle ou calendrier shadcn)
  const [useCurrentDate, setUseCurrentDate] = useState(true);
  const [startDate, setStartDate] = useState<Date | undefined>(new Date());
  const [durationMonths, setDurationMonths] = useState<number>(1);
  const [endDate, setEndDate] = useState<Date | undefined>(addMonths(new Date(), 1));
  const [sellingPrice, setSellingPrice] = useState('');
  const [paymentChoice, setPaymentChoice] = useState('PAID:MOBILE_MONEY');

  // Accès coffre AES-256 (optionnel)
  const [showVaultInputs, setShowVaultInputs] = useState(false);
  const [accountIdentifier, setAccountIdentifier] = useState('');
  const [accountPassword, setAccountPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccess(false);

    if (customer) {
      setName(customer.name || '');
      setEmail(customer.email || '');
      setPhone(customer.phone || '');
      setAddress(customer.address || '');
      setNotes(customer.notes || '');
      setExistingSubs(customer.subscriptions || []);
    } else {
      setName('');
      setEmail('');
      setPhone('');
      setAddress('');
      setNotes('');
      setExistingSubs([]);
    }

    setSelectedServiceId('');
    setCustomServiceName('');
    setCustomServicePrice('');
    const now = new Date();
    setUseCurrentDate(true);
    setStartDate(now);
    setDurationMonths(1);
    setEndDate(addMonths(now, 1));
    setSellingPrice('');
    setPaymentChoice('PAID:MOBILE_MONEY');
    setShowVaultInputs(false);
    setAccountIdentifier('');
    setAccountPassword('');

    fetch('/api/digital-services')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setServices(data);
      })
      .catch(() => setServices([]));
  }, [isOpen, customer]);

  if (!isOpen) return null;

  const hasSelectedSubscription =
    selectedServiceId === '__NEW__' || Boolean(selectedServiceId);

  const handleSelectService = (val: string) => {
    setSelectedServiceId(val);
    if (val && val !== '__NEW__') {
      const svc = services.find((s) => s.id === val);
      if (svc) {
        const months = Math.max(1, Number(svc.defaultDurationMonths) || 1);
        const baseStart = useCurrentDate ? new Date() : startDate || new Date();
        setDurationMonths(months);
        setEndDate(addMonths(baseStart, months));
        setSellingPrice(Number(svc.defaultPrice) > 0 ? String(Number(svc.defaultPrice)) : '');
      }
    } else if (val === '__NEW__') {
      setSellingPrice(customServicePrice || '');
    } else {
      setSellingPrice('');
    }
  };

  const handleDeleteExistingSub = async (subId: string, label: string) => {
    if (!confirm(`Supprimer l'abonnement "${label}" ?`)) return;
    setDeletingSubId(subId);
    setError(null);
    try {
      const res = await fetch(`/api/subscriptions/${subId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Impossible de supprimer l'abonnement.");
        return;
      }
      setExistingSubs((prev) => prev.filter((s) => s.id !== subId));
      if (onRefresh) onRefresh();
      else onSuccess();
    } catch {
      setError("Erreur lors de la suppression de l'abonnement.");
    } finally {
      setDeletingSubId(null);
    }
  };

  const handleToggleDateMode = (currentMode: boolean) => {
    setUseCurrentDate(currentMode);
    const nextStart = currentMode ? new Date() : startDate || new Date();
    setStartDate(nextStart);
    setEndDate(addMonths(nextStart, durationMonths));
  };

  const handleStartDateChange = (d: Date | undefined) => {
    setStartDate(d);
    if (d) {
      setEndDate(addMonths(d, durationMonths));
    }
  };

  const handleQuickDuration = (months: number) => {
    setDurationMonths(months);
    const baseStart = useCurrentDate ? new Date() : startDate || new Date();
    setEndDate(addMonths(baseStart, months));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Le nom du client est obligatoire.');
      return;
    }

    if (selectedServiceId === '__NEW__' && !customServiceName.trim()) {
      setError("Veuillez saisir le nom du nouvel abonnement ou service.");
      return;
    }

    if (hasSelectedSubscription && !endDate) {
      setError("Veuillez choisir la date d'expiration de l'abonnement.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const subscriptionPayload = hasSelectedSubscription
        ? {
            serviceId: selectedServiceId !== '__NEW__' ? selectedServiceId : null,
            customServiceName:
              selectedServiceId === '__NEW__' ? customServiceName.trim() : null,
            useCurrentDate,
            startDate: (useCurrentDate ? new Date() : startDate || new Date()).toISOString(),
            endDate: (endDate || addMonths(new Date(), durationMonths)).toISOString(),
            durationMonths,
            sellingPrice: Number(sellingPrice || customServicePrice || 0),
            paymentStatus: paymentChoice === 'PENDING' ? 'PENDING' : 'PAID',
            paymentMethod: paymentChoice.includes(':') ? paymentChoice.split(':')[1] : 'MOBILE_MONEY',
            accountIdentifier: accountIdentifier.trim() || null,
            password: accountPassword.trim() || null,
          }
        : null;

      const endpoint = isEditing ? `/api/customers/${customer!.id}` : '/api/customers';
      const method = isEditing ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim() || null,
          phone: phone.trim() || null,
          address: address.trim() || null,
          notes: notes.trim() || null,
          ...(subscriptionPayload ? { subscription: subscriptionPayload } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'enregistrement du client.");
        setLoading(false);
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onSuccess();
      }, 650);
    } catch {
      setError('Erreur réseau ou serveur injoignable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex justify-end animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200">
        {/* En-tête */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              {isEditing ? <UserCog className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                {isEditing ? 'Modifier la fiche client' : 'Enregistrer un Client'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Coordonnées complètes &amp; attribution d&apos;abonnement / service
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Formulaire */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>
                {isEditing ? 'Client mis à jour avec succès !' : 'Client et abonnement enregistrés dans la base locale !'}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cust-name" className="text-xs font-bold text-slate-700">
              Nom complet ou Raison sociale *
            </Label>
            <Input
              id="cust-name"
              placeholder="Ex: Studio Baobab SARL ou Moussa Konaté"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="h-10 text-xs rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cust-phone" className="text-xs font-bold text-slate-700">
                Téléphone
              </Label>
              <Input
                id="cust-phone"
                placeholder="+221 77 123 45 67"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-10 text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-email" className="text-xs font-bold text-slate-700">
                Adresse Email
              </Label>
              <Input
                id="cust-email"
                type="email"
                placeholder="contact@client.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 text-xs rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-address" className="text-xs font-bold text-slate-700">
              Adresse physique / Ville
            </Label>
            <Input
              id="cust-address"
              placeholder="Ex: Plateau, Dakar / Abidjan"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-10 text-xs rounded-xl"
            />
          </div>

          {/* Liste des abonnements existants lors de l'édition */}
          {isEditing && existingSubs.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
              <div className="text-[11px] font-bold text-slate-700 flex items-center justify-between">
                <span>Abonnements actuels du client ({existingSubs.length})</span>
                <span className="text-[10px] font-normal text-slate-500">Suppression directe</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {existingSubs.map((sub) => {
                  const label =
                    sub.serviceName ||
                    sub.digitalService?.name ||
                    sub.account?.service?.name ||
                    'Abonnement';
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">{label}</div>
                        <div className="text-[10px] text-slate-500">
                          Exp. {new Date(sub.endDate).toLocaleDateString('fr-FR')}
                          {Number(sub.sellingPrice || 0) > 0
                            ? ` · ${Number(sub.sellingPrice).toLocaleString('fr-FR')} FCFA`
                            : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={deletingSubId === sub.id}
                        onClick={() => handleDeleteExistingSub(sub.id, label)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors shrink-0 disabled:opacity-50"
                        title={`Supprimer ${label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Type d'abonnement ou de service + Calendrier Shadcn */}
          <div className="rounded-2xl border border-purple-200/80 bg-purple-50/30 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-600" />
                <span className="text-xs font-bold text-slate-900">
                  {isEditing ? 'Attribuer un nouvel abonnement / service' : "Type d'abonnement ou de service"}
                </span>
              </div>
              <span className="text-[10px] font-medium text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                Suivi échéances
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-service" className="text-[11px] font-semibold text-slate-700">
                Sélectionner dans le catalogue (ou créer à la volée)
              </Label>
              <select
                id="cust-service"
                value={selectedServiceId}
                onChange={(e) => handleSelectService(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="">— Aucun abonnement sélectionné —</option>
                {services.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name} ({svc.category} · {Number(svc.defaultPrice).toLocaleString('fr-FR')} FCFA)
                  </option>
                ))}
                <option value="__NEW__">+ Créer et ajouter un nouvel abonnement en BD...</option>
              </select>
            </div>

            {selectedServiceId === '__NEW__' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-white border border-purple-200">
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold text-slate-700">
                    Nom de l&apos;abonnement / service *
                  </Label>
                  <Input
                    placeholder="Ex: ChatGPT Plus, IPTV Gold..."
                    value={customServiceName}
                    onChange={(e) => setCustomServiceName(e.target.value)}
                    className="h-9 text-xs rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold text-slate-700">
                    Prix standard (FCFA)
                  </Label>
                  <Input
                    type="number"
                    placeholder="15000"
                    value={customServicePrice}
                    onChange={(e) => {
                      setCustomServicePrice(e.target.value);
                      setSellingPrice(e.target.value);
                    }}
                    className="h-9 text-xs rounded-lg"
                  />
                </div>
              </div>
            )}

            {hasSelectedSubscription && (
              <div className="space-y-3 pt-1 border-t border-purple-200/60">
                {/* Date actuelle vs Date manuelle (Calendrier shadcn) */}
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-purple-600" />
                    Date de début de l&apos;abonnement
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleDateMode(true)}
                      className={`py-2 px-3 rounded-xl border text-[11px] font-semibold transition-all ${
                        useCurrentDate
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Date actuelle ({format(new Date(), 'dd MMM yyyy', { locale: fr })})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleDateMode(false)}
                      className={`py-2 px-3 rounded-xl border text-[11px] font-semibold transition-all ${
                        !useCurrentDate
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Insérer une autre date
                    </button>
                  </div>
                </div>

                {!useCurrentDate && (
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-slate-600">
                      Date de début choisie (Calendrier)
                    </Label>
                    <DatePicker
                      date={startDate}
                      onSelect={handleStartDateChange}
                      placeholder="Sélectionner la date de début"
                    />
                  </div>
                )}

                {/* Durées rapides + Calendrier Date d'expiration */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-bold text-slate-700">
                      Date d&apos;expiration (Calendrier)
                    </Label>
                    <div className="flex items-center gap-1">
                      {[1, 3, 6, 12].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleQuickDuration(m)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                            durationMonths === m
                              ? 'bg-purple-600 text-white border-purple-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {m} mois
                        </button>
                      ))}
                    </div>
                  </div>
                  <DatePicker
                    date={endDate}
                    onSelect={setEndDate}
                    placeholder="Choisir la date d'expiration"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div className="space-y-1">
                    <Label htmlFor="sub-price" className="text-[11px] font-bold text-slate-700">
                      Montant facturé (FCFA)
                    </Label>
                    <Input
                      id="sub-price"
                      type="number"
                      min="0"
                      placeholder="Ex: 25000"
                      value={sellingPrice}
                      onChange={(e) => setSellingPrice(e.target.value)}
                      className="h-9 text-xs rounded-xl bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold text-slate-700">
                      Règlement Finance
                    </Label>
                    <select
                      value={paymentChoice}
                      onChange={(e) => setPaymentChoice(e.target.value)}
                      className="flex h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                    >
                      <option value="PAID:MOBILE_MONEY">Payé (Mobile Money)</option>
                      <option value="PAID:CASH">Payé (Espèces)</option>
                      <option value="PAID:BANK_TRANSFER">Payé (Virement / Carte)</option>
                      <option value="PENDING">À encaisser plus tard</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-500">
                    Enregistré automatiquement dans Finance (Paiements &amp; Rapports).
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowVaultInputs(!showVaultInputs)}
                    className="h-8 px-2.5 rounded-lg border border-purple-200 bg-white text-purple-700 hover:bg-purple-50 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                  >
                    <KeyRound className="w-3 h-3" />
                    {showVaultInputs ? 'Masquer accès' : '+ Accès (Optionnel)'}
                  </button>
                </div>

                {showVaultInputs && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-white border border-purple-200">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-slate-700">
                        Login / Email d&apos;accès
                      </Label>
                      <Input
                        placeholder="compte@service.com"
                        value={accountIdentifier}
                        onChange={(e) => setAccountIdentifier(e.target.value)}
                        className="h-8 text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-slate-700">
                        Mot de passe (chiffré AES-256)
                      </Label>
                      <Input
                        type="password"
                        placeholder="••••••••"
                        value={accountPassword}
                        onChange={(e) => setAccountPassword(e.target.value)}
                        className="h-8 text-xs rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-notes" className="text-xs font-bold text-slate-700">
              Notes complémentaires
            </Label>
            <textarea
              id="cust-notes"
              rows={2}
              placeholder="Informations particulières sur le client..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </form>

        <div className="p-5 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50/50">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs font-semibold">
            Annuler
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSubmit}
            disabled={loading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            {isEditing ? (
              <span>{loading ? 'Mise à jour...' : 'Mettre à jour le client'}</span>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>{loading ? 'Enregistrement...' : 'Enregistrer le client'}</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
