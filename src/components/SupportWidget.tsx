import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  Headset,
  Phone,
  MessageCircle,
  Mail,
  Copy,
  Check,
  X,
  User,
} from 'lucide-react';

const SUPPORT_NAME = 'Harshraj';
const SUPPORT_NAME_HI = 'हर्षराज';
const SUPPORT_MOBILE = '9321886560';
const SUPPORT_TEL = '+919321886560';
const SUPPORT_WHATSAPP_NUMBER = '919321886560';
const SUPPORT_EMAIL = 'hr2430776@gmail.com';

interface SupportWidgetProps {
  prefillName?: string;
  prefillMobile?: string;
}

export const SupportWidget: React.FC<SupportWidgetProps> = ({
  prefillName = '',
  prefillMobile = '',
}) => {
  const { language } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<'phone' | 'email' | null>(null);
  const [senderName, setSenderName] = useState(prefillName);
  const [senderMobile, setSenderMobile] = useState(prefillMobile);
  const [message, setMessage] = useState('');

  // Sync active signed-in user's name and mobile when session changes
  useEffect(() => {
    setSenderName(prefillName);
  }, [prefillName]);

  useEffect(() => {
    setSenderMobile(prefillMobile);
  }, [prefillMobile]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleCopy = async (field: 'phone' | 'email', value: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((current) => (current === field ? null : current));
      }, 2000);
    } catch {
      // Clipboard API unavailable in restricted context; no-op cleanly
    }
  };

  const { whatsappHref, mailtoHref } = useMemo(() => {
    const cleanName = senderName.trim();
    const cleanMobile = senderMobile.trim();
    const cleanMessage = message.trim();

    const greeting =
      language === 'hi' ? 'नमस्ते हर्षराज जी,' : 'Hello Harshraj,';
    const lines = [
      greeting,
      cleanName
        ? `${language === 'hi' ? 'नाम' : 'Name'}: ${cleanName}`
        : '',
      cleanMobile
        ? `${language === 'hi' ? 'मोबाइल' : 'Mobile'}: ${cleanMobile}`
        : '',
      cleanMessage
        ? `${language === 'hi' ? 'संदेश' : 'Message'}: ${cleanMessage}`
        : language === 'hi'
          ? 'मुझे KhetMitra से जुड़ी सहायता चाहिए।'
          : 'I need support with KhetMitra.',
    ].filter(Boolean);

    const composedBody = lines.join('\n');
    const subjectBase =
      language === 'hi' ? 'KhetMitra सहायता अनुरोध' : 'KhetMitra Support Request';
    const emailSubject = cleanName ? `${subjectBase} - ${cleanName}` : subjectBase;

    return {
      whatsappHref: `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(
        composedBody
      )}`,
      mailtoHref: `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
        emailSubject
      )}&body=${encodeURIComponent(composedBody)}`,
    };
  }, [senderName, senderMobile, message, language]);

  return (
    <>
      {/* Global Floating Support Trigger Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setCopiedField(null);
            setIsOpen(true);
          }}
          aria-label={language === 'hi' ? 'हर्षराज सहायता खोलें' : 'Open Support'}
          className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 no-print min-h-[48px] px-4 py-2.5 rounded-2xl bg-emerald-900 hover:bg-emerald-800 text-white font-extrabold text-sm shadow-2xl shadow-emerald-950/35 border border-emerald-400/40 flex items-center gap-2.5 cursor-pointer transition active:scale-95"
        >
          <Headset className="w-5 h-5 text-amber-300 shrink-0" />
          <span>{language === 'hi' ? 'सहायता' : 'Support'}</span>
        </button>
      )}

      {/* Support Contact Sheet / Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="support-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsOpen(false);
            }
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl neu-surface overflow-hidden shadow-2xl border border-white/80 animate-slide-up-sheet max-h-[92dvh] flex flex-col">
            {/* Header */}
            <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white px-5 pt-5 pb-4 flex items-center justify-between gap-3 border-b border-emerald-700/40 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <Headset className="w-5 h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="support-dialog-title"
                    className="font-black text-base sm:text-lg leading-tight truncate"
                  >
                    {language === 'hi' ? 'KhetMitra सहायता केंद्र' : 'KhetMitra Support'}
                  </h2>
                  <p className="text-xs text-emerald-100/90 mt-0.5 truncate">
                    {language === 'hi'
                      ? `${SUPPORT_NAME_HI} से सीधा संपर्क`
                      : `Direct help from ${SUPPORT_NAME}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={language === 'hi' ? 'बंद करें' : 'Close support'}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-4 pb-safe">
              {/* Contact Details Card */}
              <div className="neu-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-3 pb-2.5 border-b border-slate-300/60">
                  <div className="w-10 h-10 rounded-xl neu-inset text-emerald-800 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {language === 'hi' ? 'सहायता प्रमुख' : 'Support Contact'}
                    </p>
                    <p className="text-base font-black text-slate-900 leading-tight">
                      {language === 'hi' ? `${SUPPORT_NAME} (${SUPPORT_NAME_HI})` : SUPPORT_NAME}
                    </p>
                  </div>
                </div>

                {/* Mobile Row */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500">
                      {language === 'hi' ? 'मोबाइल / WhatsApp' : 'Mobile / WhatsApp'}
                    </p>
                    <p className="text-sm sm:text-base font-black text-slate-900 tabular-nums">
                      +91 {SUPPORT_MOBILE}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('phone', SUPPORT_MOBILE)}
                    aria-label={language === 'hi' ? 'मोबाइल नंबर कॉपी करें' : 'Copy mobile number'}
                    className="min-w-[44px] min-h-[44px] px-3 rounded-xl neu-btn text-xs font-bold text-emerald-800 flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedField === 'phone' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>{language === 'hi' ? 'कॉपी किया' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>{language === 'hi' ? 'कॉपी' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Email Row */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500">
                      {language === 'hi' ? 'ईमेल पता' : 'Email Address'}
                    </p>
                    <p className="text-xs sm:text-sm font-extrabold text-slate-800 break-all">
                      {SUPPORT_EMAIL}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('email', SUPPORT_EMAIL)}
                    aria-label={language === 'hi' ? 'ईमेल कॉपी करें' : 'Copy email address'}
                    className="min-w-[44px] min-h-[44px] px-3 rounded-xl neu-btn text-xs font-bold text-emerald-800 flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedField === 'email' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>{language === 'hi' ? 'कॉपी किया' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>{language === 'hi' ? 'कॉपी' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Direct Call, WhatsApp, and Email Actions */}
              <div className="space-y-2.5">
                <a
                  href={`tel:${SUPPORT_TEL}`}
                  className="min-h-[48px] w-full rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/20 transition"
                >
                  <Phone className="w-4 h-4" />
                  <span>
                    {language === 'hi'
                      ? `${SUPPORT_NAME_HI} को कॉल करें`
                      : `Call ${SUPPORT_NAME}`}
                  </span>
                </a>

                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[48px] rounded-2xl bg-green-600 hover:bg-green-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={mailtoHref}
                    className="min-h-[48px] rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition"
                  >
                    <Mail className="w-4 h-4" />
                    <span>{language === 'hi' ? 'ईमेल भेजें' : 'Email'}</span>
                  </a>
                </div>
              </div>

              {/* Optional Name, Mobile & Message Pre-fill Fields */}
              <div className="neu-card-sm rounded-2xl p-3.5 space-y-3">
                <p className="text-xs font-extrabold text-slate-700">
                  {language === 'hi'
                    ? 'वैकल्पिक: WhatsApp या ईमेल के लिए अपना संदेश लिखें'
                    : 'Optional: Add your details for WhatsApp or Email'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="support-sender-name"
                      className="block text-[11px] font-bold text-slate-600 mb-1"
                    >
                      {language === 'hi' ? 'आपका नाम' : 'Your Name'}
                    </label>
                    <input
                      id="support-sender-name"
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder={language === 'hi' ? 'पूरा नाम' : 'Full name'}
                      className="w-full rounded-xl neu-inset px-3 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="support-sender-mobile"
                      className="block text-[11px] font-bold text-slate-600 mb-1"
                    >
                      {language === 'hi' ? 'मोबाइल नंबर' : 'Mobile Number'}
                    </label>
                    <input
                      id="support-sender-mobile"
                      type="tel"
                      inputMode="numeric"
                      value={senderMobile}
                      onChange={(e) => setSenderMobile(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full rounded-xl neu-inset px-3 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="support-message"
                    className="block text-[11px] font-bold text-slate-600 mb-1"
                  >
                    {language === 'hi' ? 'संदेश' : 'Message'}
                  </label>
                  <textarea
                    id="support-message"
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      language === 'hi'
                        ? 'अपना प्रश्न या समस्या यहाँ लिखें...'
                        : 'Write your question or request...'
                    }
                    className="w-full rounded-xl neu-inset px-3 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
