import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  Smartphone,
  Tractor,
  MapPin,
  ShieldCheck,
  Award,
  ArrowRight,
  ArrowDown,
  BookOpen,
  User,
  CheckCircle2,
  X,
  TrendingUp,
  SlidersHorizontal,
  QrCode,
} from 'lucide-react';
import { TierConfig } from '../types.ts';

interface HowToOperateChartProps {
  tiers?: TierConfig[];
  theme?: 'light' | 'dark';
  onStartAction?: () => void;
  actionLabel?: string;
}

interface FlowStep {
  step: number;
  titleEn: string;
  titleHi: string;
  shortEn: string;
  shortHi: string;
  detailEn: string;
  detailHi: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}

const FARMER_FLOW: FlowStep[] = [
  {
    step: 1,
    titleEn: 'OTP First, Then Register',
    titleHi: 'पहले OTP, फिर पंजीकरण',
    shortEn: 'Paste OTP to unlock card',
    shortHi: 'OTP पेस्ट कर आगे बढ़ें',
    detailEn: 'First verify your 10-digit mobile number by pasting the 6-digit OTP. Existing farmers sign in directly; new farmers unlock the registration screen immediately after OTP verification.',
    detailHi: 'पहले अपना 10 अंकों का मोबाइल नंबर डालकर 6 अंकों का OTP पेस्ट करें। नए किसान OTP सत्यापन के बाद ही पंजीकरण फॉर्म भरकर अपना डिजिटल QR कार्ड बनाते हैं।',
    icon: Smartphone,
    accent: 'from-emerald-600 to-teal-600',
  },
  {
    step: 2,
    titleEn: 'Book Multiple Equipment',
    titleHi: 'एक साथ कई यंत्र चुनें',
    shortEn: 'Multi-select & custom rates',
    shortHi: 'मल्टी-मशीन व कस्टम दर',
    detailEn: 'Select one or multiple machines (Tractor, Rotavator, Harvester, Trolley) in a single booking, adjust acres/hours per machine, and apply member tier discounts automatically.',
    detailHi: 'एक ही बुकिंग में ट्रैक्टर, रोटावेटर, हार्वेस्टर या ट्रॉली जैसी कई मशीनें एक साथ चुनें, प्रत्येक के लिए रकबा/घंटे तय करें और स्वचालित छूट पाएं।',
    icon: SlidersHorizontal,
    accent: 'from-teal-600 to-cyan-600',
  },
  {
    step: 3,
    titleEn: 'Schedule & Track Fleet',
    titleHi: 'तारीख और ट्रैक्टर ट्रैक करें',
    shortEn: 'Calendar & Live Map',
    shortHi: 'कैलेंडर व लाइव मैप देखें',
    detailEn: 'Choose your preferred morning/day/afternoon slot. Track the assigned tractor and driver on the Live Map before they arrive at your farm.',
    detailHi: 'सुबह, दोपहर या शाम का समय चुनें। मशीन आने पर लाइव मैप पर ट्रैक्टर और ड्राइवर की लोकेशन आसानी से देखें।',
    icon: MapPin,
    accent: 'from-amber-500 to-orange-500',
  },
  {
    step: 4,
    titleEn: 'Work Verification',
    titleHi: 'खेत कार्य सत्यापन',
    shortEn: 'QR Scan & Digital Bill',
    shortHi: 'QR स्कैन व डिजिटल रसीद',
    detailEn: 'Show your digital pass QR code to the field operator. Once work completes, the officer verifies acres/hours and issues your printable receipt.',
    detailHi: 'खेत पर ऑपरेटर को अपना QR कार्ड दिखाएं। काम पूरा होने के बाद एडमिन रसीद सत्यापित करते हैं जिसे आप डाउनलोड कर सकते हैं।',
    icon: QrCode,
    accent: 'from-indigo-500 to-blue-600',
  },
  {
    step: 5,
    titleEn: 'Auto Tier Discounts',
    titleHi: 'स्वचालित छूट अपग्रेड',
    shortEn: 'Save up to 20% automatically',
    shortHi: '20% तक सीधी बचत पाएं',
    detailEn: 'Verified bookings automatically upgrade your tier from Bronze (5% off) to Silver (10%), Gold (15%), and Platinum (20%) with zero coupon codes needed.',
    detailHi: 'हर सत्यापित काम के बाद आपका कार्ड अपने आप Bronze (5%) से Silver (10%), Gold (15%) और Platinum (20%) में अपग्रेड होता है।',
    icon: Award,
    accent: 'from-emerald-600 to-amber-500',
  },
];

