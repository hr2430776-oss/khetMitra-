import React, { useState, useEffect } from 'react';
import { Customer, Booking, TierConfig, ServiceDefinition } from '../types.ts';
import { DigitalMembershipCard } from './DigitalMembershipCard.tsx';
import { BookServiceModal, BookingCartPrefillItem } from './BookServiceModal.tsx';
import { QRCodeSVG } from './QRCode.tsx';
import { BookingsCalendarView } from './BookingsCalendarView.tsx';
import { MachineryLiveTrackingMap } from './MachineryLiveTrackingMap.tsx';
import { ServicesCatalogView } from './ServicesCatalogView.tsx';
import { HowToOperateChart, HowToOperateModal } from './HowToOperateChart.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { LanguageToggle } from './LanguageToggle.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import {
  Tractor,
  Award,
  CheckCircle2,
  IndianRupee,
  Gift,
  Tag,
  MapPin,
  User,
  ArrowUpRight,
  Sparkles,
  ChevronRight,
  Plus,
  RefreshCw,
  LogOut,
  X,
  Phone,
  FileCheck,
  LayoutList,
  CalendarDays,
  Navigation,
  Printer,
  Download,
  ClipboardCheck,
  Truck,
  ShieldCheck,
  Check,
  BookOpen,
  LayoutDashboard,
  Wheat,
  Camera,
  Sprout,
  ShieldOff,
  Lock,
} from 'lucide-react';

