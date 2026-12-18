import React, { useEffect, useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { WifiOff, CheckCircle2 } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { language } = useLanguage();
  const [showReconnected, setShowReconnected] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setWasOffline(true);
      setShowReconnected(false);
    } else if (wasOffline) {
      setShowReconnected(true);
      const timer = setTimeout(() => {
        setShowReconnected(false);
        setWasOffline(false);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [isOnline, wasOffline]);

  if (showReconnected) {
    return (
      <aside
        role="status"
        aria-live="polite"
        className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:left-auto sm:right-6 z-40 flex items-center gap-2.5 rounded-2xl bg-emerald-700/95 backdrop-blur-md px-4 py-2.5 text-xs font-bold text-white shadow-xl border border-emerald-400/40 animate-fade-in-up"
      >
        <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
        <span>
          {language === 'hi'
            ? 'इंटरनेट वापस जुड़ गया है'
            : 'Back online! Connection restored'}
        </span>
      </aside>
    );
  }

  if (isOnline) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:left-auto sm:right-6 z-40 flex items-center gap-3 rounded-2xl glass-dark px-4 py-3 text-xs font-medium text-white shadow-2xl border border-amber-500/40 max-w-md animate-fade-in-up"
    >
      <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
        <WifiOff className="w-4 h-4" />
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-amber-300">
            {language === 'hi' ? 'ऑफ़लाइन मोड सक्रिय' : 'Offline Mode Active'}
          </span>
        </div>
        <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
          {language === 'hi'
            ? 'बिना इंटरनेट के भी आपकी सेवाएं, डिजिटल कार्ड व बुकिंग सुरक्षित उपलब्ध हैं।'
            : 'Saved services, digital membership pass and booking history work offline.'}
        </p>
      </div>
    </aside>
  );
};
