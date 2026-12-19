import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { Download, Share2, PlusSquare, X, Smartphone, Check } from 'lucide-react';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { language } = useLanguage();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  // If already installed in standalone mode, hide the button
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const success = await install();
      if (success) {
        setJustInstalled(true);
        setTimeout(() => setJustInstalled(false), 5000);
      }
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (justInstalled) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-400/40">
        <Check className="w-3.5 h-3.5" />
        <span>{language === 'hi' ? 'ऐप इंस्टॉल हुआ!' : 'App Installed!'}</span>
      </span>
    );
  }

  // If not installable and not iOS (e.g. desktop non-chromium or already cached), we can still show a gentle "Install / Offline Ready" badge if desired or hide
  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        onClick={handleInstallClick}
        type="button"
        title={language === 'hi' ? 'KrishNova ऐप फ़ोन में इंस्टॉल करें' : 'Install KrishNova app on your device'}
        className={`inline-flex items-center gap-1.5 font-bold transition rounded-xl cursor-pointer shadow-sm ${
          compact
            ? 'px-2.5 py-1 text-[11px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold'
            : 'px-3 py-1.5 text-xs bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-black'
        }`}
      >
        <Download className="w-3.5 h-3.5 stroke-[2.5]" />
        <span>
          {language === 'hi' ? 'ऐप इंस्टॉल करें' : 'Install App'}
        </span>
      </button>

      {/* iOS Safari Installation Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl text-slate-900 border border-slate-200">
            <button
              onClick={() => setShowIOSGuide(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 rounded-full bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto mb-3">
              <Smartphone className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-center text-slate-900">
              {language === 'hi' ? 'iPhone / iPad पर ऐप जोड़ें' : 'Install on iPhone / iPad'}
            </h3>
            <p className="text-xs text-center text-slate-500 font-['Mukta'] mt-1">
              {language === 'hi'
                ? 'बिना इंटरनेट के सीधे होम स्क्रीन से KrishNova चलाएं:'
                : 'Run KrishNova directly from your home screen even offline:'}
            </p>

            <div className="mt-4 space-y-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 font-bold text-[11px]">
                  1
                </div>
                <div className="flex-1">
                  <span>{language === 'hi' ? 'सफारी टूलबार में शेयर बटन दबाएं:' : 'Tap the Safari Share button:'}</span>
                  <div className="inline-flex items-center gap-1 font-semibold text-slate-900 ml-1 bg-white px-2 py-0.5 rounded border border-slate-200">
                    <Share2 className="w-3.5 h-3.5 text-blue-600" /> Share
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 font-bold text-[11px]">
                  2
                </div>
                <div className="flex-1">
                  <span>{language === 'hi' ? 'नीचे स्क्रॉल करें और चुनें:' : 'Scroll down and tap:'}</span>
                  <div className="inline-flex items-center gap-1 font-semibold text-slate-900 ml-1 bg-white px-2 py-0.5 rounded border border-slate-200">
                    <PlusSquare className="w-3.5 h-3.5 text-slate-700" />
                    <span>{language === 'hi' ? 'होम स्क्रीन में जोड़ें' : 'Add to Home Screen'}</span>
                  </div>
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
            >
              {language === 'hi' ? 'समझ गया / Done' : 'Got it / Done'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
