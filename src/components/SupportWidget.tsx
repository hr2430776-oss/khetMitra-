import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { SupportContact } from '../types.ts';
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

const DEFAULT_SUPPORT_CONTACT: SupportContact = {
  name: 'Harshraj',
  nameHindi: 'हर्षराज',
  mobile: '9321886560',
  whatsappNumber: '919321886560',
  email: 'hr2430776@gmail.com',
};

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
  const [contact, setContact] = useState<SupportContact>(DEFAULT_SUPPORT_CONTACT);

  const loadSupportContact = useCallback(async () => {
    try {
      const res = await fetch('/api/support-contact');
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && data.supportContact) {
        setContact(data.supportContact);
      }
    } catch {
      // Keep default fallback when offline
    }
  }, []);

  useEffect(() => {
    loadSupportContact();
    const handleUpdated = (event: Event) => {
      const custom = event as CustomEvent<SupportContact>;
      if (custom.detail) {
        setContact(custom.detail);
      } else {
        loadSupportContact();
      }
    };
    window.addEventListener('krishnova-support-contact-updated', handleUpdated);
    return () => window.removeEventListener('krishnova-support-contact-updated', handleUpdated);
  }, [loadSupportContact]);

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

  const telHref = contact.mobile.length === 10 ? `+91${contact.mobile}` : `+${contact.mobile}`;
  const formattedMobile =
    contact.mobile.length === 10 ? `+91 ${contact.mobile}` : `+${contact.mobile}`;

  const { whatsappHref, mailtoHref } = useMemo(() => {
    const cleanName = prefillName.trim();
    const cleanMobile = prefillMobile.trim();
    const contactName = language === 'hi' ? contact.nameHindi || contact.name : contact.name;

    const greeting =
      language === 'hi' ? `नमस्ते ${contactName} जी,` : `Hello ${contactName},`;
    const lines = [
      greeting,
      cleanName
        ? `${language === 'hi' ? 'नाम' : 'Name'}: ${cleanName}`
        : '',
      cleanMobile
        ? `${language === 'hi' ? 'मोबाइल' : 'Mobile'}: ${cleanMobile}`
        : '',
      language === 'hi'
        ? 'मुझे KrishNova से जुड़ी सहायता चाहिए।'
        : 'I need support with KrishNova.',
    ].filter(Boolean);

    const composedBody = lines.join('\n');
    const subjectBase =
      language === 'hi' ? 'KrishNova सहायता अनुरोध' : 'KrishNova Support Request';
    const emailSubject = cleanName ? `${subjectBase} - ${cleanName}` : subjectBase;

    return {
      whatsappHref: `https://wa.me/${contact.whatsappNumber}?text=${encodeURIComponent(
        composedBody
      )}`,
      mailtoHref: `mailto:${contact.email}?subject=${encodeURIComponent(
        emailSubject
      )}&body=${encodeURIComponent(composedBody)}`,
    };
  }, [prefillName, prefillMobile, language, contact]);

  return (
    <>
      {/* Global Floating Support Trigger Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setCopiedField(null);
            loadSupportContact();
            setIsOpen(true);
          }}
          aria-label={language === 'hi' ? 'सहायता खोलें' : 'Open Support'}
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
                    {language === 'hi' ? 'KrishNova सहायता केंद्र' : 'KrishNova Support'}
                  </h2>
                  <p className="text-xs text-emerald-100/90 mt-0.5 truncate">
                    {language === 'hi'
                      ? `${contact.nameHindi || contact.name} से सीधा संपर्क`
                      : `Direct help from ${contact.name}`}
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
                      {language === 'hi'
                        ? contact.nameHindi && contact.nameHindi !== contact.name
                          ? `${contact.name} (${contact.nameHindi})`
                          : contact.name
                        : contact.name}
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
                      {formattedMobile}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('phone', contact.mobile)}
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
                      {contact.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('email', contact.email)}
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
                  href={`tel:${telHref}`}
                  className="min-h-[48px] w-full rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/20 transition"
                >
                  <Phone className="w-4 h-4" />
                  <span>
                    {language === 'hi'
                      ? `${contact.nameHindi || contact.name} को कॉल करें`
                      : `Call ${contact.name}`}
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
            </div>
          </div>
        </div>
      )}
    </>
  );
};