async function resizeFarmerPhotoToDataUrl(file: File): Promise<string> {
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

interface CustomerAppProps {
  customer: Customer;
  bookings: Booking[];
  tiers: TierConfig[];
  onRefreshData: () => void;
  onLogout: () => void;
  onOpenAuth: () => void;
  onOpenAdminPortal?: () => void;
  onOpenFairPrice?: (tab?: 'marketplace' | 'sell') => void;
  onOpenAiAssistant?: () => void;
  isAdminLoggedIn?: boolean;
}

export const CustomerApp: React.FC<CustomerAppProps> = ({
  customer,
  bookings,
  tiers,
  onRefreshData,
  onLogout,
  onOpenAdminPortal,
  onOpenFairPrice,
  onOpenAiAssistant,
  isAdminLoggedIn = false,
}) => {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'bookings' | 'services' | 'gifts' | 'profile'
  >('dashboard');
  const [bookingFilter, setBookingFilter] = useState<'all' | 'active' | 'verified'>('all');
  const [bookingViewMode, setBookingViewMode] = useState<'calendar' | 'list' | 'map'>('calendar');
  const [preselectedBookingDate, setPreselectedBookingDate] = useState<string | undefined>(undefined);
  const [bookingPrefillUnits, setBookingPrefillUnits] = useState<number | undefined>(undefined);
  const [bookingPrefillAddress, setBookingPrefillAddress] = useState<string | undefined>(undefined);
  const [bookingPrefillService, setBookingPrefillService] = useState<ServiceDefinition | undefined>(
    undefined
  );
  const [bookingPrefillCustomRate, setBookingPrefillCustomRate] = useState<number | undefined>(
    undefined
  );
  const [bookingPrefillItems, setBookingPrefillItems] = useState<
    BookingCartPrefillItem[] | undefined
  >(undefined);
  const [trackedBooking, setTrackedBooking] = useState<Booking | null>(() => {
    return (
      bookings.find((b) => b.status === 'In-Progress' || b.status === 'Confirmed') ||
      bookings[0] ||
      null
    );
  });

  useEffect(() => {
    if (!trackedBooking && bookings.length > 0) {
      setTrackedBooking(
        bookings.find((b) => b.status === 'In-Progress' || b.status === 'Confirmed') ||
          bookings[0]
      );
      return;
    }
    if (trackedBooking) {
      const updated = bookings.find((b) => b.id === trackedBooking.id);
      if (updated) {
        setTrackedBooking(updated);
      }
    }
  }, [bookings]);
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [redeemingGiftId, setRedeemingGiftId] = useState<string | null>(null);
  const [selectedBookingForReceipt, setSelectedBookingForReceipt] = useState<Booking | null>(null);
  const [editProfileMode, setEditProfileMode] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Profile edit states (auto-synced whenever saved farmer data updates)
  const [fullNameInput, setFullNameInput] = useState(customer.fullName);
  const [village, setVillage] = useState(customer.village);
  const [fullAddress, setFullAddress] = useState(customer.fullAddress);
  const [district, setDistrict] = useState(customer.district);
  const [stateName, setStateName] = useState(customer.state);
  const [profilePhotoInput, setProfilePhotoInput] = useState(customer.profilePhotoDataUrl || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setFullNameInput(customer.fullName);
    setVillage(customer.village);
    setFullAddress(customer.fullAddress);
    setDistrict(customer.district);
    setStateName(customer.state);
    setProfilePhotoInput(customer.profilePhotoDataUrl || '');
  }, [
    customer.id,
    customer.updatedAt,
    customer.fullName,
    customer.village,
    customer.fullAddress,
    customer.district,
    customer.state,
    customer.profilePhotoDataUrl,
  ]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const currentTierConfig = tiers.find((tCfg) => tCfg.id === customer.tier) || tiers[0];

  const tierOrder = ['Bronze', 'Silver', 'Gold', 'Platinum'] as const;
  const currentIdx = tierOrder.indexOf(customer.tier);
  const nextTierName = currentIdx < tierOrder.length - 1 ? tierOrder[currentIdx + 1] : null;
  const nextTierConfig = nextTierName ? tiers.find((tCfg) => tCfg.id === nextTierName) : null;

  let bookingProgressPercent = 100;
  let remainingBookings = 0;
  let remainingSpend = 0;

  if (nextTierConfig) {
    remainingBookings = Math.max(0, nextTierConfig.minBookings - customer.completedServicesCount);
    remainingSpend = Math.max(0, nextTierConfig.minSpend - customer.totalAmountSpent);
    const bookingProgress = Math.min(
      100,
      Math.round((customer.completedServicesCount / nextTierConfig.minBookings) * 100)
    );
    const spendProgress = Math.min(
      100,
      Math.round((customer.totalAmountSpent / nextTierConfig.minSpend) * 100)
    );
    bookingProgressPercent = Math.max(bookingProgress, spendProgress);
  }

  const handleRedeemGift = async (unlockedGiftId: string) => {
    setRedeemingGiftId(unlockedGiftId);
    try {
      const customerToken = localStorage.getItem('krishnova_customer_token') || '';
      const res = await fetch(`/api/customers/${customer.id}/redeem-gift`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}),
        },
        body: JSON.stringify({ giftId: unlockedGiftId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to redeem reward');
      }
      showToast(
        'success',
        language === 'hi' ? 'उपहार सफलतापूर्वक भुनाया गया।' : 'Reward redeemed successfully.'
      );
      onRefreshData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error redeeming reward');
    } finally {
      setRedeemingGiftId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const customerToken = localStorage.getItem('krishnova_customer_token') || '';
      const res = await fetch(`/api/customers/${customer.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}),
        },
        body: JSON.stringify({
          fullName: fullNameInput.trim() || customer.fullName,
          village,
          fullAddress,
          district,
          state: stateName,
          profilePhotoDataUrl: profilePhotoInput,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to update profile');
      }
      setEditProfileMode(false);
      showToast(
        'success',
        language === 'hi' ? 'प्रोफ़ाइल सहेजी गई।' : 'Profile updated successfully.'
      );
      onRefreshData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error saving profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (bookingFilter === 'verified') return b.status === 'Verified';
    if (bookingFilter === 'active')
      return b.status === 'Pending' || b.status === 'Confirmed' || b.status === 'In-Progress';
    return true;
  });

  const availableGiftsCount = customer.unlockedGifts.filter((g) => g.status === 'available').length;

  return (
    <div className="min-h-screen neu-surface text-slate-900 pb-24 md:pb-12">
      {/* SINGLE UNIFIED GLASSMORPHIC HEADER */}
      <header className="sticky top-0 z-30 glass-header text-white pt-safe shadow-lg">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-0.5 border border-emerald-400/50 flex items-center justify-center shadow-sm shrink-0">
              <img
                src="/src/assets/images/krishnova_logo_1797645069839.jpg"
                alt="KrishNova Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {customer.profilePhotoDataUrl && (
                  <img
                    src={customer.profilePhotoDataUrl}
                    alt={customer.fullName}
                    className="w-6 h-6 rounded-full object-cover border border-emerald-300/70 shrink-0"
                  />
                )}
                <h1 className="font-extrabold text-base sm:text-lg tracking-tight leading-none truncate">
                  {customer.fullName}
                </h1>
                <span className="hidden sm:inline text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-emerald-100">
                  {customer.tier}
                </span>
              </div>
              <p className="text-[10px] text-emerald-100/80 hidden sm:block truncate mt-0.5">
                {t('brand.tagline')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton compact={true} />
            <LanguageToggle theme="dark" className="border-white/20 bg-slate-950/50" />

            <button
              type="button"
              onClick={() => setIsGuideModalOpen(true)}
              className="min-h-[38px] min-w-[38px] sm:px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              title={language === 'hi' ? 'कैसे चलाएं चार्ट' : 'How to Operate'}
            >
              <BookOpen className="w-4 h-4 text-amber-300" />
              <span className="hidden md:inline">
                {language === 'hi' ? 'कैसे चलाएं' : 'Guide'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsBookModalOpen(true)}
              className="hidden sm:inline-flex min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-extrabold text-xs shadow-sm items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{t('header.bookMachine')}</span>
            </button>

            {onOpenAiAssistant && (
              <button
                type="button"
                onClick={onOpenAiAssistant}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-teal-400/25 hover:bg-teal-400/35 border border-teal-300/40 text-teal-100 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                title={language === 'hi' ? 'AI किसान सहायक' : 'AI Kisan Assistant'}
              >
                <Sprout className="w-4 h-4 text-amber-300" />
                <span className="hidden md:inline">
                  {language === 'hi' ? 'AI सहायक' : 'AI Kisan'}
                </span>
              </button>
            )}

            {onOpenFairPrice && (
              <button
                type="button"
                onClick={() => onOpenFairPrice('sell')}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-300/35 text-emerald-100 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                title={language === 'hi' ? 'फसल उचित मूल्य बिक्री' : 'Fair Price Crop Sale'}
              >
                <Wheat className="w-4 h-4 text-amber-300" />
                <span className="hidden lg:inline">
                  {language === 'hi' ? 'फसल बेचें' : 'Fair Price'}
                </span>
              </button>
            )}

            {onOpenAdminPortal && (
              <button
                type="button"
                onClick={onOpenAdminPortal}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-slate-900/60 hover:bg-slate-900 border border-white/15 text-amber-300 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                title={language === 'hi' ? 'एडमिन पैनल' : 'Admin Portal'}
              >
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden lg:inline">
                  {isAdminLoggedIn
                    ? language === 'hi'
                      ? 'एडमिन'
                      : 'Admin'
                    : language === 'hi'
                    ? 'एडमिन लॉगिन'
                    : 'Admin'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-emerald-100 hover:text-white hover:bg-white/15 transition cursor-pointer"
              title={t('header.logout')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Desktop Sub-Nav Tabs (Hidden on mobile where Bottom Nav is active) */}
        <nav className="hidden md:flex max-w-6xl mx-auto px-4 gap-1 border-t border-white/10 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`py-2.5 px-4 font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'dashboard'
                ? 'border-amber-300 text-white bg-white/10'
                : 'border-transparent text-emerald-100/80 hover:text-white'
            }`}
          >
            {t('tab.dashboard')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`py-2.5 px-4 font-bold border-b-2 whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'services'
                ? 'border-amber-300 text-white bg-white/10'
                : 'border-transparent text-emerald-100/80 hover:text-white'
            }`}
          >
            <Tractor className="w-3.5 h-3.5 text-amber-300" />
            <span>{t('tab.services')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bookings')}
            className={`py-2.5 px-4 font-bold border-b-2 whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'bookings'
                ? 'border-amber-300 text-white bg-white/10'
                : 'border-transparent text-emerald-100/80 hover:text-white'
            }`}
          >
            <span>{t('tab.bookings')}</span>
            <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-extrabold tabular-nums">
              {bookings.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gifts')}
            className={`py-2.5 px-4 font-bold border-b-2 whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'gifts'
                ? 'border-amber-300 text-white bg-white/10'
                : 'border-transparent text-emerald-100/80 hover:text-white'
            }`}
          >
            <Gift className="w-3.5 h-3.5 text-amber-300" />
            <span>{t('tab.gifts')}</span>
            {availableGiftsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[10px] tabular-nums">
                {availableGiftsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`py-2.5 px-4 font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'profile'
                ? 'border-amber-300 text-white bg-white/10'
                : 'border-transparent text-emerald-100/80 hover:text-white'
            }`}
          >
            {t('tab.profile')}
          </button>
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-3 sm:px-4 pt-5 space-y-6">
        {toast && (
          <div
            className={`p-3.5 rounded-2xl text-xs font-bold shadow-md animate-fade-in ${
              toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Welcome Glass-Neumorphic Strip */}
        <div className="neu-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {customer.profilePhotoDataUrl ? (
              <img
                src={customer.profilePhotoDataUrl}
                alt={customer.fullName}
                className="w-14 h-14 rounded-2xl object-cover border-2 border-emerald-500 shadow-sm shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-xl flex items-center justify-center shadow-sm shrink-0">
                {customer.fullName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 truncate">
                {language === 'hi' ? `नमस्ते, ${customer.fullName}` : `Welcome, ${customer.fullName}`}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums truncate">
                {customer.village}, {customer.district} ({customer.state}) •{' '}
                <span className="font-mono font-bold text-emerald-800">{customer.membershipId}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setIsBookModalOpen(true)}
              className="sm:hidden min-h-[44px] flex-1 px-4 py-2 rounded-2xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('header.bookMachine')}</span>
            </button>
            {onOpenFairPrice && (
              <button
                type="button"
                onClick={() => onOpenFairPrice('sell')}
                className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-900 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Wheat className="w-4 h-4 text-amber-700" />
                <span>{language === 'hi' ? 'फसल बेचें (Fair Price)' : 'Sell Harvested Crop'}</span>
              </button>
            )}
            {customer.cardAccessRevoked ? (
              <div className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-rose-50 border border-rose-300 text-rose-700 text-xs font-extrabold flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{language === 'hi' ? 'कार्ड एक्सेस बंद' : 'Card Suspended'}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsQrModalOpen(true)}
                className="min-h-[44px] px-3.5 py-2 rounded-2xl neu-btn text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileCheck className="w-4 h-4 text-emerald-700" />
                <span>{language === 'hi' ? 'QR पास दिखाएं' : 'Show QR Pass'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshData}
              className="min-w-[44px] min-h-[44px] rounded-2xl neu-btn text-slate-700 flex items-center justify-center cursor-pointer"
              title={language === 'hi' ? 'रिफ्रेश करें' : 'Refresh'}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ================= TAB 1: PASS & DASHBOARD ================= */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6 animate-fade-in">
            {customer.cardAccessRevoked && (
              <div className="p-4 rounded-3xl bg-rose-50 border border-rose-300 text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                    <ShieldOff className="w-5 h-5" />
                  </div>
                  <div className="text-xs">
                    <p className="font-extrabold text-sm text-rose-800">
                      {language === 'hi'
                        ? 'एडमिन द्वारा आपका डिजिटल किसान कार्ड एक्सेस हटाया गया है'
                        : 'Your Digital Farmer Card Access Has Been Removed by Admin'}
                    </p>
                    <p className="text-rose-700 mt-0.5">
                      {customer.cardRevokedReason ||
                        (language === 'hi'
                          ? 'आपका QR पास, सदस्यता छूट व उपहार रिडेम्पशन अस्थायी रूप से बंद हैं। बहाल करने हेतु एडमिन सहायता से संपर्क करें।'
                          : 'Your QR Pass, tier discount, and gift voucher redemptions are temporarily disabled. Contact KrishNova Admin to restore access.')}
                    </p>
                  </div>
                </div>
                <a
                  href="tel:+919321886560"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>+91 9321886560</span>
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Digital Pass Card */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    {language === 'hi' ? 'डिजिटल किसान सदस्यता पास' : 'Digital Farmer Pass'}
                  </h3>
                  {customer.cardAccessRevoked ? (
                    <span className="text-[11px] text-rose-700 font-extrabold flex items-center gap-1">
                      <ShieldOff className="w-3.5 h-3.5" />
                      {language === 'hi' ? 'एक्सेस बंद' : 'Access Removed'}
                    </span>
                  ) : (
                    <span className="text-[11px] text-emerald-700 font-bold">
                      {language === 'hi' ? 'सक्रिय व सत्यापित' : 'Verified Active'}
                    </span>
                  )}
                </div>

                <DigitalMembershipCard
                  customerName={customer.fullName}
                  membershipId={customer.membershipId}
                  tier={customer.tier}
                  village={customer.village}
                  district={customer.district}
                  totalVerifiedJobs={customer.completedServicesCount}
                  profilePhotoDataUrl={customer.profilePhotoDataUrl}
                  revoked={Boolean(customer.cardAccessRevoked)}
                  revokedReason={customer.cardRevokedReason}
                  onShowQrModal={
                    customer.cardAccessRevoked ? undefined : () => setIsQrModalOpen(true)
                  }
                />
              </div>

              {/* Right Column: Metrics & Tier Upgrade Engine */}
              <div className="lg:col-span-7 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="neu-card-sm p-4 rounded-2xl">
                    <div className="flex items-center justify-between text-slate-500 mb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {language === 'hi' ? 'श्रेणी' : 'Tier'}
                      </span>
                      <Award className="w-4 h-4 text-amber-500" />
                    </div>
                    <div className="text-lg font-black text-slate-900">{customer.tier}</div>
                    <p className="text-[11px] text-emerald-700 font-bold mt-0.5 tabular-nums">
                      {currentTierConfig.discountPercent}%{' '}
                      {language === 'hi' ? 'छूट' : 'OFF'}
                    </p>
                  </div>

                  <div className="neu-card-sm p-4 rounded-2xl">
                    <div className="flex items-center justify-between text-slate-500 mb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {language === 'hi' ? 'पूर्ण काम' : 'Verified'}
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="text-lg font-black text-slate-900 tabular-nums">
                      {customer.completedServicesCount}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {language === 'hi' ? 'कुल सेवाएं' : 'Completed'}
                    </p>
                  </div>

                  <div className="neu-card-sm p-4 rounded-2xl">
                    <div className="flex items-center justify-between text-slate-500 mb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {language === 'hi' ? 'कुल खर्च' : 'Spent'}
                      </span>
                      <IndianRupee className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="text-lg font-black text-slate-900 tabular-nums">
                      ₹{customer.totalAmountSpent.toLocaleString('en-IN')}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {language === 'hi' ? 'सत्यापित बिल' : 'Verified total'}
                    </p>
                  </div>

                  <div className="neu-card-sm p-4 rounded-2xl">
                    <div className="flex items-center justify-between text-slate-500 mb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {language === 'hi' ? 'उपहार' : 'Rewards'}
                      </span>
                      <Gift className="w-4 h-4 text-amber-500" />
                    </div>
                    <div className="text-lg font-black text-slate-900 tabular-nums">
                      {availableGiftsCount}
                    </div>
                    <p className="text-[11px] text-amber-700 font-bold mt-0.5">
                      {language === 'hi' ? 'उपलब्ध' : 'Available'}
                    </p>
                  </div>
                </div>

                {/* Automated Tier Roadmap */}
                <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 rounded-3xl p-5 text-white shadow-xl border border-slate-700/80 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <h4 className="text-sm font-bold">
                        {language === 'hi'
                          ? 'स्वचालित सदस्यता अपग्रेड प्रगति'
                          : 'Automated Tier Upgrade Progress'}
                      </h4>
                    </div>
                    {nextTierName ? (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                        {language === 'hi' ? `अगला: ${nextTierName}` : `Next: ${nextTierName}`}
                      </span>
                    ) : (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                        {language === 'hi' ? 'सर्वोच्च VIP स्तर' : 'Top VIP Tier'}
                      </span>
                    )}
                  </div>

                  {nextTierConfig ? (
                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-xs text-slate-300 mb-1.5 tabular-nums">
                          <span>
                            {language === 'hi'
                              ? `${nextTierConfig.nameHindi} की ओर प्रगति`
                              : `Progress to ${nextTierConfig.name}`}
                          </span>
                          <span className="font-bold text-amber-400">{bookingProgressPercent}%</span>
                        </div>
                        <div className="w-full h-3 bg-white/10 rounded-full overflow-hidden p-0.5">
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 rounded-full transition-all duration-700"
                            style={{ width: `${bookingProgressPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs tabular-nums">
                        <div className="bg-white/5 rounded-2xl p-3 border border-white/10">
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">
                            {language === 'hi' ? 'सत्यापित बुकिंग' : 'Verified Bookings'}
                          </span>
                          <span className="font-extrabold text-white text-sm">
                            {customer.completedServicesCount} / {nextTierConfig.minBookings}
                          </span>
                          <span className="text-[11px] text-amber-300 block">
                            {remainingBookings > 0
                              ? language === 'hi'
                                ? `${remainingBookings} सेवाएं शेष`
                                : `${remainingBookings} more needed`
                              : language === 'hi'
                              ? 'लक्ष्य पूर्ण'
                              : 'Goal reached'}
                          </span>
                        </div>

                        <div className="bg-white/5 rounded-2xl p-3 border border-white/10">
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">
                            {language === 'hi' ? 'कुल खर्च सीमा' : 'Spend Threshold'}
                          </span>
                          <span className="font-extrabold text-white text-sm">
                            ₹{customer.totalAmountSpent.toLocaleString('en-IN')} / ₹
                            {nextTierConfig.minSpend.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[11px] text-amber-300 block">
                            {remainingSpend > 0
                              ? language === 'hi'
                                ? `₹${remainingSpend.toLocaleString('en-IN')} शेष`
                                : `₹${remainingSpend.toLocaleString('en-IN')} left`
                              : language === 'hi'
                              ? 'लक्ष्य पूर्ण'
                              : 'Goal reached'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-200 bg-white/5 p-3 rounded-2xl border border-white/10">
                      {language === 'hi'
                        ? 'आप KrishNova के सर्वोच्च प्लैटिनम VIP सदस्य हैं — 20% अधिकतम छूट व त्वरित प्राथमिकता सक्रिय है।'
                        : 'You hold top Platinum VIP status with 20% maximum savings and priority dispatch.'}
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-700/80 text-center tabular-nums">
                    {tiers.map((tierItem) => {
                      const isCurrent = tierItem.id === customer.tier;
                      return (
                        <div
                          key={tierItem.id}
                          className={`p-2 rounded-xl text-[11px] ${
                            isCurrent
                              ? 'bg-amber-400/20 border border-amber-400 text-amber-300 font-bold'
                              : 'text-slate-400 bg-white/5'
                          }`}
                        >
                          <p className="truncate">{tierItem.id}</p>
                          <span className="text-[10px] block opacity-85">
                            {tierItem.discountPercent}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Services Banner */}
            <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-3xl p-5 text-white shadow-lg border border-emerald-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center justify-center shrink-0">
                  <Tractor className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm sm:text-base">
                    {language === 'hi'
                      ? 'हमारी कृषि सेवाएं एवं कस्टम दर सूची'
                      : 'Services We Provide & Custom Pricing'}
                  </h4>
                  <p className="text-xs text-emerald-100/85 mt-0.5">
                    {language === 'hi'
                      ? 'मानक दर या अपनी तय कस्टम दर पर ट्रैक्टर, रोटावेटर, ट्रॉली व हार्वेस्टर बुक करें।'
                      : 'Book plowing, rotavator, haulage & harvesting at standard or custom negotiated rates.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('services')}
                className="min-h-[44px] shrink-0 px-4 py-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 font-extrabold text-xs shadow-sm hover:opacity-95 transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>{language === 'hi' ? 'सेवाएं व दरें देखें' : 'View Services'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {onOpenAiAssistant && (
              <div className="neu-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-900 text-amber-300 flex items-center justify-center shrink-0">
                    <Sprout className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm sm:text-base text-slate-900">
                      {language === 'hi'
                        ? 'AI किसान सहायक (फसल जांच, मशीनरी व MSP सलाह)'
                        : 'AI Kisan Assistant (Crop Health, Machinery & MSP Guide)'}
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {language === 'hi'
                        ? 'फसल या पत्ती की फोटो भेजें, खेती के सवाल पूछें या अपने खेत के लिए सही मशीन व खर्च जानें।'
                        : 'Upload a crop leaf photo, ask farming questions, or check equipment rates and MSP guidance anytime.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenAiAssistant}
                  className="min-h-[44px] shrink-0 px-4 py-2 rounded-2xl bg-emerald-900 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Sprout className="w-4 h-4 text-amber-300" />
                  <span>{language === 'hi' ? 'AI सहायक से पूछें' : 'Ask AI Kisan'}</span>
                </button>
              </div>
            )}

            {/* Tier Perks & Rewards Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="neu-card p-5 rounded-3xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl neu-inset text-emerald-700 flex items-center justify-center">
                      <Tag className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-slate-900">
                        {language === 'hi' ? 'सदस्यता लाभ व छूट' : 'Your Tier Benefits'}
                      </h4>
                      <p className="text-xs text-slate-500">{customer.tier} Nova</p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs tabular-nums">
                    {currentTierConfig.discountPercent}% OFF
                  </span>
                </div>

                <ul className="space-y-2.5 text-xs text-slate-700">
                  {currentTierConfig.perks.map((perk, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>
                        {language === 'hi' && currentTierConfig.perksHindi[i]
                          ? currentTierConfig.perksHindi[i]
                          : perk}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {language === 'hi' ? 'सभी सेवाओं पर लागू' : 'Auto-applied on booking'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsBookModalOpen(true)}
                    className="min-h-[38px] text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                  >
                    <span>{language === 'hi' ? 'अभी बुक करें' : 'Book Now'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="neu-card p-5 rounded-3xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl neu-inset text-amber-600 flex items-center justify-center">
                      <Gift className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-slate-900">
                        {language === 'hi' ? 'सदस्यता लाभ एवं पुरस्कार' : 'Member Perks & Rewards'}
                      </h4>
                      <p className="text-xs text-slate-500">
                        {language === 'hi' ? 'सत्यापित कार्यों से अर्जित' : 'Earned via verified jobs'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('gifts')}
                    className="text-xs text-amber-700 hover:underline font-bold cursor-pointer"
                  >
                    {t('dashboard.viewAll')}
                  </button>
                </div>

                {customer.unlockedGifts.length === 0 ? (
                  <div className="text-center py-5 text-slate-600 text-xs">
                    <p className="font-bold text-slate-800">
                      {language === 'hi'
                        ? 'सीधी सदस्यता छूट सक्रिय है'
                        : 'Direct Member Discount Active'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1 max-w-xs mx-auto">
                      {language === 'hi'
                        ? `${currentTierConfig.discountPercent}% छूट सभी बुकिंग पर बिना किसी कूपन कोड के स्वतः लागू होती है।`
                        : `${currentTierConfig.discountPercent}% discount applies automatically on every booking with zero coupon code needed.`}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {customer.unlockedGifts.slice(0, 3).map((gift) => (
                      <div
                        key={gift.id}
                        className="p-3 rounded-2xl neu-inset flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-slate-900 truncate">
                            {language === 'hi' ? gift.titleHindi || gift.title : gift.title}
                          </p>
                          <span className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                            ₹{gift.worth}
                          </span>
                        </div>
                        {gift.status === 'available' ? (
                          <button
                            type="button"
                            onClick={() => handleRedeemGift(gift.id)}
                            disabled={redeemingGiftId === gift.id || Boolean(customer.cardAccessRevoked)}
                            className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {customer.cardAccessRevoked
                              ? language === 'hi'
                                ? 'कार्ड बंद'
                                : 'Suspended'
                              : redeemingGiftId === gift.id
                              ? '...'
                              : language === 'hi'
                              ? 'प्राप्त करें'
                              : 'Redeem'}
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-500">
                            {language === 'hi' ? 'प्रयुक्त' : 'Redeemed'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Bookings Preview (Responsive Mobile Cards + Desktop Table) */}
            <div className="neu-card p-5 rounded-3xl">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">
                    {t('dashboard.recentBookings')}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {language === 'hi'
                      ? 'ट्रैक्टर, ट्रॉली व मशीनरी बुकिंग स्थिति'
                      : 'Recent machinery bookings'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className="text-xs text-emerald-700 font-bold hover:underline cursor-pointer"
                >
                  {t('dashboard.viewAll')} ({bookings.length})
                </button>
              </div>

              {bookings.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-xs space-y-3">
                  <Tractor className="w-9 h-9 mx-auto opacity-45" />
                  <p>{language === 'hi' ? 'अभी कोई बुकिंग नहीं है।' : 'No bookings placed yet.'}</p>
                  <button
                    type="button"
                    onClick={() => setIsBookModalOpen(true)}
                    className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-2xl shadow-md cursor-pointer"
                  >
                    {language === 'hi' ? 'पहली सेवा बुक करें' : 'Book First Service'}
                  </button>
                </div>
              ) : (
                <>
                  {/* Mobile Cards */}
                  <div className="md:hidden space-y-3">
                    {bookings.slice(0, 4).map((b) => (
                      <div
                        key={b.id}
                        className="glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-slate-900 truncate">
                            {b.serviceType}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            {b.scheduledDate} • {b.acresOrHours} {b.unit}
                          </p>
                          <span className="inline-block mt-1 text-[10px] font-bold text-emerald-700">
                            {b.status}
                          </span>
                        </div>
                        <div className="text-right shrink-0 tabular-nums space-y-1">
                          <p className="font-black text-sm text-emerald-800">
                            ₹
                            {(
                              b.verification?.actualAmountCharged || b.finalEstimatedAmount
                            ).toLocaleString('en-IN')}
                          </p>
                          <div className="flex items-center justify-end gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setTrackedBooking(b);
                                setBookingViewMode('map');
                                setActiveTab('bookings');
                              }}
                              className="text-xs font-bold text-amber-700 hover:underline cursor-pointer flex items-center gap-0.5"
                            >
                              <Navigation className="w-3 h-3" />
                              <span>{language === 'hi' ? 'ट्रैक' : 'Track'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedBookingForReceipt(b)}
                              className="text-xs font-bold text-emerald-700 underline cursor-pointer"
                            >
                              {language === 'hi' ? 'रसीद' : 'Receipt'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                          <th className="pb-2.5">ID</th>
                          <th className="pb-2.5">{language === 'hi' ? 'सेवा' : 'Service'}</th>
                          <th className="pb-2.5">{language === 'hi' ? 'तारीख' : 'Date'}</th>
                          <th className="pb-2.5">{language === 'hi' ? 'राशि' : 'Amount'}</th>
                          <th className="pb-2.5">{language === 'hi' ? 'स्थिति' : 'Status'}</th>
                          <th className="pb-2.5 text-right">{language === 'hi' ? 'कार्रवाई' : 'Actions'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70">
                        {bookings.slice(0, 5).map((b) => (
                          <tr key={b.id} className="hover:bg-white/60">
                            <td className="py-3 font-mono font-bold text-slate-800">{b.id}</td>
                            <td className="py-3">
                              <span className="font-bold text-slate-900">{b.serviceType}</span>
                              <span className="block text-[10px] text-slate-500">
                                {b.acresOrHours} {b.unit}
                              </span>
                            </td>
                            <td className="py-3">
                              <span>{b.scheduledDate}</span>
                              <span className="block text-[10px] text-slate-500">
                                {b.scheduledSlot}
                              </span>
                            </td>
                            <td className="py-3 font-extrabold text-emerald-800">
                              ₹
                              {(
                                b.verification?.actualAmountCharged || b.finalEstimatedAmount
                              ).toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 font-bold text-slate-700">{b.status}</td>
                            <td className="py-3 text-right">
                              <div className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTrackedBooking(b);
                                    setBookingViewMode('map');
                                    setActiveTab('bookings');
                                  }}
                                  className="text-amber-700 font-bold hover:underline cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Navigation className="w-3.5 h-3.5" />
                                  <span>{language === 'hi' ? 'लाइव ट्रैक' : 'Track Live'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedBookingForReceipt(b)}
                                  className="text-emerald-700 font-bold hover:underline cursor-pointer"
                                >
                                  {language === 'hi' ? 'रसीद' : 'Receipt'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Embedded How to Operate Chart */}
            <HowToOperateChart
              tiers={tiers}
              theme="light"
              onStartAction={() => setActiveTab('services')}
              actionLabel={language === 'hi' ? 'सेवाएं देखें व बुक करें' : 'Browse & Book Services'}
            />
          </div>
        )}

        {/* ================= TAB 2: ALL BOOKINGS & TRACKING ================= */}
        {activeTab === 'bookings' && (
          <div className="space-y-4 animate-fade-in">
            <div className="neu-card p-4 sm:p-5 rounded-3xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900">
                  {t('bookings.title')}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">{t('bookings.subtitle')}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1 neu-inset p-1 rounded-2xl text-xs">
                  <button
                    type="button"
                    onClick={() => setBookingViewMode('calendar')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      bookingViewMode === 'calendar'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-700'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>{t('bookings.viewCalendar')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingViewMode('list')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      bookingViewMode === 'list'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-700'
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                    <span>{t('bookings.viewList')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!trackedBooking && bookings.length > 0) {
                        setTrackedBooking(bookings[0]);
                      }
                      setBookingViewMode('map');
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      bookingViewMode === 'map'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-700'
                    }`}
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{t('bookings.viewMap')}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  {(['all', 'active', 'verified'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setBookingFilter(f)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold transition cursor-pointer capitalize ${
                        bookingFilter === f
                          ? 'bg-slate-900 text-white'
                          : 'neu-btn text-slate-700'
                      }`}
                    >
                      {f === 'all'
                        ? language === 'hi'
                          ? `सभी (${bookings.length})`
                          : `All (${bookings.length})`
                        : f === 'active'
                        ? language === 'hi'
                          ? 'सक्रिय'
                          : 'Active'
                        : language === 'hi'
                        ? 'सत्यापित'
                        : 'Verified'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {bookingViewMode === 'map' ? (
              <div className="space-y-4">
                {bookings.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                    {bookings.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setTrackedBooking(b)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                          trackedBooking?.id === b.id
                            ? 'bg-emerald-700 text-white shadow-sm'
                            : 'neu-btn text-slate-700'
                        }`}
                      >
                        {b.serviceType} ({b.id})
                      </button>
                    ))}
                  </div>
                )}

                {trackedBooking ? (
                  <MachineryLiveTrackingMap
                    booking={trackedBooking}
                    farmerVillage={customer.village}
                    farmerDistrict={customer.district}
                  />
                ) : (
                  <div className="neu-card rounded-3xl p-10 text-center text-slate-500">
                    <Tractor className="w-10 h-10 mx-auto mb-2 opacity-40" />
                    <p className="text-sm font-bold text-slate-700">
                      {language === 'hi'
                        ? 'ट्रैक करने के लिए कोई सक्रिय बुकिंग नहीं है'
                        : 'No active booking available to track'}
                    </p>
                  </div>
                )}
              </div>
            ) : bookingViewMode === 'calendar' ? (
              <BookingsCalendarView
                bookings={filteredBookings}
                onSelectBookingReceipt={(b) => setSelectedBookingForReceipt(b)}
                onBookForDate={(d) => {
                  setPreselectedBookingDate(d);
                  setIsBookModalOpen(true);
                }}
              />
            ) : filteredBookings.length === 0 ? (
              <div className="neu-card rounded-3xl p-10 text-center text-slate-500 space-y-3">
                <Tractor className="w-10 h-10 mx-auto opacity-45" />
                <p className="text-sm font-bold text-slate-700">{t('bookings.noBookings')}</p>
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(true)}
                  className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-emerald-600 text-white font-bold text-xs cursor-pointer"
                >
                  {t('bookings.newBookingBtn')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredBookings.map((b) => (
                  <div key={b.id} className="neu-card rounded-3xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-slate-700">{b.id}</span>
                          <span className="text-[11px] font-bold text-emerald-700">{b.status}</span>
                        </div>
                        <h4 className="font-extrabold text-sm text-slate-900 mt-1">
                          {b.serviceType}
                        </h4>
                        <p className="text-xs text-slate-600 tabular-nums">
                          {b.acresOrHours} {b.unit} • {b.scheduledDate}
                        </p>
                      </div>

                      <div className="text-right tabular-nums">
                        <span className="text-lg font-black text-emerald-800">
                          ₹
                          {(
                            b.verification?.actualAmountCharged || b.finalEstimatedAmount
                          ).toLocaleString('en-IN')}
                        </span>
                        <span className="block text-[10px] text-emerald-700 font-semibold">
                          -{b.tierDiscountPercent}%
                          {b.couponCode ? ` • ${b.couponCode}` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 neu-inset p-3 rounded-2xl space-y-1">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{b.fieldAddress}</span>
                      </p>
                      {b.assignedOperator && (
                        <p className="flex items-center gap-1.5 text-slate-700 font-semibold">
                          <Tractor className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">
                            {b.assignedOperator.equipmentModel} • {b.assignedOperator.name}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setTrackedBooking(b);
                          setBookingViewMode('map');
                        }}
                        className="min-h-[40px] px-3 rounded-xl neu-btn text-emerald-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>{t('bookings.trackMachine')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedBookingForReceipt(b)}
                        className="min-h-[40px] px-3 text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>{t('bookings.viewReceipt')}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: GIFTS & REWARDS ================= */}
        {activeTab === 'gifts' && (
          <div className="space-y-4 animate-fade-in">
            <div className="neu-card p-5 rounded-3xl flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">{t('gifts.title')}</h3>
                <p className="text-xs text-slate-600">{t('gifts.subtitle')}</p>
              </div>
              <span className="text-xl font-black text-amber-600 tabular-nums">
                {customer.unlockedGifts.length}
              </span>
            </div>

            {customer.unlockedGifts.length === 0 ? (
              <div className="neu-card rounded-3xl p-8 text-center space-y-2">
                <Gift className="w-10 h-10 mx-auto text-emerald-600 opacity-75" />
                <p className="font-bold text-sm text-slate-800">
                  {language === 'hi'
                    ? 'आपके पास सीधी सदस्यता छूट सक्रिय है'
                    : 'Direct Tier Savings Active'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {language === 'hi'
                    ? 'अतिरिक्त उपहार अनलॉक होने पर यहां दिखाई देंगे।'
                    : 'Any unlocked seasonal loyalty rewards will appear here.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {customer.unlockedGifts.map((gift) => (
                  <div key={gift.id} className="neu-card rounded-3xl p-5 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500">
                          {gift.category}
                        </span>
                        <h4 className="font-bold text-sm text-slate-900">
                          {language === 'hi' ? gift.titleHindi || gift.title : gift.title}
                        </h4>
                      </div>
                      <span className="font-bold text-emerald-700 text-sm tabular-nums">
                        ₹{gift.worth.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {new Date(gift.dateAwarded).toLocaleDateString()}
                      </span>
                      {gift.status === 'available' ? (
                        <button
                          type="button"
                          onClick={() => handleRedeemGift(gift.id)}
                          disabled={redeemingGiftId === gift.id || Boolean(customer.cardAccessRevoked)}
                          className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {customer.cardAccessRevoked
                            ? language === 'hi'
                              ? 'कार्ड एक्सेस बंद'
                              : 'Card Suspended'
                            : redeemingGiftId === gift.id
                            ? '...'
                            : language === 'hi'
                            ? 'उपहार प्राप्त करें'
                            : 'Redeem Reward'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500 font-bold">
                          {t('gifts.claimed')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: PROFILE ================= */}
        {activeTab === 'profile' && (
          <div className="space-y-6 max-w-2xl mx-auto animate-fade-in">
            <div className="neu-card rounded-3xl p-5 sm:p-6 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200/80">
                <div className="flex items-center gap-3">
                  {customer.profilePhotoDataUrl ? (
                    <img
                      src={customer.profilePhotoDataUrl}
                      alt={customer.fullName}
                      className="w-14 h-14 rounded-2xl object-cover border-2 border-emerald-500 shadow-sm shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl neu-inset text-emerald-800 flex items-center justify-center shrink-0">
                      <User className="w-6 h-6" />
                    </div>
                  )}
                  <div>
                    <h3 className="font-extrabold text-lg text-slate-900">{customer.fullName}</h3>
                    <p className="text-xs text-slate-600 font-mono tabular-nums">
                      +91 {customer.mobile} • {customer.membershipId}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditProfileMode(!editProfileMode)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl neu-btn text-xs font-bold text-slate-800 cursor-pointer"
                >
                  {editProfileMode ? t('profile.cancel') : t('profile.edit')}
                </button>
              </div>

              {!editProfileMode ? (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-slate-500 font-bold uppercase block text-[10px]">
                        {t('profile.village')}
                      </span>
                      <span className="text-slate-900 font-bold text-sm">{customer.village}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-bold uppercase block text-[10px]">
                        {t('profile.district')}
                      </span>
                      <span className="text-slate-900 font-bold text-sm">{customer.district}</span>
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-500 font-bold uppercase block text-[10px]">
                      {t('profile.address')}
                    </span>
                    <span className="text-slate-900 font-semibold text-sm">
                      {customer.fullAddress}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-slate-500 font-bold uppercase block text-[10px]">
                        {t('profile.state')}
                      </span>
                      <span className="text-slate-900 font-bold text-sm">{customer.state}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-bold uppercase block text-[10px]">
                        {language === 'hi' ? 'पंजीकरण तिथि' : 'Enrolled On'}
                      </span>
                      <span className="text-slate-900 font-bold text-sm tabular-nums">
                        {new Date(customer.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200/80">
                    <h5 className="font-bold text-xs uppercase tracking-wider text-slate-600 mb-2">
                      {language === 'hi' ? 'श्रेणी अपग्रेड इतिहास' : 'Tier Upgrade History'}
                    </h5>
                    <div className="space-y-2">
                      {customer.tierHistory.map((th, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-2xl neu-inset text-xs flex items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-bold text-slate-900">
                              {th.fromTier} → {th.toTier}
                            </span>
                            <p className="text-[11px] text-slate-600 mt-0.5">{th.reason}</p>
                          </div>
                          <span className="text-[10px] text-slate-500 font-mono tabular-nums shrink-0">
                            {new Date(th.date).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="flex items-center gap-3 p-3 rounded-2xl neu-inset">
                    {profilePhotoInput ? (
                      <img
                        src={profilePhotoInput}
                        alt={fullNameInput}
                        className="w-14 h-14 rounded-2xl object-cover border border-emerald-400 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <Camera className="w-6 h-6" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800">
                        {language === 'hi' ? 'किसान प्रोफ़ाइल फ़ोटो' : 'Farmer Profile Photo'}
                      </p>
                      <label className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl neu-btn text-[11px] font-bold text-emerald-800 cursor-pointer">
                        <Camera className="w-3.5 h-3.5" />
                        <span>
                          {profilePhotoInput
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
                              const dataUrl = await resizeFarmerPhotoToDataUrl(file);
                              setProfilePhotoInput(dataUrl);
                            } catch {
                              showToast(
                                'error',
                                language === 'hi'
                                  ? 'फ़ोटो पढ़ने में त्रुटि हुई'
                                  : 'Could not process photo'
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
                    <input
                      type="text"
                      required
                      value={fullNameInput}
                      onChange={(e) => setFullNameInput(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {t('profile.village')} *
                      </label>
                      <input
                        type="text"
                        required
                        value={village}
                        onChange={(e) => setVillage(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {t('profile.district')} *
                      </label>
                      <input
                        type="text"
                        required
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {t('profile.address')} *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={fullAddress}
                      onChange={(e) => setFullAddress(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {t('profile.state')} *
                    </label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditProfileMode(false)}
                      className="min-h-[44px] px-4 py-2 rounded-2xl neu-btn text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {t('profile.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="min-h-[44px] px-5 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md cursor-pointer"
                    >
                      {savingProfile ? '...' : t('profile.save')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 5: SERVICES CATALOG ================= */}
        {activeTab === 'services' && (
          <div className="animate-fade-in">
            <ServicesCatalogView
              customer={customer}
              currentTierConfig={currentTierConfig}
              onBookService={(srv, customRate) => {
                setBookingPrefillItems(undefined);
                setBookingPrefillService(srv);
                setBookingPrefillCustomRate(customRate);
                setIsBookModalOpen(true);
              }}
              onBookMultipleServices={(items) => {
                setBookingPrefillService(undefined);
                setBookingPrefillCustomRate(undefined);
                setBookingPrefillItems(items);
                setIsBookModalOpen(true);
              }}
            />
          </div>
        )}
      </main>

      {/* MOBILE GLASSMORPHIC BOTTOM NAVIGATION BAR (< md) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 glass-nav-mobile grid grid-cols-5 h-16 pb-safe px-1"
      >
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
            activeTab === 'dashboard' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>{language === 'hi' ? 'पास' : 'Pass'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('services')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
            activeTab === 'services' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <Tractor className="w-5 h-5" />
          <span>{language === 'hi' ? 'सेवाएं' : 'Services'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('bookings')}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
            activeTab === 'bookings' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <CalendarDays className="w-5 h-5" />
          <span>{language === 'hi' ? 'बुकिंग' : 'Bookings'}</span>
          {bookings.length > 0 && (
            <span className="absolute top-1.5 right-3 w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] flex items-center justify-center font-extrabold tabular-nums">
              {bookings.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('gifts')}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
            activeTab === 'gifts' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <Gift className="w-5 h-5" />
          <span>{language === 'hi' ? 'उपहार' : 'Rewards'}</span>
          {availableGiftsCount > 0 && (
            <span className="absolute top-1.5 right-3 w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[9px] flex items-center justify-center font-extrabold tabular-nums">
              {availableGiftsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
            activeTab === 'profile' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <User className="w-5 h-5" />
          <span>{language === 'hi' ? 'प्रोफ़ाइल' : 'Profile'}</span>
        </button>
      </nav>

      {/* Book Machinery Modal */}
      <BookServiceModal
        isOpen={isBookModalOpen}
        onClose={() => {
          setIsBookModalOpen(false);
          setPreselectedBookingDate(undefined);
          setBookingPrefillUnits(undefined);
          setBookingPrefillAddress(undefined);
          setBookingPrefillService(undefined);
          setBookingPrefillCustomRate(undefined);
          setBookingPrefillItems(undefined);
        }}
        customer={customer}
        currentTierConfig={currentTierConfig}
        initialDate={preselectedBookingDate}
        initialUnits={bookingPrefillUnits}
        initialFieldAddress={bookingPrefillAddress}
        initialService={bookingPrefillService}
        initialCustomRate={bookingPrefillCustomRate}
        initialServices={bookingPrefillItems}
        onBookingSuccess={(bookedCount = 1, createdBookings) => {
          onRefreshData();
          if (createdBookings && createdBookings.length > 0) {
            setTrackedBooking(createdBookings[0]);
          }
          setActiveTab('bookings');
          setBookingViewMode('map');
          showToast(
            'success',
            language === 'hi'
              ? bookedCount > 1
                ? `${bookedCount} कृषि यंत्रों की बुकिंग दर्ज! लाइव ट्रैकिंग खुली है।`
                : 'कृषि सेवा बुकिंग दर्ज! लाइव ट्रैकिंग शुरू हो गई है।'
              : bookedCount > 1
              ? `Booked ${bookedCount} machinery services! Live tracking is open.`
              : 'Machinery booking placed! Live tracking is now active.'
          );
        }}
      />

      {/* Full-Screen QR Pass Modal */}
      {isQrModalOpen && !customer.cardAccessRevoked && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-sm neu-surface rounded-t-3xl sm:rounded-3xl p-6 text-center shadow-2xl space-y-4 animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setIsQrModalOpen(false)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-full neu-btn cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 mx-auto">
              <Tractor className="w-6 h-6" />
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                {customer.tier} NOVA PASS
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">{customer.fullName}</h3>
              <p className="font-mono text-xs text-slate-600 font-bold">{customer.membershipId}</p>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-inner inline-block">
              <QRCodeSVG
                value={`${typeof window !== 'undefined' ? window.location.origin : ''}/verify/${customer.membershipId}?tier=${customer.tier}`}
                size={180}
                fgColor="#064e3b"
              />
            </div>

            <p className="text-xs text-slate-600">
              {language === 'hi'
                ? 'खेत पर ऑपरेटर या एडमिन को यह QR कोड स्कैन करवाएं।'
                : 'Present this QR code to the tractor operator at your farm.'}
            </p>

            <button
              type="button"
              onClick={() => setIsQrModalOpen(false)}
              className="w-full min-h-[44px] py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
            >
              {language === 'hi' ? 'बंद करें' : 'Done'}
            </button>
          </div>
        </div>
      )}

      {/* Detailed Receipt Modal */}
      {selectedBookingForReceipt && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div
            id="printable-receipt"
            className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-7 shadow-2xl space-y-4 border border-slate-200 text-slate-900 max-h-[92dvh] overflow-y-auto animate-slide-up-sheet pb-safe"
          >
            <button
              type="button"
              onClick={() => setSelectedBookingForReceipt(null)}
              className="no-print absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-full bg-slate-100 transition cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b border-slate-200 pb-4 text-center space-y-1">
              <div className="flex items-center justify-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shadow-sm">
                  <Tractor className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="text-left">
                  <h3 className="font-black text-lg sm:text-xl text-slate-900 leading-none">
                    Krish<span className="text-emerald-700">Nova</span>
                  </h3>
                  <p className="text-[11px] text-emerald-800 font-bold">
                    {t('brand.tagline')}
                  </p>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 mt-2 tabular-nums">
                <span>
                  {language === 'hi' ? 'रसीद संख्या:' : 'Slip No:'}{' '}
                  <strong className="font-mono text-slate-900">
                    {selectedBookingForReceipt.verification?.receiptNo ||
                      selectedBookingForReceipt.id}
                  </strong>
                </span>
                <span>
                  {new Date(
                    selectedBookingForReceipt.verification?.verifiedAt ||
                      selectedBookingForReceipt.createdAt
                  ).toLocaleDateString('en-IN')}
                </span>
              </div>
            </div>

            <div className="bg-emerald-50/70 rounded-2xl p-3.5 border border-emerald-200/80 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-900 block">
                  {language === 'hi' ? 'किसान विवरण' : 'Farmer'}
                </span>
                <p className="font-extrabold text-sm text-slate-900">{customer.fullName}</p>
                <p className="text-slate-600 font-mono text-[11px]">+91 {customer.mobile}</p>
                <p className="text-slate-600 text-[11px]">
                  {customer.village}, {customer.district}
                </p>
              </div>
              <div className="sm:text-right">
                <span className="text-[10px] uppercase font-bold text-emerald-900 block">
                  {language === 'hi' ? 'सदस्यता' : 'Membership'}
                </span>
                <p className="font-mono font-bold text-slate-900">{customer.membershipId}</p>
                <p className="font-bold text-emerald-800">
                  {customer.tier} ({selectedBookingForReceipt.tierDiscountPercent}% OFF)
                </p>
              </div>
            </div>

            {/* Clean Progress Steps */}
            {(() => {
              const status = selectedBookingForReceipt.status;
              let currentStep = 0;
              if (status === 'Confirmed') currentStep = 1;
              else if (status === 'In-Progress' || status === 'Completed') currentStep = 2;
              else if (status === 'Verified') currentStep = 3;

              const steps = [
                {
                  id: 'booked',
                  label: language === 'hi' ? 'दर्ज' : 'Booked',
                  icon: ClipboardCheck,
                },
                {
                  id: 'dispatch',
                  label: language === 'hi' ? 'आवंटित' : 'Dispatch',
                  icon: Truck,
                },
                {
                  id: 'progress',
                  label: language === 'hi' ? 'चालू' : 'Active',
                  icon: Tractor,
                },
                {
                  id: 'verified',
                  label: language === 'hi' ? 'सत्यापित' : 'Verified',
                  icon: ShieldCheck,
                },
              ];

              return (
                <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 flex justify-between items-center">
                  {steps.map((s, idx) => {
                    const Icon = s.icon;
                    const done = currentStep > idx || status === 'Verified';
                    const active = currentStep === idx && status !== 'Verified';
                    return (
                      <div key={s.id} className="flex flex-col items-center text-center">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center ${
                            done
                              ? 'bg-emerald-600 text-white'
                              : active
                              ? 'bg-amber-500 text-white'
                              : 'bg-white text-slate-400 border border-slate-300'
                          }`}
                        >
                          {done ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                        </div>
                        <span className="text-[10px] font-bold text-slate-700 mt-1">{s.label}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Responsive Itemized Details */}
            <div className="border border-slate-200 rounded-2xl p-3.5 space-y-2 text-xs tabular-nums">
              <div className="flex justify-between font-bold text-slate-900">
                <span>{selectedBookingForReceipt.serviceType}</span>
                <span>
                  ₹{selectedBookingForReceipt.estimatedCost.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>
                  {selectedBookingForReceipt.acresOrHours} {selectedBookingForReceipt.unit} × ₹
                  {selectedBookingForReceipt.baseRate}
                </span>
                <span>{selectedBookingForReceipt.scheduledDate}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-bold">
                <span>
                  {customer.tier} ({selectedBookingForReceipt.tierDiscountPercent}%)
                </span>
                <span>
                  -₹{selectedBookingForReceipt.discountAmount.toLocaleString('en-IN')}
                </span>
              </div>
              {selectedBookingForReceipt.couponCode && (selectedBookingForReceipt.couponDiscountAmount || 0) > 0 && (
                <div className="flex justify-between text-amber-700 font-bold">
                  <span>
                    {language === 'hi' ? 'कूपन' : 'Coupon'} ({selectedBookingForReceipt.couponCode})
                  </span>
                  <span>
                    -₹{(selectedBookingForReceipt.couponDiscountAmount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-black text-emerald-900">
                <span>{language === 'hi' ? 'अंतिम राशि' : 'Total Payable'}</span>
                <span className="text-lg">
                  ₹
                  {(
                    selectedBookingForReceipt.verification?.actualAmountCharged ||
                    selectedBookingForReceipt.finalEstimatedAmount
                  ).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {selectedBookingForReceipt.assignedOperator && (
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 text-xs flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">
                    {language === 'hi' ? 'ऑपरेटर' : 'Operator'}
                  </span>
                  <span className="font-bold text-slate-900">
                    {selectedBookingForReceipt.assignedOperator.name} (
                    {selectedBookingForReceipt.assignedOperator.regNumber})
                  </span>
                </div>
                <Phone className="w-4 h-4 text-emerald-700 shrink-0" />
              </div>
            )}

            <div className="no-print flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] flex-1 py-2.5 px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{language === 'hi' ? 'रसीद प्रिंट / PDF' : 'Print / PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedBookingForReceipt(null)}
                className="min-h-[44px] py-2.5 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer"
              >
                <Printer className="w-4 h-4 inline mr-1" />
                <span>{language === 'hi' ? 'बंद' : 'Close'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Operations Chart Modal */}
      <HowToOperateModal
        isOpen={isGuideModalOpen}
        onClose={() => setIsGuideModalOpen(false)}
        tiers={tiers}
      />
    </div>
  );
};