const ADMIN_FLOW: FlowStep[] = [
  {
    step: 1,
    titleEn: 'Sign In Securely',
    titleHi: 'सुरक्षित एडमिन लॉगिन',
    shortEn: 'Admin Console Access',
    shortHi: 'एडमिन पैनल खोलें',
    detailEn: 'Sign in from Gmail Login inside the login modal (or Partner/Operator sign-in) using your admin Gmail ID and password to automatically open the Admin Console.',
    detailHi: 'लॉगिन स्क्रीन में Gmail लॉगिन (या पार्टनर/ऑपरेटर लॉगिन) में अपने एडमिन Gmail व पासवर्ड से लॉगिन करें—आप स्वतः एडमिन पैनल डैशबोर्ड में प्रवेश कर जाएंगे।',
    icon: ShieldCheck,
    accent: 'from-amber-500 to-yellow-500',
  },
  {
    step: 2,
    titleEn: 'Owner Catalog & Pricing',
    titleHi: 'केवल मालिक सेवा व दर प्रबंधन',
    shortEn: 'Add & price fleet services',
    shortHi: 'नई सेवा व दर जोड़ें',
    detailEn: 'Only the Owner/Admin can add new agricultural equipment services or update per-acre / per-hour catalog rates for all farmers from the Services tab.',
    detailHi: 'केवल मालिक/एडमिन ही सेवाएं टैब से नई कृषि मशीन सेवाएं जोड़ सकते हैं या सभी किसानों के लिए प्रति एकड़/घंटा दरें अपडेट कर सकते हैं।',
    icon: Tractor,
    accent: 'from-emerald-500 to-teal-500',
  },
  {
    step: 3,
    titleEn: 'Assign Tractor & Driver',
    titleHi: 'ऑपरेटर व ट्रैक्टर भेजें',
    shortEn: 'Dispatch Fleet to Farm',
    shortHi: 'खेत पर मशीनरी आवंटित करें',
    detailEn: 'In Bookings, assign driver name, mobile, tractor model, and registration number. Advance booking status from Pending to Confirmed to In-Progress.',
    detailHi: 'बुकिंग टैब में ड्राइवर का नाम, फोन नंबर और ट्रैक्टर नंबर जोड़कर खेत के लिए रवाना करें।',
    icon: MapPin,
    accent: 'from-blue-500 to-cyan-500',
  },
  {
    step: 4,
    titleEn: 'Verify Field QR & Work',
    titleHi: 'QR जांच व काम सत्यापन',
    shortEn: 'Trigger Auto Upgrade',
    shortHi: 'सत्यापित कर बचत बढ़ाएं',
    detailEn: 'Inspect any farmer card in the QR Scanner tab, or verify actual completed acres and amount on a booking to trigger automatic tier upgrades.',
    detailHi: 'QR स्कैनर से किसान का पास जांचें और काम पूरा होने पर वास्तविक क्षेत्रफल व राशि दर्ज कर सत्यापित करें।',
    icon: CheckCircle2,
    accent: 'from-emerald-500 to-amber-400',
  },
];

