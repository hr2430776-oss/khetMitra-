import React, { useState, useEffect } from 'react';
import {
  Customer,
  Booking,
  TierConfig,
  MembershipTier,
  ServiceDefinition,
  PartnerOwner,
  PartnerOperator,
  CropBuyer,
} from './types.ts';
import { INITIAL_TIERS, INITIAL_SERVICES } from './data/initialData.ts';
import { CustomerApp } from './components/CustomerApp.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { PartnerApp } from './components/PartnerApp.tsx';
import { OperatorApp } from './components/OperatorApp.tsx';
import { FairPriceApp } from './components/FairPriceApp.tsx';
import { CustomerAuthModal } from './components/CustomerAuthModal.tsx';
import { AdminLoginModal } from './components/AdminLoginModal.tsx';
import { PartnerAuthModal } from './components/PartnerAuthModal.tsx';
import { OperatorAuthModal } from './components/OperatorAuthModal.tsx';
import { BuyerAuthModal } from './components/BuyerAuthModal.tsx';
import { TierUpgradeModal } from './components/TierUpgradeModal.tsx';
import { HowToOperateChart } from './components/HowToOperateChart.tsx';
import {
  Tractor,
  ShieldCheck,
  Smartphone,
  ArrowRight,
  WifiOff,
  Award,
  CheckCircle2,
  Building2,
  UserCheck,
  Wheat,
  Sprout,
} from 'lucide-react';

import { LanguageProvider, useLanguage } from './context/LanguageContext.tsx';
import { FirebaseProvider, useFirebaseSync } from './context/FirebaseContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LanguageToggle } from './components/LanguageToggle.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { SupportWidget } from './components/SupportWidget.tsx';
import { AiKisanAssistantModal } from './components/AiKisanAssistantModal.tsx';
import { MachineryVisual } from './components/MachineryVisual.tsx';
import { LegalModal, LegalTab } from './components/LegalModal.tsx';
import {
  savePartnerProfileForLogin,
  saveOperatorProfileForLogin,
} from './utils/savedAccounts.ts';

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <FirebaseProvider>
          <AppContent />
        </FirebaseProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}

