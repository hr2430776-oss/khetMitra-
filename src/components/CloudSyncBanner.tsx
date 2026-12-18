import React, { useState } from 'react';
import { Cloud, CloudOff, RefreshCw, DownloadCloud, CheckCircle2, AlertCircle } from 'lucide-react';
import { useFirebaseSync } from '../context/FirebaseContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';

interface CloudSyncBannerProps {
  onRestored?: () => void | Promise<void>;
  compact?: boolean;
}

export const CloudSyncBanner: React.FC<CloudSyncBannerProps> = ({ onRestored, compact = false }) => {
  const { language } = useLanguage();
  const {
    user,
    syncing,
    lastSyncedAt,
    syncError,
    connectGoogleSync,
    disconnectGoogleSync,
    syncFleetToCloud,
    restoreFleetFromCloud,
  } = useFirebaseSync();
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleConnect = async () => {
    setFeedback(null);
    const ok = await connectGoogleSync();
    if (ok) {
      if (onRestored) await onRestored();
      setFeedback(
        language === 'hi'
          ? 'Google क्लाउड सिंक चालू है — सभी पार्टनर, ऑपरेटर और मशीनें सुरक्षित हैं।'
          : 'Google Cloud Sync connected — Partner logins, Operators & Machines backed up!'
      );
    }
  };

  const handleBackupNow = async () => {
    setFeedback(null);
    const res = await syncFleetToCloud();
    if (res) {
      setFeedback(
        language === 'hi'
          ? `सेव किया गया: ${res.syncedPartners} पार्टनर, ${res.syncedOperators} ऑपरेटर, ${res.syncedMachines} मशीनें।`
          : `Saved to cloud: ${res.syncedPartners} partners, ${res.syncedOperators} operators, ${res.syncedMachines} machines.`
      );
    }
  };

  const handleRestoreNow = async () => {
    setFeedback(null);
    const res = await restoreFleetFromCloud();
    if (res) {
      if (onRestored) await onRestored();
      setFeedback(
        language === 'hi'
          ? `बहाल किया गया: ${res.restoredPartners} पार्टनर, ${res.restoredOperators} ऑपरेटर, ${res.restoredMachines} मशीनें।`
          : `Restored from cloud: ${res.restoredPartners} partners, ${res.restoredOperators} operators, ${res.restoredMachines} machines.`
      );
    }
  };

  return (
    <div
      className={`neu-dark rounded-2xl border ${
        user ? 'border-emerald-500/35' : 'border-amber-500/35'
      } ${compact ? 'p-3.5' : 'p-4'} space-y-2.5`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              user ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {user ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-white">
                {language === 'hi'
                  ? 'क्लाउड डेटाबेस सिंक (Firebase Firestore)'
                  : 'Cloud Database Persistence (Firebase Firestore)'}
              </span>
              {user && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  {user.email}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
              {user
                ? language === 'hi'
                  ? 'पार्टनर लॉगिन, ऑपरेटर खाते और मशीन विवरण स्वतः क्लाउड में सुरक्षित रहते हैं।'
                  : 'Partner accounts, operator credentials, and machine details stay permanently saved across reloads and restarts.'
                : language === 'hi'
                ? 'रीस्टार्ट के बाद भी अपने पार्टनर, ऑपरेटर और मशीन डेटा को सुरक्षित रखने के लिए Google सिंक जोड़ें।'
                : 'Connect Google Cloud Sync to permanently save & restore partner logins, operator accounts, and machines across restarts.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!user ? (
            <button
              type="button"
              disabled={syncing}
              onClick={handleConnect}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {syncing
                  ? language === 'hi'
                    ? 'कनेक्ट हो रहा...'
                    : 'Connecting...'
                  : language === 'hi'
                  ? 'Google क्लाउड सिंक चालू करें'
                  : 'Connect Cloud Sync'}
              </span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={syncing}
                onClick={handleBackupNow}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{language === 'hi' ? 'सेव / सिंक करें' : 'Save to Cloud'}</span>
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={handleRestoreNow}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
              >
                <DownloadCloud className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'डेटा बहाल करें' : 'Restore'}</span>
              </button>
              <button
                type="button"
                onClick={disconnectGoogleSync}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer transition"
              >
                {language === 'hi' ? 'डिस्कनेक्ट' : 'Disconnect'}
              </button>
            </>
          )}
        </div>
      </div>

      {(feedback || syncError || lastSyncedAt) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-800/80">
          <div className="min-w-0">
            {syncError ? (
              <span className="text-rose-300 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{syncError}</span>
              </span>
            ) : feedback ? (
              <span className="text-emerald-300 font-semibold">{feedback}</span>
            ) : null}
          </div>
          {lastSyncedAt && (
            <span className="text-slate-500 font-mono">
              Synced: {new Date(lastSyncedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
