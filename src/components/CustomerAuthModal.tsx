import React, { useState, useEffect } from 'react';
import { Customer } from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  Tractor,
  ShieldCheck,
  ArrowRight,
  User,
  MapPin,
  Sparkles,
  X,
  KeyRound,
  CheckCircle2,
  RefreshCw,
  Smartphone,
  Mail,
  Eye,
  EyeOff,
  Camera,
  Copy,
  Check,
} from 'lucide-react';

interface CustomerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (customer: Customer, sessionToken?: string) => void;
  onAdminLoginSuccess?: (sessionToken?: string) => void;
}

async function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 360;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function isValidIndianMobile(digits: string): boolean {
  if (!/^[6-9]\d{9}$/.test(digits)) return false;
  if (/^(\d)\1{9}$/.test(digits)) return false;
  return true;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  onAdminLoginSuccess,
}) => {
  const { language } = useLanguage();
  // Sequential flow: 1) mobile -> 2) otp -> 3) register (new users) OR welcome_back (existing verified users)
  const [step, setStep] = useState<'mobile' | 'otp' | 'register' | 'welcome_back' | 'email'>('mobile');
  const [emailInput, setEmailInput] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [showEmailPassword, setShowEmailPassword] = useState(false);
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [receivedOtp, setReceivedOtp] = useState<string | null>(null);
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [deliveryChannel, setDeliveryChannel] = useState<'sms' | 'in-app'>('in-app');
  const [verificationToken, setVerificationToken] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [retrievedAccount, setRetrievedAccount] = useState<{
    customer: Customer;
    sessionToken?: string;
    bookingsCount: number;
  } | null>(null);

  // Registration fields (only rendered after OTP verification succeeds for new users)
  const [fullName, setFullName] = useState('');
  const [village, setVillage] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('Bihar');
  const [profilePhotoDataUrl, setProfilePhotoDataUrl] = useState<string>('');

  useEffect(() => {
    if (!isOpen) {
      setStep('mobile');
      setOtp('');
      setReceivedOtp(null);
      setCopiedOtp(false);
      setVerificationToken('');
      setRetrievedAccount(null);
      setProfilePhotoDataUrl('');
      setEmailPassword('');
      setError(null);
      setInfoNotice(null);
      setResendCooldown(0);
    }
  }, [isOpen]);

  // Automatically redirect returning farmer to their dashboard after displaying saved profile & details
  useEffect(() => {
    if (step !== 'welcome_back' || !retrievedAccount) return;
    const timer = setTimeout(() => {
      onAuthSuccess(retrievedAccount.customer, retrievedAccount.sessionToken);
      onClose();
    }, 1800);
    return () => clearTimeout(timer);
  }, [step, retrievedAccount, onAuthSuccess, onClose]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Browser WebOTP API autofill support for real SMS on supported mobile browsers
  useEffect(() => {
    if (step !== 'otp' || deliveryChannel !== 'sms') return;
    if (typeof window === 'undefined' || !('OTPCredential' in window) || !navigator.credentials) {
      return;
    }

    const abortController = new AbortController();
    (navigator.credentials as unknown as {
      get: (opts: unknown) => Promise<{ code?: string } | null>;
    })
      .get({
        otp: { transport: ['sms'] },
        signal: abortController.signal,
      })
      .then((cred) => {
        if (cred?.code) {
          const digits = cred.code.replace(/\D/g, '').slice(0, 6);
          if (digits) setOtp(digits);
        }
      })
      .catch(() => {});

    return () => {
      abortController.abort();
    };
  }, [step, deliveryChannel]);

  if (!isOpen) return null;

  // STEP 1: Request OTP
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetMobile = mobile.replace(/\D/g, '');
    if (!isValidIndianMobile(targetMobile)) {
      setError(
        language === 'hi'
          ? 'कृपया 6-9 से शुरू होने वाला वास्तविक 10 अंकों का मोबाइल नंबर दर्ज करें'
          : 'Please enter a genuine 10-digit Indian mobile number starting with 6-9'
      );
      return;
    }

    setLoading(true);
    setError(null);
    setInfoNotice(null);
    setOtp('');
    setReceivedOtp(null);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: targetMobile }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.retryAfterSeconds) {
          setResendCooldown(data.retryAfterSeconds);
        }
        throw new Error(data.message || 'Failed to send OTP');
      }

      const channel = data.deliveryChannel === 'sms' ? 'sms' : 'in-app';
      const hasInlineOtp = Boolean(data.otp);
      setDeliveryChannel(channel);
      setMobile(targetMobile);
      setResendCooldown(30);

      if (hasInlineOtp) {
        const cleanCode = String(data.otp).replace(/\D/g, '').slice(0, 6);
        setReceivedOtp(cleanCode);
      }

      setStep('otp');
      if (channel === 'sms') {
        setInfoNotice(
          language === 'hi'
            ? `+91 ${targetMobile} पर SMS द्वारा 6 अंकों का OTP भेजा गया है। कृपया OTP दर्ज या पेस्ट करें।`
            : `6-digit OTP sent via SMS to +91 ${targetMobile}. Please enter or paste your OTP.`
        );
      } else if (hasInlineOtp) {
        setInfoNotice(
          language === 'hi'
            ? data.smsFallbackReason === 'delivery_failed'
              ? `SMS गेटवे से संदेश नहीं गया, इसलिए परीक्षण के लिए OTP नीचे दिखाया गया है।`
              : `SMS गेटवे सेट नहीं है, इसलिए आपका OTP नीचे दिखाया गया है। इसे कॉपी करके दर्ज करें।`
            : data.smsFallbackReason === 'delivery_failed'
            ? `SMS delivery failed, so your 6-digit OTP is shown below for testing.`
            : `SMS gateway is not configured yet, so your 6-digit OTP is shown below. Copy and enter it to continue.`
        );
      } else {
        setError(
          language === 'hi'
            ? data.smsFallbackReason === 'delivery_failed'
              ? `SMS गेटवे +91 ${targetMobile} पर OTP नहीं भेज सका। कृपया एडमिन से सक्रिय OTP लें या SMS सेटिंग जाँचें।`
              : `लाइव SMS सेवा अभी सक्रिय नहीं है। एडमिन पैनल (Deploy → Pending OTPs) से अपना OTP प्राप्त करें या पासवर्ड से लॉगिन करें।`
            : data.smsFallbackReason === 'delivery_failed'
            ? `The SMS gateway could not deliver the OTP to +91 ${targetMobile}. Ask Admin for the active code or verify your SMS provider settings.`
            : `Live SMS delivery is not configured on the server yet. Get your active OTP from Admin Panel → Deploy → Pending OTPs, or ask Admin to configure FAST2SMS_API_KEY / Twilio.`
        );
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'OTP भेजने में समस्या आई'
          : 'Error sending OTP'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted) {
      setOtp(pasted);
      setError(null);
    }
  };

  // STEP 2: Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setError(
        language === 'hi'
          ? 'कृपया 6 अंकों का OTP कोड दर्ज करें'
          : 'Please enter the 6-digit verification code'
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, otp: cleanOtp }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(
          data.message || (language === 'hi' ? 'गलत OTP कोड' : 'Invalid verification code')
        );
      }

      if (data.exists && data.customer) {
        setInfoNotice(null);
        setReceivedOtp(null);
        setRetrievedAccount({
          customer: data.customer,
          sessionToken: data.sessionToken,
          bookingsCount: Array.isArray(data.bookings) ? data.bookings.length : 0,
        });
        setStep('welcome_back');
      } else if (data.verificationToken) {
        setVerificationToken(data.verificationToken);
        setInfoNotice(null);
        setStep('register');
      } else {
        throw new Error('Verification token missing');
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'अमान्य OTP कोड'
          : 'Invalid OTP entered'
      );
    } finally {
      setLoading(false);
    }
  };

  // STEP 3: Registration Screen (strictly AFTER OTP verification)
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationToken) {
      setStep('mobile');
      setError(language === 'hi' ? 'कृपया पहले OTP सत्यापित करें' : 'Please verify OTP first');
      return;
    }

    if (!fullName.trim() || !village.trim() || !fullAddress.trim() || !district.trim() || !stateName) {
      setError(
        language === 'hi'
          ? 'कृपया सभी आवश्यक जानकारी भरें'
          : 'Please fill in all required registration fields'
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          mobile,
          village: village.trim(),
          fullAddress: fullAddress.trim(),
          district: district.trim(),
          state: stateName,
          verificationToken,
          ...(profilePhotoDataUrl ? { profilePhotoDataUrl } : {}),
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Registration failed');
      }

      onAuthSuccess(data.customer, data.sessionToken);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration error');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !emailPassword) {
      setError(
        language === 'hi'
          ? 'कृपया ईमेल और पासवर्ड दर्ज करें'
          : 'Please enter email and password'
      );
      return;
    }

    setLoading(true);
    setError(null);
    setInfoNotice(null);

    try {
      const res = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput.trim(), password: emailPassword }),
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.sessionToken) {
        throw new Error(
          data.message ||
            (language === 'hi' ? 'अमान्य ईमेल या पासवर्ड' : 'Invalid email or password')
        );
      }

      setEmailPassword('');
      if (onAdminLoginSuccess) {
        onAdminLoginSuccess(data.sessionToken);
      }
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'लॉगिन विफल रहा'
          : 'Sign in failed'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/75 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-md neu-surface rounded-t-3xl sm:rounded-3xl shadow-2xl border border-white/80 overflow-hidden max-h-[92dvh] overflow-y-auto animate-slide-up-sheet pb-safe">
        {/* Top Glass Brand Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 p-5 sm:p-6 text-white relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-white/85 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3 pr-10">
            <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/25 shrink-0">
              <Tractor className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold">
                Krish<span className="text-emerald-300">Nova</span>
              </h2>
              <p className="text-xs text-emerald-100/90">
                {step === 'welcome_back'
                  ? language === 'hi'
                    ? 'खाता पहचान लिया गया • डैशबोर्ड लोड हो रहा है'
                    : 'Account Retrieved • Opening Dashboard'
                  : step === 'register'
                  ? language === 'hi'
                    ? 'चरण 2: नया किसान पंजीकरण'
                    : 'Step 2: Complete Registration'
                  : language === 'hi'
                  ? 'चरण 1: मोबाइल OTP सत्यापन'
                  : 'Step 1: Mobile OTP Verification'}
              </p>
            </div>
          </div>

          {/* Step Indicator Bar */}
          <div className="mt-4 flex items-center gap-2 text-[11px] font-bold">
            <span
              className={`px-2.5 py-1 rounded-full ${
                step === 'mobile' || step === 'otp'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-emerald-500/30 text-emerald-100'
              }`}
            >
              1. {language === 'hi' ? 'OTP सत्यापन' : 'OTP Verify'}
            </span>
            <span className="text-emerald-300/70">→</span>
            <span
              className={`px-2.5 py-1 rounded-full ${
                step === 'register' || step === 'welcome_back'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-emerald-100/70'
              }`}
            >
              2.{' '}
              {step === 'welcome_back'
                ? language === 'hi'
                  ? 'डैशबोर्ड प्रवेश'
                  : 'Existing Dashboard'
                : language === 'hi'
                ? 'पंजीकरण / प्रवेश'
                : 'Register / Enter'}
            </span>
          </div>
        </div>

        {/* Verification Code Display (Copyable for paste — never auto-filled into box) */}
        {step === 'otp' && receivedOtp && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-5 py-3 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-950">
              <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <span className="font-bold">
                  {language === 'hi' ? 'आपका OTP कोड:' : 'Your OTP Code:'}{' '}
                </span>
                <span className="font-mono text-sm font-black tracking-widest text-emerald-900 bg-emerald-200/80 px-2 py-0.5 rounded-lg tabular-nums select-all">
                  {receivedOtp}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(receivedOtp).catch(() => {});
                setCopiedOtp(true);
                setTimeout(() => setCopiedOtp(false), 2000);
              }}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-xs cursor-pointer transition flex items-center gap-1"
            >
              {copiedOtp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>
                {copiedOtp
                  ? language === 'hi'
                    ? 'कॉपी हुआ'
                    : 'Copied'
                  : language === 'hi'
                  ? 'कॉपी करें'
                  : 'Copy'}
              </span>
            </button>
          </div>
        )}

        <div className="p-5 sm:p-6">
          {error && (
            <div className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
              {error}
            </div>
          )}
          {infoNotice && (
            <div className="mb-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold">
              {infoNotice}
            </div>
          )}

          {/* STEP 1A: ENTER MOBILE NUMBER */}
          {step === 'mobile' && (
            <form onSubmit={handleSendOtp} className="space-y-5">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {language === 'hi' ? 'मोबाइल नंबर सत्यापित करें' : 'Verify Mobile with OTP'}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {language === 'hi'
                    ? 'पहले अपना 10 अंकों का मोबाइल नंबर डालकर OTP सत्यापित करें। सत्यापन के बाद नया पंजीकरण खुलेगा।'
                    : 'Verify your 10-digit mobile number via OTP first. New farmers will proceed to registration right after verification.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  {language === 'hi' ? 'मोबाइल नंबर *' : 'Mobile Number *'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500 text-sm font-bold">
                    +91
                  </div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder={language === 'hi' ? '10 अंकों का नंबर दर्ज करें' : 'Enter 10-digit mobile'}
                    className="w-full pl-14 pr-4 py-3.5 rounded-2xl neu-inset focus:outline-none focus:ring-2 focus:ring-emerald-600 text-slate-900 font-mono text-base font-bold"
                    autoFocus
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || mobile.length < 10}
                className="w-full min-h-[48px] py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
              >
                {loading ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Smartphone className="w-4 h-4" />
                    <span>{language === 'hi' ? 'OTP भेजें' : 'Send OTP'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="pt-2 border-t border-slate-200/80 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfoNotice(null);
                    setStep('email');
                  }}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-emerald-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>
                    {language === 'hi'
                      ? 'Gmail व पासवर्ड से लॉगिन करें'
                      : 'Sign in with Gmail & Password'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* STEP 1C: GMAIL & PASSWORD LOGIN */}
          {step === 'email' && (
            <form onSubmit={handleEmailSignIn} className="space-y-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {language === 'hi' ? 'Gmail व पासवर्ड से लॉगिन' : 'Sign In with Gmail'}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {language === 'hi'
                    ? 'अपनी पंजीकृत Gmail आईडी और पासवर्ड दर्ज करें।'
                    : 'Enter your registered Gmail ID and password.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {language === 'hi' ? 'Gmail आईडी *' : 'Gmail ID *'}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="name@gmail.com"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl neu-inset focus:outline-none focus:ring-2 focus:ring-emerald-600 text-slate-900 text-base sm:text-sm font-semibold"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {language === 'hi' ? 'पासवर्ड *' : 'Password *'}
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    type={showEmailPassword ? 'text' : 'password'}
                    required
                    value={emailPassword}
                    onChange={(e) => setEmailPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-12 py-3 rounded-2xl neu-inset focus:outline-none focus:ring-2 focus:ring-emerald-600 text-slate-900 text-base sm:text-sm font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEmailPassword((prev) => !prev)}
                    tabIndex={-1}
                    aria-label={showEmailPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showEmailPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !emailInput.trim() || !emailPassword}
                className="w-full min-h-[48px] py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
              >
                {loading ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <span>{language === 'hi' ? 'लॉगिन करें' : 'Sign In'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="pt-2 border-t border-slate-200/80 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfoNotice(null);
                    setStep('mobile');
                  }}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  {language === 'hi'
                    ? '← मोबाइल OTP लॉगिन पर वापस जाएं'
                    : '← Back to Mobile OTP Login'}
                </button>
              </div>
            </form>
          )}

          {/* STEP 1B: AUTO-FILLED / SMS ONE-TIME-CODE OTP VERIFICATION */}
          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {language === 'hi' ? 'OTP सत्यापित करें' : 'Verify 6-Digit OTP'}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {deliveryChannel === 'sms'
                    ? language === 'hi'
                      ? 'SMS भेजा गया:'
                      : 'SMS sent to'
                    : language === 'hi'
                    ? 'मोबाइल नंबर:'
                    : 'Verifying'}{' '}
                  <span className="font-bold text-slate-900 font-mono">+91 {mobile}</span>{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setStep('mobile');
                      setOtp('');
                      setReceivedOtp(null);
                      setError(null);
                      setInfoNotice(null);
                    }}
                    className="text-emerald-700 underline font-bold ml-1 cursor-pointer"
                  >
                    {language === 'hi' ? 'बदलें' : 'Change'}
                  </button>
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  {language === 'hi' ? '6 अंकों का OTP *' : '6-Digit OTP *'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <input
                    type="text"
                    name="one-time-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onPaste={handleOtpPaste}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="• • • • • •"
                    className="w-full pl-11 pr-4 py-3.5 rounded-2xl neu-inset focus:outline-none focus:ring-2 focus:ring-emerald-600 text-slate-900 font-mono text-center tracking-[0.25em] text-lg font-bold"
                    autoFocus
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full min-h-[48px] py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
              >
                {loading ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>{language === 'hi' ? 'OTP सत्यापित करें' : 'Verify OTP & Continue'}</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading}
                  onClick={() => handleSendOtp()}
                  className="min-h-[40px] hover:text-emerald-700 disabled:text-slate-400 disabled:cursor-not-allowed font-bold cursor-pointer tabular-nums"
                >
                  {resendCooldown > 0
                    ? language === 'hi'
                      ? `${resendCooldown} सेकंड में पुनः भेजें`
                      : `Resend in ${resendCooldown}s`
                    : language === 'hi'
                    ? 'OTP दोबारा भेजें'
                    : 'Resend OTP'}
                </button>
                <span>{language === 'hi' ? '5 मिनट तक मान्य' : 'Valid for 5 mins'}</span>
              </div>
            </form>
          )}

          {/* STEP 2A: RETURNING FARMER ACCOUNT IDENTIFIED — AUTO-RETRIEVAL & REDIRECT (NO RE-REGISTRATION) */}
          {step === 'welcome_back' && retrievedAccount && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {language === 'hi'
                    ? 'आपका पंजीकृत खाता मिल गया — दोबारा पंजीकरण नहीं करना होगा!'
                    : 'Existing account identified — no registration required!'}
                </span>
              </div>

              {/* Saved Profile Photo & Name Card */}
              <div className="neu-card rounded-3xl p-4 flex items-center gap-4">
                {retrievedAccount.customer.profilePhotoDataUrl ? (
                  <img
                    src={retrievedAccount.customer.profilePhotoDataUrl}
                    alt={retrievedAccount.customer.fullName}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-500 shadow-md shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-2xl flex items-center justify-center shadow-md shrink-0">
                    {retrievedAccount.customer.fullName.charAt(0).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    {retrievedAccount.customer.tier} NOVA • {retrievedAccount.customer.membershipId}
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-900 truncate">
                    {retrievedAccount.customer.fullName}
                  </h3>
                  <p className="text-xs font-mono text-slate-600">
                    +91 {retrievedAccount.customer.mobile}
                  </p>
                </div>
              </div>

              {/* Auto-Retrieved Saved Personal Details */}
              <div className="neu-inset rounded-2xl p-4 space-y-2.5 text-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {language === 'hi'
                    ? 'सहेजा गया विवरण स्वतः भर दिया गया:'
                    : 'Automatically Retrieved Saved Details:'}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-[10px] text-slate-500 block">
                      {language === 'hi' ? 'गांव' : 'Village'}
                    </span>
                    <span className="font-bold text-slate-900">{retrievedAccount.customer.village}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">
                      {language === 'hi' ? 'जिला / राज्य' : 'District / State'}
                    </span>
                    <span className="font-bold text-slate-900">
                      {retrievedAccount.customer.district}, {retrievedAccount.customer.state}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">
                    {language === 'hi' ? 'पूरा पता' : 'Saved Address'}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {retrievedAccount.customer.fullAddress}
                  </span>
                </div>
                <div className="pt-1 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-emerald-800 font-bold tabular-nums">
                  <span>
                    {language === 'hi' ? 'पिछली बुकिंग:' : 'Saved Bookings:'}{' '}
                    {retrievedAccount.bookingsCount}
                  </span>
                  <span>
                    {language === 'hi' ? 'पूर्ण सेवाएं:' : 'Verified Jobs:'}{' '}
                    {retrievedAccount.customer.completedServicesCount}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAuthSuccess(retrievedAccount.customer, retrievedAccount.sessionToken);
                  onClose();
                }}
                className="w-full min-h-[48px] py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>
                  {language === 'hi'
                    ? 'डैशबोर्ड पर जा रहे हैं — अभी खोलें'
                    : 'Redirecting to Your Dashboard — Open Now'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* STEP 2B: REGISTRATION PAGE (STRICTLY ONLY SHOWN AFTER OTP VERIFIED FOR NEW FARMERS) */}
          {step === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{language === 'hi' ? 'नया किसान पंजीकरण' : 'New Farmer Registration'}</span>
                  </div>
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-mono font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>+91 {mobile}</span>
                  </div>
                </div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {language === 'hi' ? 'अपना सदस्यता कार्ड बनाएं' : 'Create Your Digital Pass'}
                </h3>
              </div>

              {/* Optional Profile Photo Upload for Future Logins & Card */}
              <div className="flex items-center gap-3 p-3 rounded-2xl neu-inset">
                {profilePhotoDataUrl ? (
                  <img
                    src={profilePhotoDataUrl}
                    alt="Profile preview"
                    className="w-14 h-14 rounded-2xl object-cover border border-emerald-400 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Camera className="w-6 h-6" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-800">
                    {language === 'hi' ? 'प्रोफ़ाइल फ़ोटो (वैकल्पिक)' : 'Profile Photo (Optional)'}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {language === 'hi'
                      ? 'दोबारा लॉगिन करने पर आपका नाम व फ़ोटो अपने आप दिखेगा'
                      : 'Displayed automatically whenever you sign back in'}
                  </p>
                  <label className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl neu-btn text-[11px] font-bold text-emerald-800 cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>
                      {profilePhotoDataUrl
                        ? language === 'hi'
                          ? 'फ़ोटो बदलें'
                          : 'Change Photo'
                        : language === 'hi'
                        ? 'फ़ोटो अपलोड करें'
                        : 'Upload Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await resizeAvatarToDataUrl(file);
                          setProfilePhotoDataUrl(dataUrl);
                        } catch {
                          setError(
                            language === 'hi'
                              ? 'फ़ोटो पढ़ने में त्रुटि हुई'
                              : 'Could not process selected photo'
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'hi' ? 'पूरा नाम *' : 'Full Name *'}
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={language === 'hi' ? 'अपना पूरा नाम लिखें' : 'Enter your full name'}
                    className="w-full pl-10 pr-3 py-3 rounded-2xl neu-inset text-base sm:text-sm focus:ring-2 focus:ring-emerald-600 text-slate-900 font-semibold"
                    autoFocus
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'hi' ? 'गांव / ग्राम *' : 'Village *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder={language === 'hi' ? 'गांव का नाम' : 'Village name'}
                    className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm focus:ring-2 focus:ring-emerald-600 text-slate-900 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'hi' ? 'जिला *' : 'District *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder={language === 'hi' ? 'जिला का नाम' : 'District name'}
                    className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm focus:ring-2 focus:ring-emerald-600 text-slate-900 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'hi' ? 'खेत व निवास का पता *' : 'Farm & Home Address *'}
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <textarea
                    required
                    rows={2}
                    value={fullAddress}
                    onChange={(e) => setFullAddress(e.target.value)}
                    placeholder={language === 'hi' ? 'मकान, मोहल्ला या नजदीकी स्थान' : 'Ward, Panchayat or landmark'}
                    className="w-full pl-10 pr-3 py-3 rounded-2xl neu-inset text-base sm:text-sm focus:ring-2 focus:ring-emerald-600 text-slate-900 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'hi' ? 'राज्य *' : 'State *'}
                </label>
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm focus:ring-2 focus:ring-emerald-600 text-slate-900 font-semibold"
                >
                  <option value="Bihar">Bihar</option>
                  <option value="Uttar Pradesh">Uttar Pradesh</option>
                  <option value="Madhya Pradesh">Madhya Pradesh</option>
                  <option value="Jharkhand">Jharkhand</option>
                  <option value="Punjab">Punjab</option>
                  <option value="Haryana">Haryana</option>
                  <option value="Rajasthan">Rajasthan</option>
                  <option value="Maharashtra">Maharashtra</option>
                  <option value="Gujarat">Gujarat</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
              >
                {loading ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" />
                    <span>{language === 'hi' ? 'पंजीकरण पूरा करें' : 'Complete Registration'}</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
