import React, { useState } from 'react';
import {
  Building2,
  X,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  Phone,
  MapPin,
  User,
  Tractor,
  ShieldAlert,
  Clock,
  CheckCircle2,
  ArrowRight,
  Cloud,
  Trash2,
} from 'lucide-react';
import { PartnerOwner } from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useFirebaseSync } from '../context/FirebaseContext.tsx';
import {
  getSavedPartnerProfiles,
  removeSavedPartnerProfile,
  savePartnerProfileForLogin,
  SavedPartnerProfile,
} from '../utils/savedAccounts.ts';

interface PartnerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (partner: PartnerOwner, sessionToken: string) => void;
  onAdminLoginSuccess?: (sessionToken: string) => void;
}

export const PartnerAuthModal: React.FC<PartnerAuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  onAdminLoginSuccess,
}) => {
  const { language } = useLanguage();
  const { user: firebaseUser, connectGoogleSync, restoreFleetFromCloud, syncing } = useFirebaseSync();
  const [savedPartners, setSavedPartners] = useState<SavedPartnerProfile[]>(() =>
    getSavedPartnerProfiles()
  );
  const [mode, setMode] = useState<'login' | 'register' | 'submitted'>('login');

  // Login states
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register owner profile states
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('Bihar');
  const [fleetCountDeclared, setFleetCountDeclared] = useState(1);
  const [regPassword, setRegPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);
  const [verificationGate, setVerificationGate] = useState<{
    status: 'pending' | 'rejected';
    partner?: PartnerOwner;
    message: string;
  } | null>(null);
  const [submittedPartner, setSubmittedPartner] = useState<PartnerOwner | null>(null);

  if (!isOpen) return null;

  const handleCloudRestoreLogins = async () => {
    setError(null);
    setRestoreNotice(null);
    if (!firebaseUser) {
      await connectGoogleSync();
    } else {
      await restoreFleetFromCloud();
    }
    const updated = getSavedPartnerProfiles();
    setSavedPartners(updated);
    if (updated.length > 0 && !loginEmail) {
      setLoginEmail(updated[0].email);
    }
    setRestoreNotice(
      language === 'hi'
        ? `क्लाउड से ${updated.length} पार्टनर प्रोफ़ाइल सिंक की गईं।`
        : `Synced ${updated.length} saved partner profile(s) from Cloud.`
    );
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setVerificationGate(null);

    try {
      const res = await fetch('/api/partner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const data = await res.json();

      if (res.status === 403 && data.verificationStatus) {
        setVerificationGate({
          status: data.verificationStatus,
          partner: data.partner,
          message: data.message,
        });
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Partner login failed');
      }

      setLoginPassword('');
      if (data.role === 'admin' && data.sessionToken && onAdminLoginSuccess) {
        onAdminLoginSuccess(data.sessionToken);
        onClose();
        return;
      }

      onAuthSuccess(data.partner, data.sessionToken);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setVerificationGate(null);

    try {
      const res = await fetch('/api/partner/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          businessName: businessName.trim(),
          email: regEmail.trim(),
          mobile: mobile.trim(),
          village: village.trim(),
          district: district.trim(),
          state: stateName.trim() || 'Bihar',
          fleetCountDeclared: Number(fleetCountDeclared) || 1,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Registration failed');
      }

      setSubmittedPartner(data.partner);
      if (data.partner) {
        setSavedPartners(savePartnerProfileForLogin(data.partner));
      }
      setLoginEmail(regEmail.trim());
      setRegPassword('');
      setMode('submitted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-md glass-dark rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 text-white max-h-[92dvh] overflow-y-auto animate-slide-up-sheet pb-safe">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800/80 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-1.5 pt-1 pr-6 pl-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight">
            {language === 'hi' ? 'KrishNova पार्टनर ऐप (मशीन मालिक)' : 'KrishNova Partner App (Machine Owner)'}
          </h3>
          <p className="text-xs text-slate-400">
            {language === 'hi'
              ? 'प्रोफ़ाइल सत्यापन के बाद ही पार्टनर ऐप में प्रवेश मिलता है'
              : 'Sign in unlocks only after KrishNova Admin verifies your owner profile'}
          </p>
        </div>

        {mode !== 'submitted' && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl neu-dark-inset text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setVerificationGate(null);
              }}
              className={`min-h-[40px] rounded-xl transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {language === 'hi' ? 'सत्यापित लॉगिन' : 'Partner Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setVerificationGate(null);
              }}
              className={`min-h-[40px] rounded-xl transition cursor-pointer ${
                mode === 'register'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {language === 'hi' ? 'नया मालिक पंजीकरण' : 'Register Owner Profile'}
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-500/15 border border-red-500/35 text-xs text-red-200 rounded-2xl">
            {error}
          </div>
        )}

        {verificationGate && (
          <div
            className={`p-4 rounded-2xl border space-y-2 text-xs ${
              verificationGate.status === 'pending'
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                : 'bg-red-500/15 border-red-500/40 text-red-200'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              {verificationGate.status === 'pending' ? (
                <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
              )}
              <span>
                {verificationGate.status === 'pending'
                  ? language === 'hi'
                    ? 'KrishNova सत्यापन लंबित है'
                    : 'KrishNova Verification Pending'
                  : language === 'hi'
                  ? 'प्रोफ़ाइल अस्वीकृत'
                  : 'Owner Profile Declined'}
              </span>
            </div>
            <p className="leading-relaxed opacity-90">{verificationGate.message}</p>
            {verificationGate.partner && (
              <p className="text-[11px] font-mono text-slate-300 pt-1">
                {verificationGate.partner.businessName} · {verificationGate.partner.email} · {verificationGate.partner.id}
              </p>
            )}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3.5 text-xs">
            {savedPartners.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-emerald-300">
                  {language === 'hi' ? 'सहेजे गए पार्टनर खाते:' : 'Saved Partner Accounts:'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {savedPartners.slice(0, 5).map((sp) => (
                    <div
                      key={sp.id}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] transition ${
                        loginEmail.trim().toLowerCase() === sp.email.toLowerCase()
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                          : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setLoginEmail(sp.email)}
                        className="text-left cursor-pointer"
                      >
                        <span className="block leading-tight">{sp.businessName || sp.fullName}</span>
                        <span className="block text-[10px] text-slate-400">{sp.email}</span>
                      </button>
                      <button
                        type="button"
                        aria-label="Remove saved partner"
                        onClick={() => setSavedPartners(removeSavedPartnerProfile(sp.email))}
                        className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-slate-300 font-bold uppercase mb-1.5">
                {language === 'hi' ? 'पार्टनर ईमेल (Email)' : 'Partner Email'}
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="owner@gmail.com"
                  className="w-full pl-10 pr-3 py-3 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-bold uppercase mb-1.5">
                {language === 'hi' ? 'पासवर्ड' : 'Password'}
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-12 py-3 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label="Toggle password visibility"
                  className="absolute right-1.5 top-1 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <span>
                {loading
                  ? language === 'hi'
                    ? 'सत्यापन जाँच रहे हैं...'
                    : 'Checking Verification...'
                  : language === 'hi'
                  ? 'पार्टनर ऐप में प्रवेश करें'
                  : 'Sign In to Partner App'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                disabled={syncing}
                onClick={handleCloudRestoreLogins}
                className="text-sky-300 hover:text-sky-200 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>
                  {language === 'hi' ? 'क्लाउड से खाता वापस लाएँ' : 'Restore Saved Accounts from Cloud'}
                </span>
              </button>
            </div>
            {restoreNotice && (
              <p className="text-[11px] text-emerald-300">{restoreNotice}</p>
            )}
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'मालिक का पूरा नाम *' : 'Owner Full Name *'}
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={language === 'hi' ? 'पूरा नाम' : 'Full Name'}
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'फार्म / फ्लीट का नाम *' : 'Fleet / Business Name *'}
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={language === 'hi' ? 'जैसे: माँ लक्ष्मी एग्रो' : 'e.g. Shakti Agro Fleet'}
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'ईमेल (लॉगिन आईडी) *' : 'Email (Login ID) *'}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    name="email"
                    autoComplete="username"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="owner@gmail.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? '10 अंकों का मोबाइल *' : '10-Digit Mobile *'}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="tel"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="98XXXXXXXX"
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'गाँव / कस्बा *' : 'Village *'}
                </label>
                <input
                  type="text"
                  required
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder="Village"
                  className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'जिला *' : 'District *'}
                </label>
                <input
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="District"
                  className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'राज्य' : 'State'}
                </label>
                <div className="relative">
                  <MapPin className="hidden" />
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Bihar"
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-bold mb-1">
                {language === 'hi' ? 'मशीनों की संख्या' : 'Machines Count'}
              </label>
              <div className="relative">
                <Tractor className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={fleetCountDeclared}
                  onChange={(e) => setFleetCountDeclared(Number(e.target.value) || 1)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-bold mb-1">
                {language === 'hi' ? 'पासवर्ड बनाएं (न्यूनतम 6 अक्षर) *' : 'Create Password (min 6 chars) *'}
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-12 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  className="absolute right-1.5 top-0.5 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 transition cursor-pointer"
            >
              {loading
                ? language === 'hi'
                  ? 'प्रोफ़ाइल भेजी जा रही है...'
                  : 'Submitting Profile...'
                : language === 'hi'
                ? 'सत्यापन हेतु मालिक प्रोफ़ाइल भेजें'
                : 'Submit Owner Profile for KrishNova Verification'}
            </button>
          </form>
        )}

        {mode === 'submitted' && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3 text-xs text-slate-200">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                {language === 'hi'
                  ? 'प्रोफ़ाइल सत्यापन हेतु सबमिट हो गई'
                  : 'Owner Profile Submitted for Verification'}
              </span>
            </div>
            <p className="leading-relaxed text-slate-300">
              {language === 'hi'
                ? 'KrishNova एडमिन द्वारा आपकी मालिक प्रोफ़ाइल सत्यापित होते ही आप अपने ईमेल व पासवर्ड से पार्टनर ऐप में लॉगिन कर सकेंगे।'
                : 'Once KrishNova Admin approves and verifies your owner profile, you can sign in to the Partner App using your email and password.'}
            </p>
            {submittedPartner && (
              <div className="p-3 rounded-xl neu-dark-inset font-mono text-[11px] space-y-1 text-slate-300">
                <div>ID: {submittedPartner.id}</div>
                <div>Business: {submittedPartner.businessName}</div>
                <div>Email: {submittedPartner.email}</div>
                <div className="text-amber-300">Status: Pending KrishNova Verification</div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full min-h-[44px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
            >
              {language === 'hi' ? 'सत्यापित लॉगिन पर जाएं' : 'Go to Partner Sign In'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
