import React, { useState } from 'react';
import {
  Store,
  X,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  Phone,
  User,
  Building2,
  ShieldAlert,
  Clock,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { CropBuyer } from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';

interface BuyerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (buyer: CropBuyer, sessionToken: string) => void;
  onAdminLoginSuccess?: (sessionToken: string) => void;
}

export const BuyerAuthModal: React.FC<BuyerAuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  onAdminLoginSuccess,
}) => {
  const { language } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register' | 'submitted'>('login');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [buyerType, setBuyerType] = useState<CropBuyer['buyerType']>('Mandi Trader');
  const [regEmail, setRegEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('Bihar');
  const [regPassword, setRegPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationGate, setVerificationGate] = useState<{
    status: 'pending' | 'rejected';
    buyer?: CropBuyer;
    message: string;
  } | null>(null);
  const [submittedBuyer, setSubmittedBuyer] = useState<CropBuyer | null>(null);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setVerificationGate(null);

    try {
      const res = await fetch('/api/fairprice/buyer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const data = await res.json();

      if (res.status === 403 && data.verificationStatus) {
        setVerificationGate({
          status: data.verificationStatus,
          buyer: data.buyer,
          message: data.message,
        });
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Buyer login failed');
      }

      setLoginPassword('');
      if (data.role === 'admin' && data.sessionToken && onAdminLoginSuccess) {
        onAdminLoginSuccess(data.sessionToken);
        onClose();
        return;
      }

      onAuthSuccess(data.buyer, data.sessionToken);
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
      const res = await fetch('/api/fairprice/buyer/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          businessName: businessName.trim(),
          buyerType,
          email: regEmail.trim(),
          mobile: mobile.trim(),
          district: district.trim(),
          state: stateName.trim() || 'Bihar',
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Buyer registration failed');
      }

      setSubmittedBuyer(data.buyer);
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

        <div className="text-center space-y-1.5 pt-1 px-6">
          <div className="w-12 h-12 rounded-2xl bg-amber-400/15 text-amber-300 border border-amber-400/30 flex items-center justify-center mx-auto">
            <Store className="w-6 h-6" />
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight">
            {language === 'hi' ? 'सत्यापित खरीदार (Buyer) लॉगिन' : 'Verified Crop Buyer Portal'}
          </h3>
          <p className="text-xs text-slate-400">
            {language === 'hi'
              ? 'KrishNova सत्यापन के बाद ही खरीदार किसान से संपर्क कर फसल खरीद सकते हैं'
              : 'KrishNova verification is required before buyers can view contacts and buy crops'}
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
              {language === 'hi' ? 'सत्यापित खरीदार लॉगिन' : 'Buyer Sign In'}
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
              {language === 'hi' ? 'नया खरीदार पंजीकरण' : 'Register as Buyer'}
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
                  ? 'खरीदार प्रोफ़ाइल अस्वीकृत'
                  : 'Buyer Profile Declined'}
              </span>
            </div>
            <p className="leading-relaxed opacity-90">{verificationGate.message}</p>
            {verificationGate.buyer && (
              <p className="text-[11px] font-mono text-slate-300 pt-1">
                {verificationGate.buyer.businessName} · {verificationGate.buyer.email} ·{' '}
                {verificationGate.buyer.id}
              </p>
            )}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-300 font-bold uppercase mb-1.5">
                {language === 'hi' ? 'खरीदार ईमेल' : 'Buyer Email'}
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="buyer@mandi.com"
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
                    ? 'जाँच हो रही है...'
                    : 'Verifying...'
                  : language === 'hi'
                  ? 'खरीदार लॉगिन करें'
                  : 'Sign In as Buyer'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'पूरा नाम *' : 'Buyer Full Name *'}
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={language === 'hi' ? 'पूरा नाम' : 'Full Name'}
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'मिल / फर्म का नाम *' : 'Mill / Mandi Firm *'}
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Kisan Agro Mill"
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-bold mb-1">
                {language === 'hi' ? 'खरीदार श्रेणी *' : 'Buyer Category *'}
              </label>
              <select
                value={buyerType}
                onChange={(e) => setBuyerType(e.target.value as CropBuyer['buyerType'])}
                className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
              >
                <option value="Mandi Trader">Mandi Trader / Arthiya</option>
                <option value="Grain / Rice / Sugar Mill">Grain / Rice / Sugar Mill</option>
                <option value="FPO / Procurement Agent">FPO / Govt Procurement Agent</option>
                <option value="Agro Processor">Agro Processor / Direct Buyer</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'ईमेल *' : 'Email *'}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="buyer@gmail.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'मोबाइल नंबर *' : 'Mobile Number *'}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    inputMode="numeric"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="98XXXXXXXX"
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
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
                  className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'राज्य' : 'State'}
                </label>
                <input
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Bihar"
                  className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-bold mb-1">
                {language === 'hi' ? 'पासवर्ड (न्यूनतम 6 अक्षर) *' : 'Password (min 6 chars) *'}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm cursor-pointer"
            >
              {loading
                ? '...'
                : language === 'hi'
                ? 'खरीदार सत्यापन हेतु सबमिट करें'
                : 'Submit Buyer Profile for KrishNova Verification'}
            </button>
          </form>
        )}

        {mode === 'submitted' && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3 text-xs text-slate-200">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                {language === 'hi'
                  ? 'खरीदार प्रोफ़ाइल सत्यापन के लिए भेजी गई'
                  : 'Buyer Profile Submitted for Verification'}
              </span>
            </div>
            <p className="leading-relaxed text-slate-300">
              {language === 'hi'
                ? 'KrishNova एडमिन द्वारा सत्यापित होने के बाद आप लॉगिन कर किसानों के सत्यापित फसल लॉट खरीद सकेंगे।'
                : 'Once verified by KrishNova Admin, you can sign in to view farmer contact details and send purchase offers.'}
            </p>
            {submittedBuyer && (
              <div className="p-3 rounded-xl neu-dark-inset font-mono text-[11px] space-y-1 text-slate-300">
                <div>ID: {submittedBuyer.id}</div>
                <div>Business: {submittedBuyer.businessName}</div>
                <div className="text-amber-300">Status: Pending KrishNova Verification</div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full min-h-[44px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
            >
              {language === 'hi' ? 'खरीदार लॉगिन पर जाएं' : 'Go to Buyer Sign In'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