function AppContent() {
  const { t, language } = useLanguage();
  const { syncFleetToCloud } = useFirebaseSync();

  const [currentPortal, setCurrentPortal] = useState<
    'customer' | 'partner' | 'operator' | 'fairprice' | 'admin'
  >('customer');
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [activePartner, setActivePartner] = useState<PartnerOwner | null>(null);
  const [activeOperator, setActiveOperator] = useState<PartnerOperator | null>(null);
  const [activeBuyer, setActiveBuyer] = useState<CropBuyer | null>(null);
  const [customerBookings, setCustomerBookings] = useState<Booking[]>([]);
  const [tiers, setTiers] = useState<TierConfig[]>(INITIAL_TIERS);
  const [services, setServices] = useState<ServiceDefinition[]>(INITIAL_SERVICES);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAdminLoginModalOpen, setIsAdminLoginModalOpen] = useState(false);
  const [isPartnerAuthOpen, setIsPartnerAuthOpen] = useState(false);
  const [isOperatorAuthOpen, setIsOperatorAuthOpen] = useState(false);
  const [isBuyerAuthOpen, setIsBuyerAuthOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | undefined>(undefined);
  const [legalModal, setLegalModal] = useState<{ isOpen: boolean; tab: LegalTab }>({
    isOpen: false,
    tab: 'privacy',
  });
  const [fairPriceInitialTab, setFairPriceInitialTab] = useState<
    'marketplace' | 'sell' | 'buyer'
  >('marketplace');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const [tierCelebration, setTierCelebration] = useState<{
    isOpen: boolean;
    customer: Customer | null;
    oldTier?: MembershipTier;
    newTier: MembershipTier;
    rewardUnlocked?: string;
  }>({
    isOpen: false,
    customer: null,
    newTier: 'Silver',
  });

  const loadInitialData = async () => {
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const customerToken = localStorage.getItem('krishnova_customer_token') || '';
      const partnerToken = localStorage.getItem('krishnova_partner_token') || '';
      const operatorToken = localStorage.getItem('krishnova_operator_token') || '';
      const buyerToken = localStorage.getItem('krishnova_buyer_token') || '';

      const [tiersRes, srvRes, adminSessRes, custSessRes, partnerSessRes, opSessRes, buyerSessRes] =
        await Promise.all([
          fetch('/api/tiers'),
          fetch('/api/services'),
          adminToken
            ? fetch('/api/auth/session', { headers: { Authorization: `Bearer ${adminToken}` } })
            : Promise.resolve(null),
          customerToken
            ? fetch('/api/auth/session', { headers: { Authorization: `Bearer ${customerToken}` } })
            : Promise.resolve(null),
          partnerToken
            ? fetch('/api/auth/session', { headers: { Authorization: `Bearer ${partnerToken}` } })
            : Promise.resolve(null),
          operatorToken
            ? fetch('/api/auth/session', { headers: { Authorization: `Bearer ${operatorToken}` } })
            : Promise.resolve(null),
          buyerToken
            ? fetch('/api/auth/session', { headers: { Authorization: `Bearer ${buyerToken}` } })
            : Promise.resolve(null),
        ]);

      const tiersData = await tiersRes.json();
      const srvData = await srvRes.json();

      if (tiersData.success) {
        setTiers(tiersData.tiers);
        try {
          localStorage.setItem('krishnova_cached_tiers', JSON.stringify(tiersData.tiers));
        } catch {}
      }

      if (srvData.success && Array.isArray(srvData.services)) {
        setServices(srvData.services);
        try {
          localStorage.setItem('krishnova_cached_services', JSON.stringify(srvData.services));
        } catch {}
      }

      if (adminSessRes) {
        const adminSession = await adminSessRes.json();
        if (adminSession.success && adminSession.role === 'admin') {
          setIsAdminLoggedIn(true);
        } else {
          localStorage.removeItem('krishnova_admin_token');
          setIsAdminLoggedIn(false);
        }
      }

      if (custSessRes) {
        const custSession = await custSessRes.json();
        if (custSession.success && custSession.role === 'customer' && custSession.customer) {
          setActiveCustomer(custSession.customer);
          try {
            localStorage.setItem('krishnova_cached_active_customer', JSON.stringify(custSession.customer));
          } catch {}
        } else {
          localStorage.removeItem('krishnova_customer_token');
          localStorage.removeItem('krishnova_cached_active_customer');
          setActiveCustomer(null);
        }
      } else {
        setActiveCustomer(null);
      }

      if (partnerSessRes) {
        const partnerSession = await partnerSessRes.json();
        if (partnerSession.success && partnerSession.role === 'partner' && partnerSession.partner) {
          setActivePartner(partnerSession.partner);
        } else {
          localStorage.removeItem('krishnova_partner_token');
          setActivePartner(null);
        }
      }

      if (opSessRes) {
        const opSession = await opSessRes.json();
        if (opSession.success && opSession.role === 'operator' && opSession.operator) {
          setActiveOperator(opSession.operator);
        } else {
          localStorage.removeItem('krishnova_operator_token');
          setActiveOperator(null);
        }
      }

      if (buyerSessRes) {
        const buyerSession = await buyerSessRes.json();
        if (buyerSession.success && buyerSession.role === 'buyer' && buyerSession.buyer) {
          setActiveBuyer(buyerSession.buyer);
        } else {
          localStorage.removeItem('krishnova_buyer_token');
          setActiveBuyer(null);
        }
      }
    } catch {
      try {
        const cachedTiersStr = localStorage.getItem('krishnova_cached_tiers');
        if (cachedTiersStr) setTiers(JSON.parse(cachedTiersStr));

        const cachedSrvStr = localStorage.getItem('krishnova_cached_services');
        if (cachedSrvStr) setServices(JSON.parse(cachedSrvStr));

        const customerToken = localStorage.getItem('krishnova_customer_token');
        const cachedActiveCust = localStorage.getItem('krishnova_cached_active_customer');
        if (customerToken && cachedActiveCust) {
          setActiveCustomer(JSON.parse(cachedActiveCust));
        }
      } catch (cacheErr) {
        console.error('Offline cache load error:', cacheErr);
      }
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const fetchCustomerBookings = async (customerId: string) => {
    try {
      const customerToken = localStorage.getItem('krishnova_customer_token') || '';
      const res = await fetch(`/api/bookings?customerId=${encodeURIComponent(customerId)}`, {
        headers: customerToken ? { Authorization: `Bearer ${customerToken}` } : {},
      });
      const data = await res.json();
      if (data.success) {
        setCustomerBookings(data.bookings);
        try {
          localStorage.setItem(
            `krishnova_cached_bookings_${customerId}`,
            JSON.stringify(data.bookings)
          );
        } catch {}
      }
    } catch {
      try {
        const cached = localStorage.getItem(`krishnova_cached_bookings_${customerId}`);
        if (cached) setCustomerBookings(JSON.parse(cached));
      } catch {}
    }
  };

  useEffect(() => {
    if (activeCustomer) {
      fetchCustomerBookings(activeCustomer.id);
    }
  }, [activeCustomer?.id]);

  const handleRefreshAll = async () => {
    await loadInitialData();
    if (activeCustomer) {
      await fetchCustomerBookings(activeCustomer.id);
    }
  };

  const handleOpenAdminPortal = () => {
    if (isAdminLoggedIn) {
      setCurrentPortal('admin');
    } else {
      setIsAdminLoginModalOpen(true);
    }
  };

  const handleOpenPartnerPortal = () => {
    if (activePartner) {
      setCurrentPortal('partner');
    } else {
      setIsPartnerAuthOpen(true);
    }
  };

  const handleOpenOperatorPortal = () => {
    if (activeOperator) {
      setCurrentPortal('operator');
    } else {
      setIsOperatorAuthOpen(true);
    }
  };

  const handleOpenFairPricePortal = (tab: 'marketplace' | 'sell' | 'buyer' = 'marketplace') => {
    setFairPriceInitialTab(tab);
    setCurrentPortal('fairprice');
  };

  const handleAdminAuthenticated = (sessionToken?: string) => {
    if (sessionToken) {
      localStorage.setItem('krishnova_admin_token', sessionToken);
    }
    setIsAdminLoggedIn(true);
    setCurrentPortal('admin');
  };

  const handleTierPromoted = (
    promotedCust: Customer,
    oldTier: MembershipTier,
    newTier: MembershipTier,
    reward?: string
  ) => {
    setActiveCustomer(promotedCust);
    setTierCelebration({
      isOpen: true,
      customer: promotedCust,
      oldTier,
      newTier,
      rewardUnlocked: reward,
    });
  };

  const supportPrefill =
    currentPortal === 'partner' && activePartner
      ? { name: activePartner.fullName, mobile: activePartner.mobile }
      : currentPortal === 'operator' && activeOperator
        ? { name: activeOperator.name, mobile: activeOperator.phone }
        : currentPortal === 'fairprice' && activeBuyer
          ? { name: activeBuyer.fullName, mobile: activeBuyer.mobile }
          : currentPortal === 'fairprice' && activeCustomer
            ? { name: activeCustomer.fullName, mobile: activeCustomer.mobile }
            : activeCustomer
              ? { name: activeCustomer.fullName, mobile: activeCustomer.mobile }
              : activePartner
                ? { name: activePartner.fullName, mobile: activePartner.mobile }
                : activeOperator
                  ? { name: activeOperator.name, mobile: activeOperator.phone }
                  : activeBuyer
                    ? { name: activeBuyer.fullName, mobile: activeBuyer.mobile }
                    : { name: '', mobile: '' };

  return (
    <div className="min-h-screen neu-surface font-['Plus_Jakarta_Sans']">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* PORTAL VIEW ROUTER — ZERO DOUBLE STICKY HEADERS */}
      {currentPortal === 'admin' && isAdminLoggedIn ? (
        <AdminDashboard
          onLogout={() => {
            const adminToken = localStorage.getItem('krishnova_admin_token');
            if (adminToken) {
              fetch('/api/auth/logout', {
                method: 'POST',
                headers: { Authorization: `Bearer ${adminToken}` },
              }).catch(() => {});
            }
            localStorage.removeItem('krishnova_admin_token');
            setIsAdminLoggedIn(false);
            setCurrentPortal('customer');
          }}
          onRefreshData={handleRefreshAll}
          onSwitchToCustomer={() => setCurrentPortal('customer')}
          tiers={tiers}
          onTierPromoted={handleTierPromoted}
        />
      ) : currentPortal === 'partner' && activePartner ? (
        <PartnerApp
          partner={activePartner}
          services={services}
          onPartnerUpdate={(updated) => setActivePartner(updated)}
          onSwitchHome={() => setCurrentPortal('customer')}
          onLogout={() => {
            const partnerToken = localStorage.getItem('krishnova_partner_token');
            if (partnerToken) {
              fetch('/api/auth/logout', {
                method: 'POST',
                headers: { Authorization: `Bearer ${partnerToken}` },
              }).catch(() => {});
            }
            localStorage.removeItem('krishnova_partner_token');
            setActivePartner(null);
            setCurrentPortal('customer');
          }}
        />
      ) : currentPortal === 'operator' && activeOperator ? (
        <OperatorApp
          operator={activeOperator}
          onOperatorUpdate={(updated) => setActiveOperator(updated)}
          onSwitchHome={() => setCurrentPortal('customer')}
          onLogout={() => {
            const opToken = localStorage.getItem('krishnova_operator_token');
            if (opToken) {
              fetch('/api/auth/logout', {
                method: 'POST',
                headers: { Authorization: `Bearer ${opToken}` },
              }).catch(() => {});
            }
            localStorage.removeItem('krishnova_operator_token');
            setActiveOperator(null);
            setCurrentPortal('customer');
          }}
        />
      ) : currentPortal === 'fairprice' ? (
        <FairPriceApp
          customer={activeCustomer}
          buyer={activeBuyer}
          initialTab={fairPriceInitialTab}
          onOpenFarmerAuth={() => setIsAuthModalOpen(true)}
          onOpenBuyerAuth={() => setIsBuyerAuthOpen(true)}
          onBuyerLogout={() => {
            const buyerToken = localStorage.getItem('krishnova_buyer_token');
            if (buyerToken) {
              fetch('/api/auth/logout', {
                method: 'POST',
                headers: { Authorization: `Bearer ${buyerToken}` },
              }).catch(() => {});
            }
            localStorage.removeItem('krishnova_buyer_token');
            setActiveBuyer(null);
          }}
          onSwitchHome={() => setCurrentPortal('customer')}
          onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
        />
      ) : activeCustomer ? (
        <CustomerApp
          customer={activeCustomer}
          bookings={customerBookings}
          tiers={tiers}
          onRefreshData={handleRefreshAll}
          onLogout={() => {
            const customerToken = localStorage.getItem('krishnova_customer_token');
            if (customerToken) {
              fetch('/api/auth/logout', {
                method: 'POST',
                headers: { Authorization: `Bearer ${customerToken}` },
              }).catch(() => {});
            }
            localStorage.removeItem('krishnova_customer_token');
            localStorage.removeItem('krishnova_cached_active_customer');
            localStorage.removeItem('krishnova_active_customer_id');
            setActiveCustomer(null);
          }}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onOpenAdminPortal={isAdminLoggedIn ? handleOpenAdminPortal : undefined}
          onOpenFairPrice={(tab) => handleOpenFairPricePortal(tab || 'sell')}
          onOpenAiAssistant={() => {
            setAiInitialPrompt(undefined);
            setIsAiAssistantOpen(true);
          }}
          isAdminLoggedIn={isAdminLoggedIn}
        />
      ) : (
        /* CLEAN GLASSMORPHIC & NEUMORPHIC LANDING SCREEN */
        <div className="min-h-screen neu-surface flex flex-col">
          {/* Unified Glass Top Bar */}
          <header className="sticky top-0 z-40 glass-header text-white pt-safe shadow-lg">
            <div className="max-w-6xl mx-auto px-3 sm:px-5 h-14 sm:h-16 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-0.5 border border-emerald-400/50 flex items-center justify-center shrink-0">
                  <img
                    src="/src/assets/images/krishnova_logo_1797645069839.jpg"
                    alt="KrishNova Official Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain rounded-lg"
                  />
                </div>
                <div className="min-w-0">
                  <span className="font-extrabold text-base sm:text-lg tracking-tight block leading-none truncate">
                    Krish<span className="text-emerald-300">Nova</span>
                  </span>
                  <span className="text-[10px] text-emerald-100/80 hidden sm:block mt-0.5 truncate">
                    {t('brand.tagline')}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <PWAInstallButton compact={true} />
                <LanguageToggle theme="dark" className="border-white/20 bg-slate-950/40" />

                <button
                  type="button"
                  onClick={() => {
                    setAiInitialPrompt(undefined);
                    setIsAiAssistantOpen(true);
                  }}
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-teal-400/20 hover:bg-teal-400/30 border border-teal-300/40 text-teal-100 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  title={language === 'hi' ? 'AI किसान सहायक' : 'AI Kisan Assistant'}
                >
                  <Sprout className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden md:inline">
                    {language === 'hi' ? 'AI सहायक' : 'AI Kisan'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenFairPricePortal('marketplace')}
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/35 text-amber-200 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Wheat className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{language === 'hi' ? 'उचित मूल्य मंडी' : 'Fair Price'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenPartnerPortal}
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-300/30 text-emerald-200 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{language === 'hi' ? 'पार्टनर' : 'Partner'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenOperatorPortal}
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-300/30 text-sky-200 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{language === 'hi' ? 'ऑपरेटर' : 'Operator'}</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Landing Body */}
          <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-5 py-6 sm:py-10 space-y-8 pb-safe">
            {/* Hero Section with Glassmorphism + Tactile Neumorphism */}
            <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 p-6 sm:p-10 text-white shadow-2xl border border-emerald-700/50">
              <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-400/20 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-amber-400/15 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-bold text-emerald-200">
                    <Tractor className="w-3.5 h-3.5 text-amber-300" />
                    <span>Innovation That Grows With Farmers.</span>
                  </div>

                  <h1 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
                    Transforming Agriculture through Technology
                  </h1>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs sm:text-sm text-emerald-100/95 max-w-xl leading-relaxed font-semibold">
                    <div>🚜 Smart Machinery Rentals</div>
                    <div>🌾 Digital Farmer Marketplace</div>
                    <div>🤖 AI-Powered Farming Solutions</div>
                    <div>🇮🇳 Building a Smarter Agricultural Future</div>
                  </div>

                  <div className="flex flex-wrap items-stretch sm:items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(true)}
                      className="min-h-[50px] px-5 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-black text-sm shadow-xl shadow-amber-500/20 flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Smartphone className="w-5 h-5" />
                      <span>
                        {language === 'hi'
                          ? 'किसान लॉगिन / पंजीकरण'
                          : 'Farmer Login / Register'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAiInitialPrompt(undefined);
                        setIsAiAssistantOpen(true);
                      }}
                      className="min-h-[50px] px-4 py-3 rounded-2xl bg-teal-500/25 hover:bg-teal-500/35 backdrop-blur-md border border-teal-300/40 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Sprout className="w-4 h-4 text-amber-300" />
                      <span>
                        {language === 'hi' ? 'AI किसान सहायक' : 'AI Kisan Assistant'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenFairPricePortal('marketplace')}
                      className="min-h-[50px] px-4 py-3 rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 backdrop-blur-md border border-amber-300/35 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Wheat className="w-4 h-4 text-amber-300" />
                      <span>{language === 'hi' ? 'उचित मूल्य मंडी (फसल बेचें)' : 'Fair Price Crop Sale'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenPartnerPortal}
                      className="min-h-[50px] px-4 py-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 backdrop-blur-md border border-emerald-300/35 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Building2 className="w-4 h-4 text-emerald-300" />
                      <span>{language === 'hi' ? 'पार्टनर ऐप (मशीन मालिक)' : 'Partner App'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenOperatorPortal}
                      className="min-h-[50px] px-4 py-3 rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 backdrop-blur-md border border-sky-300/35 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 text-sky-300" />
                      <span>{language === 'hi' ? 'ऑपरेटर ऐप (ड्राइवर)' : 'Operator App'}</span>
                    </button>
                  </div>
                </div>

                {/* Right Glass Preview Card */}
                <div className="lg:col-span-5 glass-dark rounded-3xl p-5 space-y-3 border border-white/15">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                      {language === 'hi' ? 'प्रमुख सुविधाएं' : 'Platform Highlights'}
                    </span>
                    <Award className="w-5 h-5 text-amber-400" />
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span className="text-slate-100">
                        {language === 'hi'
                          ? 'पहले मोबाइल OTP सत्यापन, फिर नया पंजीकरण व QR पास'
                          : 'OTP verification first, followed by new farmer registration'}
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span className="text-slate-100">
                        {language === 'hi'
                          ? 'मानक और अपनी तय कस्टम दर पर बुकिंग'
                          : 'Transparent standard & custom negotiated rates'}
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span className="text-slate-100">
                        {language === 'hi'
                          ? 'Android, iPhone और डेस्कटॉप पर ऑफ़लाइन सपोर्ट'
                          : 'Works smoothly on Desktop, Android & iPhone (Offline PWA)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 pt-2 text-[11px] text-amber-300 font-semibold">
                      <WifiOff className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {language === 'hi'
                          ? 'बिना इंटरनेट के भी पास व रसीद उपलब्ध'
                          : 'Saved passes & receipts work without internet'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* INTERACTIVE "HOW TO OPERATE" FLOWCHART & TIER CHART */}
            <HowToOperateChart
              tiers={tiers}
              theme="light"
              onStartAction={() => setIsAuthModalOpen(true)}
              actionLabel={
                language === 'hi' ? 'किसान लॉगिन शुरू करें' : 'Start Farmer Login'
              }
            />

            {/* SERVICES & RATES PREVIEW */}
            <section className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                    {language === 'hi'
                      ? 'उपलब्ध कृषि यंत्र सेवाएं व दरें'
                      : 'Agricultural Services & Rates'}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {language === 'hi'
                      ? 'सदस्यता श्रेणी के अनुसार 5% से 20% तक अतिरिक्त छूट'
                      : 'Extra 5% to 20% automatic member savings on every booking'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  className="min-h-[40px] px-4 py-2 rounded-2xl neu-btn text-emerald-800 font-bold text-xs cursor-pointer"
                >
                  {language === 'hi' ? 'बुक करें' : 'Book Now'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {services.slice(0, 12).map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => setIsAuthModalOpen(true)}
                    className="group text-left neu-card rounded-3xl p-3.5 sm:p-4 flex flex-col justify-between gap-3 cursor-pointer hover:-translate-y-0.5 transition"
                  >
                    <div className="space-y-3">
                      <MachineryVisual
                        serviceId={srv.id}
                        title={srv.title}
                        imageUrl={srv.imageUrl}
                        alt={language === 'hi' ? srv.titleHindi || srv.title : srv.title}
                        className="aspect-[4/3] w-full rounded-2xl"
                        priceText={`₹${srv.ratePerUnit.toLocaleString('en-IN')}/${
                          language === 'hi' ? srv.unitHindi : srv.unit
                        }`}
                      />
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900 leading-snug">
                          {language === 'hi' ? srv.titleHindi || srv.title : srv.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                          {language === 'hi'
                            ? srv.descriptionHindi || srv.description
                            : srv.description}
                        </p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-300/60 flex items-center justify-between text-xs font-extrabold text-emerald-800">
                      <span>{language === 'hi' ? 'बुक करने के लिए टैप करें' : 'Tap to Book'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Legal Footer */}
            <footer className="mt-6 pt-5 pb-6 border-t border-slate-300/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="font-semibold">
                  © {new Date().getFullYear()} KrishNova •{' '}
                  {language === 'hi'
                    ? 'किसानों के साथ बढ़ने वाला नवाचार'
                    : 'Innovation That Grows With Farmers.'}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setLegalModal({ isOpen: true, tab: 'privacy' })}
                  className="font-bold text-emerald-800 hover:underline cursor-pointer"
                >
                  {language === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}
                </button>
                <span className="text-slate-400">•</span>
                <button
                  type="button"
                  onClick={() => setLegalModal({ isOpen: true, tab: 'terms' })}
                  className="font-bold text-emerald-800 hover:underline cursor-pointer"
                >
                  {language === 'hi' ? 'नियम व शर्तें' : 'Terms & Conditions'}
                </button>
              </div>
            </footer>
          </main>
        </div>
      )}

      {/* CUSTOMER AUTH & OTP MODAL */}
      <CustomerAuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={(cust, sessionToken) => {
          if (sessionToken) {
            localStorage.setItem('krishnova_customer_token', sessionToken);
          }
          localStorage.setItem('krishnova_cached_active_customer', JSON.stringify(cust));
          setActiveCustomer(cust);
          setCurrentPortal('customer');
        }}
        onAdminLoginSuccess={handleAdminAuthenticated}
      />

      {/* ADMIN SECURE LOGIN MODAL */}
      <AdminLoginModal
        isOpen={isAdminLoginModalOpen}
        onClose={() => setIsAdminLoginModalOpen(false)}
        onAdminLoginSuccess={handleAdminAuthenticated}
      />

      {/* PARTNER AUTH & KYC REGISTRATION MODAL */}
      <PartnerAuthModal
        isOpen={isPartnerAuthOpen}
        onClose={() => setIsPartnerAuthOpen(false)}
        onAuthSuccess={(partner, sessionToken) => {
          localStorage.setItem('krishnova_partner_token', sessionToken);
          savePartnerProfileForLogin(partner);
          syncFleetToCloud(sessionToken).catch(() => {});
          setActivePartner(partner);
          setCurrentPortal('partner');
        }}
        onAdminLoginSuccess={handleAdminAuthenticated}
      />

      {/* OPERATOR GMAIL + PASSWORD LOGIN MODAL */}
      <OperatorAuthModal
        isOpen={isOperatorAuthOpen}
        onClose={() => setIsOperatorAuthOpen(false)}
        onAuthSuccess={(operator, sessionToken) => {
          localStorage.setItem('krishnova_operator_token', sessionToken);
          saveOperatorProfileForLogin(operator);
          setActiveOperator(operator);
          setCurrentPortal('operator');
        }}
        onAdminLoginSuccess={handleAdminAuthenticated}
      />

      {/* FAIR PRICE BUYER / MILL KYC & LOGIN MODAL */}
      <BuyerAuthModal
        isOpen={isBuyerAuthOpen}
        onClose={() => setIsBuyerAuthOpen(false)}
        onAuthSuccess={(buyer, sessionToken) => {
          localStorage.setItem('krishnova_buyer_token', sessionToken);
          setActiveBuyer(buyer);
          setFairPriceInitialTab('marketplace');
          setCurrentPortal('fairprice');
        }}
        onAdminLoginSuccess={handleAdminAuthenticated}
      />

      {/* TIER UPGRADE CELEBRATION MODAL */}
      {tierCelebration.customer && (
        <TierUpgradeModal
          isOpen={tierCelebration.isOpen}
          onClose={() => setTierCelebration({ ...tierCelebration, isOpen: false })}
          oldTier={tierCelebration.oldTier}
          newTier={tierCelebration.newTier}
          customerName={tierCelebration.customer.fullName}
          membershipId={tierCelebration.customer.membershipId}
          village={tierCelebration.customer.village}
          district={tierCelebration.customer.district}
          rewardUnlocked={tierCelebration.rewardUnlocked}
          totalVerifiedJobs={tierCelebration.customer.completedServicesCount}
        />
      )}

      <OfflineIndicator />
      <SupportWidget
        prefillName={supportPrefill.name}
        prefillMobile={supportPrefill.mobile}
      />
      <AiKisanAssistantModal
        isOpen={isAiAssistantOpen}
        onClose={() => {
          setIsAiAssistantOpen(false);
          setAiInitialPrompt(undefined);
        }}
        customer={activeCustomer}
        initialPrompt={aiInitialPrompt}
        onOpenBookMachine={() => {
          if (activeCustomer) {
            setCurrentPortal('customer');
          } else {
            setIsAuthModalOpen(true);
          }
        }}
        onOpenFairPrice={() => handleOpenFairPricePortal('marketplace')}
      />
      <LegalModal
        isOpen={legalModal.isOpen}
        initialTab={legalModal.tab}
        onClose={() => setLegalModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
