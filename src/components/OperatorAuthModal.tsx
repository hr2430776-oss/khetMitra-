import React, { useState } from 'react';
import { UserCheck, X, Mail, KeyRound, Eye, EyeOff, ArrowRight, Cloud, Trash2 } from 'lucide-react';
import { PartnerOperator, PartnerOwner } from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useFirebaseSync } from '../context/FirebaseContext.tsx';
import {
  getSavedOperatorProfiles,
  removeSavedOperatorProfile,
  SavedOperatorProfile,
} from '../utils/savedAccounts.ts';

interface OperatorAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (operator: PartnerOperator, sessionToken: string, partner?: PartnerOwner) => void;
  onAdminLoginSuccess?: (sessionToken: string) => void;
}

export const OperatorAuthModal: React.FC<OperatorAuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  onAdminLoginSuccess,
}) => {
  const { language } = useLanguage();
  const { user: firebaseUser, connectGoogleSync, restoreFleetFromCloud, syncing } = useFirebaseSync();
  const [savedOperators, setSavedOperators] = useState<SavedOperatorProfile[]>(() =>
    getSavedOperatorProfiles()
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCloudRestoreOperators = async () => {
    setError(null);
    setRestoreNotice(null);
    if (!firebaseUser) {
      await connectGoogleSync();
    } else {
      await restoreFleetFromCloud();
    }
    const updated = getSavedOperatorProfiles();
    setSavedOperators(updated);
    if (updated.length > 0 && !email) {
      setEmail(updated[0].email);
    }
    setRestoreNotice(
      language === 'hi'
        ? `क्लाउड से ${updated.length} ऑपरेटर खाते सिंक किए गए।`
        : `Synced ${updated.length} saved operator login(s) from Cloud.`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/operator/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Operator sign in failed');
      }

      setPassword('');
      if (data.role === 'admin' && data.sessionToken && onAdminLoginSuccess) {
        onAdminLoginSuccess(data.sessionToken);
        onClose();
        return;
      }

      onAuthSuccess(data.operator, data.sessionToken, data.partner);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-sm glass-dark rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-5 text-white animate-slide-up-sheet pb-safe">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800/80 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-2 pt-2">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-400 border border-sky-500/30 flex items-center justify-center mx-auto">
            <UserCheck className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-bold tracking-tight">
            {language === 'hi' ? 'ऑपरेटर / ड्राइवर ऐप लॉगिन' : 'KhetMitra Operator App'}
          </h3>
          <p className="text-xs text-slate-400">
            {language === 'hi'
              ? 'अपने मशीन मालिक द्वारा दिया गया Gmail आईडी और पासवर्ड दर्ज करें'
              : 'Sign in with the Gmail ID & password provided by your Machine Owner'}
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-500/15 border border-red-500/35 text-xs text-red-200 rounded-2xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {savedOperators.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold text-sky-300">
                {language === 'hi' ? 'सहेजे गए ऑपरेटर लॉगिन:' : 'Saved Operator Logins:'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {savedOperators.slice(0, 6).map((op) => (
                  <div
                    key={op.id}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] transition ${
                      email.trim().toLowerCase() === op.email.toLowerCase()
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-bold'
                        : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setEmail(op.email)}
                      className="text-left cursor-pointer"
                    >
                      <span className="block leading-tight">{op.name}</span>
                      <span className="block text-[10px] text-slate-400">{op.email}</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Remove saved operator"
                      onClick={() => setSavedOperators(removeSavedOperatorProfile(op.email))}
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
            <label className="block text-xs text-slate-300 font-bold uppercase mb-1.5">
              {language === 'hi' ? 'ऑपरेटर Gmail आईडी' : 'Operator Gmail ID'}
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-500" />
              <input
                type="email"
                name="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="driver.name@gmail.com"
                className="w-full pl-10 pr-3 py-3 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 font-bold uppercase mb-1.5">
              {language === 'hi' ? 'पासवर्ड' : 'Password'}
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-500" />
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-12 py-3 rounded-2xl neu-dark-inset text-base sm:text-sm text-white focus:ring-2 focus:ring-sky-500 focus:outline-none"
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
            className="w-full min-h-[48px] py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm shadow-lg shadow-sky-500/20 transition cursor-pointer flex items-center justify-center gap-2"
          >
            <span>
              {loading
                ? language === 'hi'
                  ? 'लॉगिन हो रहा है...'
                  : 'Signing In...'
                : language === 'hi'
                ? 'ऑपरेटर ऐप खोलें'
                : 'Sign In to Operator App'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-between text-[11px]">
            <button
              type="button"
              disabled={syncing}
              onClick={handleCloudRestoreOperators}
              className="text-sky-300 hover:text-sky-200 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {language === 'hi' ? 'क्लाउड से ऑपरेटर वापस लाएँ' : 'Restore Saved Logins from Cloud'}
              </span>
            </button>
          </div>
          {restoreNotice && (
            <p className="text-[11px] text-emerald-300">{restoreNotice}</p>
          )}
        </form>
      </div>
    </div>
  );
};
