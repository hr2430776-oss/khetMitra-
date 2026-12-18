import React, { useState } from 'react';
import { MembershipTier } from '../types.ts';
import { QRCodeSVG } from './QRCode.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  Tractor,
  ShieldCheck,
  RotateCw,
  QrCode,
  CheckCircle2,
  Share2,
  ShieldOff,
  Lock,
} from 'lucide-react';

interface DigitalMembershipCardProps {
  customerName: string;
  membershipId: string;
  tier: MembershipTier;
  village: string;
  district: string;
  validSince?: string;
  totalVerifiedJobs?: number;
  profilePhotoDataUrl?: string;
  onShowQrModal?: () => void;
  interactive?: boolean;
  revoked?: boolean;
  revokedReason?: string;
}

export const DigitalMembershipCard: React.FC<DigitalMembershipCardProps> = ({
  customerName,
  membershipId,
  tier,
  village,
  district,
  validSince = '2026',
  totalVerifiedJobs = 0,
  profilePhotoDataUrl,
  onShowQrModal,
  interactive = true,
  revoked = false,
  revokedReason,
}) => {
  const { language } = useLanguage();
  const [isFlipped, setIsFlipped] = useState(false);
  const [copied, setCopied] = useState(false);

  const getTierTheme = () => {
    switch (tier) {
      case 'Bronze':
        return {
          cardBg: 'bg-gradient-to-br from-[#542911] via-[#8c461e] to-[#451f0b]',
          border: 'border-[#b56e43]/60',
          badgeBg: 'bg-[#944c20]/90 text-[#ffd9c0] border border-[#d68554]',
          foilGleam: 'bg-gradient-to-r from-transparent via-[#e69865]/20 to-transparent',
          chipColor: 'from-[#b06a3e] to-[#6e3717]',
          qrBg: '#ffffff',
          qrFg: '#542911',
          shadow: 'shadow-[0_18px_40px_rgba(100,45,15,0.42)]',
          labelHindi: 'कांस्य सदस्यता',
          tag: 'BRONZE MITRA',
          perkSummaryHi: '5% बचत • मानक प्राथमिकता',
          perkSummaryEn: '5% Savings • Standard Dispatch',
        };
      case 'Silver':
        return {
          cardBg: 'bg-gradient-to-br from-[#1e293b] via-[#475569] to-[#0f172a]',
          border: 'border-[#cbd5e1]/60',
          badgeBg: 'bg-[#64748b]/90 text-white border border-[#94a3b8]',
          foilGleam: 'bg-gradient-to-r from-transparent via-[#f8fafc]/30 to-transparent',
          chipColor: 'from-[#cbd5e1] to-[#64748b]',
          qrBg: '#ffffff',
          qrFg: '#1e293b',
          shadow: 'shadow-[0_18px_40px_rgba(71,85,105,0.42)]',
          labelHindi: 'रजत सदस्यता',
          tag: 'SILVER MITRA',
          perkSummaryHi: '10% बचत • 4 घंटे में आवंटन',
          perkSummaryEn: '10% Savings • 4h Priority Dispatch',
        };
      case 'Gold':
        return {
          cardBg: 'bg-gradient-to-br from-[#78350f] via-[#b45309] to-[#451a03]',
          border: 'border-[#fcd34d]/70',
          badgeBg: 'bg-[#d97706]/95 text-amber-950 font-bold border border-[#fde68a]',
          foilGleam: 'bg-gradient-to-r from-transparent via-[#fef08a]/30 to-transparent',
          chipColor: 'from-[#fcd34d] to-[#b45309]',
          qrBg: '#ffffff',
          qrFg: '#78350f',
          shadow: 'shadow-[0_20px_45px_rgba(217,119,6,0.4)]',
          labelHindi: 'स्वर्ण सदस्यता',
          tag: 'GOLD MITRA',
          perkSummaryHi: '15% बचत • हार्वेस्टर गारंटी',
          perkSummaryEn: '15% Savings • Harvester Priority',
        };
      case 'Platinum':
      default:
        return {
          cardBg: 'bg-gradient-to-br from-[#090d16] via-[#1e293b] to-[#000000]',
          border: 'border-[#94a3b8]/70 ring-1 ring-cyan-400/30',
          badgeBg:
            'bg-gradient-to-r from-slate-200 via-white to-slate-300 text-slate-950 font-extrabold border border-white',
          foilGleam: 'bg-gradient-to-r from-transparent via-cyan-300/25 to-transparent',
          chipColor: 'from-slate-300 to-slate-700',
          qrBg: '#ffffff',
          qrFg: '#090d16',
          shadow: 'shadow-[0_22px_50px_rgba(15,23,42,0.6)]',
          labelHindi: 'प्लैटिनम सदस्यता',
          tag: 'PLATINUM VIP',
          perkSummaryHi: '20% अधिकतम बचत • शून्य प्रतीक्षा',
          perkSummaryEn: '20% Max Savings • Zero Wait',
        };
    }
  };

  const theme = getTierTheme();

  const handleCopyId = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(membershipId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator.share) {
      navigator
        .share({
          title: `KhetMitra ${tier} Digital Card`,
          text: `Farmer: ${customerName} | Membership ID: ${membershipId} (${tier} Mitra)`,
          url: window.location.href,
        })
        .catch(() => {});
    } else {
      handleCopyId(e);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto select-none perspective-1000">
      {/* 3D GPU Flip Container */}
      <div
        className={`relative w-full aspect-[1.586/1] rounded-3xl transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] transform-style-3d ${
          revoked ? 'cursor-not-allowed' : 'cursor-pointer'
        } ${theme.shadow} ${isFlipped && !revoked ? 'rotate-y-180' : ''}`}
        onClick={() => interactive && !revoked && setIsFlipped(!isFlipped)}
      >
        {/* FRONT OF CARD */}
        <div
          className={`absolute inset-0 w-full h-full rounded-3xl p-4 sm:p-6 flex flex-col justify-between overflow-hidden border ${
            revoked
              ? 'border-rose-500/70 bg-gradient-to-br from-slate-900 via-slate-800 to-rose-950 saturate-50'
              : `${theme.border} ${theme.cardBg}`
          } backface-hidden text-white`}
        >
          <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px]" />
          {!revoked && (
            <div
              className={`absolute -inset-[100%] ${theme.foilGleam} transform rotate-45 pointer-events-none opacity-40`}
            />
          )}

          {/* Top Row */}
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0">
                <Tractor className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-400" />
              </div>
              <div>
                <span className="font-extrabold text-lg sm:text-xl tracking-tight text-white block leading-none">
                  Khet<span className="text-emerald-400">Mitra</span>
                </span>
                <p className="text-[10px] sm:text-[11px] font-medium text-emerald-300/90 mt-1 leading-none">
                  {revoked
                    ? language === 'hi'
                      ? 'कार्ड एक्सेस निलंबित'
                      : 'Card Access Suspended'
                    : language === 'hi'
                    ? 'आधिकारिक किसान पास'
                    : 'Official Farmer Pass'}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end">
              {revoked ? (
                <span className="px-2.5 py-1 rounded-full text-[10px] sm:text-xs uppercase tracking-wider font-extrabold shadow-md bg-rose-600 text-white border border-rose-300/60 flex items-center gap-1">
                  <ShieldOff className="w-3 h-3" />
                  <span>{language === 'hi' ? 'एक्सेस बंद' : 'REVOKED'}</span>
                </span>
              ) : (
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] sm:text-xs uppercase tracking-wider font-bold shadow-md ${theme.badgeBg}`}
                >
                  {language === 'hi' ? theme.labelHindi : theme.tag}
                </span>
              )}
            </div>
          </div>

          {/* Middle Row: EMV Chip + QR (or Locked Notice if Revoked) */}
          <div className="relative z-10 flex items-center justify-between my-auto py-1 gap-2">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-7 sm:w-11 sm:h-8 rounded-md bg-gradient-to-br ${theme.chipColor} p-1 border border-amber-300/40 shadow-inner flex flex-col justify-between`}
              >
                <div className="w-full h-[1px] bg-amber-200/50" />
                <div className="flex justify-between">
                  <div className="w-2.5 h-2 rounded-sm border border-amber-200/40" />
                  <div className="w-2.5 h-2 rounded-sm border border-amber-200/40" />
                </div>
                <div className="w-full h-[1px] bg-amber-200/50" />
              </div>
              {revoked ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600/30 border border-rose-400/50 text-[10px] text-rose-100 font-bold tracking-wide">
                  <Lock className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span>
                    {language === 'hi'
                      ? 'एडमिन द्वारा कार्ड एक्सेस बंद'
                      : 'CARD ACCESS REMOVED BY ADMIN'}
                  </span>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-1 text-[10px] text-white/75 tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{language === 'hi' ? 'सत्यापित कार्ड' : 'VERIFIED PASS'}</span>
                </div>
              )}
            </div>

            {revoked ? (
              <div className="w-[62px] h-[62px] rounded-xl bg-rose-950/90 border border-rose-400/50 flex flex-col items-center justify-center text-rose-300 shrink-0">
                <Lock className="w-5 h-5" />
                <span className="text-[8px] font-bold uppercase mt-0.5">
                  {language === 'hi' ? 'बंद' : 'Locked'}
                </span>
              </div>
            ) : (
              <div
                className="bg-white p-1 rounded-xl shadow-lg border border-white/50 hover:scale-105 transition-transform"
                onClick={(e) => {
                  if (onShowQrModal) {
                    e.stopPropagation();
                    onShowQrModal();
                  }
                }}
                title={language === 'hi' ? 'बड़ा QR देखें' : 'Expand QR Pass'}
              >
                <QRCodeSVG
                  value={`${typeof window !== 'undefined' ? window.location.origin : ''}/verify/${membershipId}?name=${encodeURIComponent(
                    customerName
                  )}&tier=${tier}`}
                  size={54}
                  fgColor={theme.qrFg}
                  bgColor={theme.qrBg}
                  includeMargin={false}
                />
              </div>
            )}
          </div>

          {/* Bottom Row */}
          <div className="relative z-10 flex items-end justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {profilePhotoDataUrl && (
                <img
                  src={profilePhotoDataUrl}
                  alt={customerName}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-cover border border-white/50 shadow-md shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-[9px] uppercase tracking-wider text-white/70 font-semibold">
                  {language === 'hi' ? 'किसान का नाम' : 'Farmer Name'}
                </p>
                <h3 className="text-sm sm:text-lg font-bold tracking-wide text-white truncate">
                  {customerName}
                </h3>
                <p className="text-[11px] text-white/85 truncate">
                  {village}
                  {district ? ` • ${district}` : ''}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <p className="text-[9px] uppercase tracking-wider text-white/70 font-semibold">
                {language === 'hi' ? 'पास आईडी' : 'Member ID'}
              </p>
              <span className="font-mono font-bold text-xs sm:text-sm tracking-wider text-amber-200 tabular-nums">
                {membershipId}
              </span>
              <div className="text-[10px] text-emerald-300 font-medium tabular-nums">
                {totalVerifiedJobs} {language === 'hi' ? 'सत्यापित कार्य' : 'Verified Jobs'}
              </div>
            </div>
          </div>
        </div>

        {/* BACK OF CARD */}
        <div
          className={`absolute inset-0 w-full h-full rounded-3xl p-4 sm:p-6 flex flex-col justify-between overflow-hidden border ${theme.border} ${theme.cardBg} backface-hidden rotate-y-180 text-white`}
        >
          <div className="-mx-6 -mt-6 h-9 bg-black/80 flex items-center px-6">
            <div className="w-full h-5 bg-gradient-to-r from-neutral-800 via-neutral-700 to-neutral-900 rounded-sm" />
          </div>

          <div className="space-y-2 py-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                {theme.tag}
              </span>
              <span className="text-[11px] text-emerald-300 font-semibold">
                {language === 'hi' ? theme.perkSummaryHi : theme.perkSummaryEn}
              </span>
            </div>

            <div className="bg-black/35 backdrop-blur-md rounded-xl p-2.5 border border-white/15 text-[11px] leading-relaxed text-slate-200">
              {language === 'hi'
                ? 'यह डिजिटल कार्ड खेतमित्र अधिकृत किसान सदस्यता प्रमाणित करता है। हर सत्यापित सेवा पर सीधी छूट व स्वचालित श्रेणी अपग्रेड लागू होते हैं।'
                : 'Authorized KhetMitra digital farmer membership pass. Automatic tier discounts apply directly on verified agricultural services.'}
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <div className="flex items-center gap-1.5 text-amber-200 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {language === 'hi' ? 'सत्यापित डिजिटल पास' : 'Verified Digital Pass'}
                </span>
              </div>
              <span className="text-[10px] text-white/65 tabular-nums">
                {language === 'hi' ? `सदस्य: ${validSince}` : `Since ${validSince}`}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/15">
            <div className="space-y-0.5">
              <div className="flex items-center gap-0.5 h-4">
                {[2, 1, 3, 1, 4, 1, 2, 3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3].map((width, idx) => (
                  <div
                    key={idx}
                    className="bg-white/90 h-full"
                    style={{ width: `${width * 2}px` }}
                  />
                ))}
              </div>
              <p className="font-mono text-[9px] text-white/75 tracking-widest">
                {membershipId}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShare}
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                <Share2 className="w-3 h-3" />
                <span>{language === 'hi' ? 'शेयर' : 'Share'}</span>
              </button>
              {onShowQrModal && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onShowQrModal();
                  }}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold flex items-center gap-1 transition text-white cursor-pointer"
                >
                  <QrCode className="w-3 h-3" />
                  <span>QR</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tactile Neumorphic Action Controls below card */}
      {revoked ? (
        <div className="mt-3 p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
          <ShieldOff className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-extrabold text-rose-700">
              {language === 'hi'
                ? 'डिजिटल कार्ड एक्सेस एडमिन द्वारा बंद किया गया है'
                : 'Digital Card Access Removed by Admin'}
            </p>
            {revokedReason && (
              <p className="text-[11px] text-rose-700/90 mt-0.5">{revokedReason}</p>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3.5 grid grid-cols-3 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setIsFlipped(!isFlipped)}
            className="min-h-[44px] px-2.5 py-2 rounded-2xl neu-btn text-slate-700 hover:text-emerald-800 flex items-center justify-center gap-1.5 font-bold cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5 text-emerald-700" />
            <span>
              {isFlipped
                ? language === 'hi'
                  ? 'सामने देखें'
                  : 'Front'
                : language === 'hi'
                ? 'कार्ड पलटें'
                : 'Flip Card'}
            </span>
          </button>

          {onShowQrModal && (
            <button
              type="button"
              onClick={onShowQrModal}
              className="min-h-[44px] px-2.5 py-2 rounded-2xl neu-btn text-slate-700 hover:text-emerald-800 flex items-center justify-center gap-1.5 font-bold cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-emerald-700" />
              <span>{language === 'hi' ? 'QR पास' : 'QR Pass'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyId}
            className="min-h-[44px] px-2.5 py-2 rounded-2xl neu-btn text-slate-700 hover:text-emerald-800 flex items-center justify-center gap-1.5 font-bold cursor-pointer"
          >
            {copied ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700">
                  {language === 'hi' ? 'कॉपी हुआ' : 'Copied'}
                </span>
              </>
            ) : (
              <span>{language === 'hi' ? 'ID कॉपी' : 'Copy ID'}</span>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