export const HowToOperateChart: React.FC<HowToOperateChartProps> = ({
  tiers,
  theme = 'light',
  onStartAction,
  actionLabel,
}) => {
  const { language } = useLanguage();
  const [roleView, setRoleView] = useState<'farmer' | 'admin'>('farmer');
  const [selectedStep, setSelectedStep] = useState<number>(1);

  const steps = roleView === 'farmer' ? FARMER_FLOW : ADMIN_FLOW;
  const activeStepObj = steps.find((s) => s.step === selectedStep) || steps[0];
  const isDark = theme === 'dark';

  const tierLevels = tiers && tiers.length > 0
    ? tiers
    : [
        { id: 'Bronze', name: 'Bronze Mitra', nameHindi: 'कांस्य मित्र', discountPercent: 5, minBookings: 0, minSpend: 0 },
        { id: 'Silver', name: 'Silver Mitra', nameHindi: 'रजत मित्र', discountPercent: 10, minBookings: 3, minSpend: 10000 },
        { id: 'Gold', name: 'Gold Mitra', nameHindi: 'स्वर्ण मित्र', discountPercent: 15, minBookings: 8, minSpend: 25000 },
        { id: 'Platinum', name: 'Platinum VIP', nameHindi: 'प्लैटिनम वीआईपी', discountPercent: 20, minBookings: 15, minSpend: 50000 },
      ];

  return (
    <section
      aria-label={language === 'hi' ? 'ऐप चलाने का चार्ट' : 'How to Operate Chart'}
      className={`rounded-3xl p-5 sm:p-6 transition-all ${
        isDark ? 'neu-dark text-white' : 'neu-card text-slate-900'
      }`}
    >
      {/* Chart Header + Role Switcher */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b ${isDark ? 'border-slate-700/60' : 'border-slate-300/50'}`}>
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
            }`}
          >
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h3 className={`text-base sm:text-lg font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {language === 'hi'
                ? 'खेतमित्र कैसे चलाएं — सरल चरण चार्ट'
                : 'How to Operate KhetMitra — Visual Guide Chart'}
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {language === 'hi'
                ? 'किसी भी चरण पर टैप करें और विस्तार से समझें'
                : 'Tap any step node in the flowchart below to inspect how each operation works'}
            </p>
          </div>
        </div>

        {/* Neumorphic Role Switcher */}
        <div
          className={`inline-flex p-1 rounded-2xl self-start sm:self-auto ${
            isDark ? 'neu-dark-inset' : 'neu-inset'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setRoleView('farmer');
              setSelectedStep(1);
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              roleView === 'farmer'
                ? 'bg-emerald-600 text-white shadow-sm'
                : isDark
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>{language === 'hi' ? 'किसान गाइड' : 'Farmer Flow'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRoleView('admin');
              setSelectedStep(1);
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              roleView === 'admin'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : isDark
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{language === 'hi' ? 'एडमिन व ऑपरेटर' : 'Admin & Operator'}</span>
          </button>
        </div>
      </div>

      {/* INTERACTIVE FLOWCHART DIAGRAM */}
      <div className="py-5">
        <div
          className={`grid grid-cols-1 gap-3 ${
            steps.length === 5 ? 'md:grid-cols-5' : 'md:grid-cols-4'
          }`}
        >
          {steps.map((item, idx) => {
            const StepIcon = item.icon;
            const isActive = selectedStep === item.step;
            const isLast = idx === steps.length - 1;

            return (
              <div key={item.step} className="relative flex flex-col md:flex-row items-stretch">
                <button
                  type="button"
                  onClick={() => setSelectedStep(item.step)}
                  className={`flex-1 text-left p-3.5 rounded-2xl transition-all cursor-pointer flex md:flex-col items-center md:items-start gap-3 md:gap-2.5 min-h-[64px] ${
                    isActive
                      ? isDark
                        ? 'bg-slate-800/90 ring-2 ring-emerald-400 shadow-lg'
                        : 'bg-white/95 ring-2 ring-emerald-600 shadow-lg'
                      : isDark
                      ? 'glass-dark hover:bg-slate-800/70 opacity-85 hover:opacity-100'
                      : 'neu-card-sm hover:bg-white/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 w-full md:justify-between shrink-0 md:shrink">
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.accent} text-white flex items-center justify-center shadow-sm shrink-0`}
                    >
                      <StepIcon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 md:hidden">
                      <p className={`text-xs font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {item.step}. {language === 'hi' ? item.titleHi : item.titleEn}
                      </p>
                      <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        {language === 'hi' ? item.shortHi : item.shortEn}
                      </p>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 tabular-nums ${
                        isActive
                          ? 'bg-emerald-600 text-white'
                          : isDark
                          ? 'bg-slate-700 text-slate-300'
                          : 'bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {item.step}
                    </span>
                  </div>

                  <div className="hidden md:block">
                    <h4 className={`text-xs font-extrabold leading-snug ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {language === 'hi' ? item.titleHi : item.titleEn}
                    </h4>
                    <p className={`text-[11px] mt-1 leading-tight ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {language === 'hi' ? item.shortHi : item.shortEn}
                    </p>
                  </div>
                </button>

                {/* Directional Flow Connector Arrow */}
                {!isLast && (
                  <>
                    <div className="hidden md:flex items-center justify-center px-1 text-emerald-500 shrink-0">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                    <div className="flex md:hidden items-center justify-center py-0.5 text-emerald-500">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Step Detail Callout */}
        <div
          className={`mt-4 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in ${
            isDark ? 'neu-dark-inset' : 'neu-inset'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold tabular-nums">
                {language === 'hi' ? `चरण ${activeStepObj.step}` : `Step ${activeStepObj.step}`}
              </span>
              <h4 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {language === 'hi' ? activeStepObj.titleHi : activeStepObj.titleEn}
              </h4>
            </div>
            <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {language === 'hi' ? activeStepObj.detailHi : activeStepObj.detailEn}
            </p>
          </div>

          {onStartAction && (
            <button
              type="button"
              onClick={onStartAction}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0 flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition"
            >
              <span>{actionLabel || (language === 'hi' ? 'अभी शुरू करें' : 'Start Now')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* MEMBERSHIP TIER SAVINGS & PROGRESSION VISUAL CHART */}
      <div
        className={`mt-2 pt-4 border-t ${
          isDark ? 'border-slate-700/70' : 'border-slate-300/50'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <h4 className={`text-xs sm:text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {language === 'hi'
                ? 'सदस्यता श्रेणी और बचत वृद्धि चार्ट'
                : 'Membership Tier Progression & Discount Chart'}
            </h4>
          </div>
          <span className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {language === 'hi' ? 'बिना कूपन सीधी छूट' : 'Auto-applied savings'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {tierLevels.map((tier, index) => {
            const barHeightPercent = 30 + index * 22;
            const barColors = [
              'from-amber-700 to-orange-600',
              'from-slate-500 to-slate-400',
              'from-amber-500 to-yellow-400',
              'from-emerald-500 to-cyan-400',
            ];

            return (
              <div
                key={tier.id}
                className={`rounded-2xl p-3 flex flex-col justify-between gap-2 ${
                  isDark ? 'glass-dark' : 'glass-card'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {language === 'hi' ? tier.nameHindi : tier.id}
                  </span>
                  <span className={`text-xs font-black tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    {tier.discountPercent}% OFF
                  </span>
                </div>

                {/* Visual Growth Bar */}
                <div
                  className={`h-14 rounded-xl p-1.5 flex items-end ${
                    isDark ? 'bg-slate-900/80' : 'bg-slate-200/70'
                  }`}
                >
                  <div
                    className={`w-full rounded-lg bg-gradient-to-t ${barColors[index] || barColors[0]} transition-all duration-500`}
                    style={{ height: `${barHeightPercent}%` }}
                  />
                </div>

                <div className={`text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {tier.minBookings === 0
                    ? language === 'hi'
                      ? 'पंजीकरण पर तुरंत'
                      : 'Instant on signup'
                    : language === 'hi'
                    ? `${tier.minBookings}+ काम या ₹${tier.minSpend.toLocaleString('en-IN')}`
                    : `${tier.minBookings}+ jobs or ₹${tier.minSpend.toLocaleString('en-IN')}`}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

interface HowToOperateModalProps {
  isOpen: boolean;
  onClose: () => void;
  tiers?: TierConfig[];
}

export const HowToOperateModal: React.FC<HowToOperateModalProps> = ({
  isOpen,
  onClose,
  tiers,
}) => {
  const { language } = useLanguage();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl neu-surface p-4 sm:p-6 shadow-2xl border border-white/70 animate-slide-up-sheet pb-safe">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            {language === 'hi' ? 'संचालन चार्ट' : 'Operations Chart'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full neu-btn flex items-center justify-center text-slate-700 cursor-pointer"
            aria-label="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <HowToOperateChart tiers={tiers} theme="light" onStartAction={onClose} actionLabel={language === 'hi' ? 'समझ गया, आगे बढ़ें' : 'Got It, Continue'} />
      </div>
    </div>
  );
};
