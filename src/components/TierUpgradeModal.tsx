import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { MembershipTier } from '../types.ts';
import { DigitalMembershipCard } from './DigitalMembershipCard.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { Award, Sparkles, Check, ArrowRight, Gift, X } from 'lucide-react';

interface TierUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  oldTier?: MembershipTier;
  newTier: MembershipTier;
  customerName: string;
  membershipId: string;
  village: string;
  district: string;
  rewardUnlocked?: string;
  totalVerifiedJobs: number;
}

export const TierUpgradeModal: React.FC<TierUpgradeModalProps> = ({
  isOpen,
  onClose,
  oldTier = 'Bronze',
  newTier,
  customerName,
  membershipId,
  village,
  district,
  rewardUnlocked,
  totalVerifiedJobs,
}) => {
  const { language } = useLanguage();

  useEffect(() => {
    if (isOpen) {
      const count = 160;
      const defaults = { origin: { y: 0.7 } };
      const fire = (particleRatio: number, opts: confetti.Options) => {
        confetti({
          ...defaults,
          ...opts,
          particleCount: Math.floor(count * particleRatio),
        });
      };

      fire(0.25, { spread: 26, startVelocity: 55 });
      fire(0.2, { spread: 60 });
      fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-lg glass-dark border border-amber-400/40 rounded-t-3xl sm:rounded-3xl p-5 sm:p-8 text-white shadow-2xl overflow-hidden max-h-[92dvh] overflow-y-auto animate-slide-up-sheet pb-safe">
        <div className="absolute -top-24 -left-24 w-60 h-60 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-60 h-60 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-amber-950 shadow-lg shadow-amber-500/30 mb-2">
            <Award className="w-8 h-8" />
          </div>
          <div className="flex items-center justify-center gap-2 text-amber-400 font-bold uppercase tracking-wider text-xs">
            <Sparkles className="w-4 h-4" />
            <span>{language === 'hi' ? 'स्वचालित श्रेणी अपग्रेड' : 'Loyalty Promotion'}</span>
            <Sparkles className="w-4 h-4" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {language === 'hi' ? 'बधाई हो!' : 'Congratulations!'}
          </h2>
          <p className="text-slate-300 text-sm max-w-sm mx-auto">
            {language === 'hi'
              ? 'आपकी सत्यापित सेवाओं के आधार पर आपकी खेतमित्र सदस्यता उन्नत हो गई है।'
              : 'Your KhetMitra membership has been automatically upgraded.'}
          </p>

          <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white/10 border border-white/15 text-sm font-semibold">
            <span className="text-slate-400">{oldTier}</span>
            <ArrowRight className="w-4 h-4 text-amber-400" />
            <span className="text-amber-300 font-bold uppercase">{newTier} MITRA</span>
          </div>
        </div>

        <div className="my-5">
          <DigitalMembershipCard
            customerName={customerName}
            membershipId={membershipId}
            tier={newTier}
            village={village}
            district={district}
            totalVerifiedJobs={totalVerifiedJobs}
            interactive={false}
          />
        </div>

        {rewardUnlocked && (
          <div className="bg-gradient-to-r from-amber-500/15 via-emerald-500/15 to-transparent border border-amber-400/30 rounded-2xl p-4 mb-5 flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-amber-300 font-bold">
                {language === 'hi' ? 'नया लाभ अनलॉक' : 'Unlocked Benefit'}
              </p>
              <h4 className="text-sm font-bold text-white mt-0.5">{rewardUnlocked}</h4>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer flex items-center justify-center gap-2"
        >
          <Check className="w-5 h-5" />
          <span>{language === 'hi' ? 'डैशबोर्ड पर जारी रखें' : 'Continue to Dashboard'}</span>
        </button>
      </div>
    </div>
  );
};
