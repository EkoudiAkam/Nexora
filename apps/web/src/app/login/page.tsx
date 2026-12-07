'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  KeyRound,
  CheckCircle2,
  Building2,
  Package,
  Layers,
  Briefcase,
} from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [businessType, setBusinessType] = useState<'RETAIL' | 'DIGITAL_SERVICES' | 'CONSULTING' | 'HYBRID'>('HYBRID');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [hasDemo, setHasDemo] = useState(false);
  const [isFreshDb, setIsFreshDb] = useState(false);

  useEffect(() => {
    fetch('/api/auth/setup-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setHasDemo(Boolean(d.hasDemo));
        if (d.hasUsers === false) {
          setIsFreshDb(true);
          setMode('signup');
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const bodyPayload =
        mode === 'login'
          ? { email, password }
          : { email, password, name, companyName, businessType };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Identifiants invalides');
        setLoading(false);
        return;
      }

      setSuccessMsg(
        mode === 'login'
          ? `Bienvenue ${data.user.name} ! Ouverture de votre espace...`
          : 'Compte créé avec succès ! Redirection vers le tableau de bord...'
      );

      setTimeout(() => {
        router.push('/');
        router.refresh();
      }, 600);
    } catch {
      setError('Impossible de joindre le serveur local NEXORA.');
    } finally {
      setLoading(false);
    }
  };

  const handleFillAdmin = () => {
    setEmail('admin@nexora.com');
    setPassword('AdminPassword123!');
    setError(null);
  };

  const handleInstantDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@nexora.com',
          password: 'AdminPassword123!',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erreur de connexion au compte démo.');
        setLoading(false);
        return;
      }
      setSuccessMsg('Connexion en mode Démonstration réussie !');
      setTimeout(() => {
        router.push('/');
        router.refresh();
      }, 450);
    } catch {
      setError('Impossible de joindre le serveur local.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md z-10 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-600 text-white shadow-xl shadow-indigo-200 mb-1">
            <span className="font-extrabold text-2xl tracking-tighter">NX</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            NEXORA <span className="text-indigo-600">ERP</span>
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            Gestion Commerciale, Abonnements &amp; Trésorerie (Base Locale SQLite)
          </p>
        </div>

        <Card className="border-slate-200/80 shadow-xl bg-white/95 backdrop-blur-md">
          <CardHeader className="pb-4 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg font-bold text-slate-900">
                  {mode === 'login' ? 'Connexion à votre espace' : 'Créer un compte entreprise'}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {mode === 'login'
                    ? 'Accédez à vos données locales sécurisées'
                    : 'Configurez votre profil métier et commencez immédiatement'}
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border-emerald-200">
                <ShieldCheck className="w-3 h-3 mr-1" /> Argon2id
              </Badge>
            </div>

            <div className="flex bg-slate-100 p-1 rounded-xl mt-4">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Créer un compte
              </button>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-start gap-2 animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span className="font-semibold">{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="name" className="text-xs font-bold text-slate-700">
                      Nom complet *
                    </Label>
                    <Input
                      id="name"
                      type="text"
                      placeholder="Ex: Prénom Nom"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      className="h-10 text-xs rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="companyName" className="text-xs font-semibold text-slate-700">
                      Raison sociale de l&apos;entreprise
                    </Label>
                    <Input
                      id="companyName"
                      type="text"
                      placeholder="Ex: Ivoire Distribution SARL"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="h-10 text-xs rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <Label className="text-xs font-semibold text-slate-700">
                      Type d&apos;activité principal *
                    </Label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setBusinessType('RETAIL')}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          businessType === 'RETAIL'
                            ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 font-semibold'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <Package className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Commerce &amp; Stocks</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Vente physique</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBusinessType('DIGITAL_SERVICES')}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          businessType === 'DIGITAL_SERVICES'
                            ? 'border-purple-600 bg-purple-50/70 text-purple-950 font-semibold'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <Layers className="w-3.5 h-3.5 text-purple-600" />
                          <span>Abonnements &amp; SaaS</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Licences récurrentes</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBusinessType('CONSULTING')}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          businessType === 'CONSULTING'
                            ? 'border-blue-600 bg-blue-50/70 text-blue-950 font-semibold'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <Briefcase className="w-3.5 h-3.5 text-blue-600" />
                          <span>Prestations &amp; Conseil</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Devis &amp; missions</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBusinessType('HYBRID')}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          businessType === 'HYBRID'
                            ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 font-semibold'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Commerçant Hybride</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Tous les modules</div>
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1">
                <Label htmlFor="email" className="text-xs font-bold text-slate-700">
                  Adresse email professionnelle *
                </Label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="nom@entreprise.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="pl-9 h-10 text-xs rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-xs font-bold text-slate-700">
                    Mot de passe *
                  </Label>
                  {mode === 'login' && hasDemo && (
                    <button
                      type="button"
                      onClick={handleFillAdmin}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
                    >
                      Remplir Admin démo
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="pl-9 pr-10 h-10 text-xs rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    title={showPassword ? 'Masquer' : 'Afficher'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-200 transition-all mt-2 flex items-center justify-center gap-2"
              >
                {loading ? (
                  'Vérification...'
                ) : (
                  <>
                    <span>{mode === 'login' ? 'Se connecter à mon espace' : 'Créer mon compte entreprise'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </Button>
            </form>

            {isFreshDb && mode === 'signup' && (
              <div className="p-3 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl text-xs">
                <strong>Première installation :</strong> créez votre compte administrateur pour démarrer votre espace vierge.
              </div>
            )}

            {mode === 'login' && hasDemo && (
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleInstantDemo}
                  className="w-full h-9 border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100 text-indigo-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Accès immédiat — Compte Démonstration</span>
                </button>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="text-center text-[11px] text-slate-400 font-medium">
          <p>© {new Date().getFullYear()} NEXORA ERP — Données stockées localement sur votre appareil</p>
        </div>
      </div>
    </div>
  );
}
