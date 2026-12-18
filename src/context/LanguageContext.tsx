import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type Language = 'hi' | 'en';

export interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: string, fallback?: string) => string;
  getLocalized: <T extends Record<string, any>>(obj: T | undefined | null, field: string) => any;
}

// Comprehensive UI translations dictionary
export const TRANSLATIONS: Record<Language, Record<string, string>> = {
  hi: {
    // Brand & Header
    'brand.name': 'KhetMitra',
    'brand.tagline': 'हर किसान का साथी, हर सेवा में बचत।',
    'brand.official': 'आधिकारिक',
    'header.customerApp': '1. किसान ऐप',
    'header.admin': '2. एडमिन पोर्टल',
    'header.login': 'लॉगिन',
    'header.switchFarmer': 'बदलें / स्विच',
    'header.logout': 'लॉगआउट',
    'header.bookMachine': 'नई सेवा बुक करें',
    'header.langToggle': 'भाषा / Language',
    'header.quotaWarning': 'गूगल मैप्स डेमो कोटा पूरा हुआ।',

    // Customer App Tabs
    'tab.dashboard': 'पास व डैशबोर्ड',
    'tab.bookings': 'बुकिंग व ट्रैक्टर ट्रैकिंग',
    'tab.services': 'हमारी सेवाएं व कस्टम दरें',
    'tab.gifts': 'उपहार व रिवॉर्ड',
    'tab.profile': 'किसान प्रोफ़ाइल',

    // Dashboard & Membership Pass
    'dashboard.welcome': 'राम राम जी!',
    'dashboard.digitalPassTitle': 'डिजिटल किसान मित्र सदस्यता पास',
    'dashboard.flipToView': 'पास पलटने के लिए क्लिक करें',
    'dashboard.scanAtFarm': 'खेत पर ऑपरेटर को दिखाएं',
    'dashboard.currentTier': 'वर्तमान स्तर',
    'dashboard.verifiedBookings': 'सत्यापित सेवाएं',
    'dashboard.lifetimeSpend': 'कुल कृषि बचत व खर्च',
    'dashboard.nextTierGoal': 'अगले स्तर का लक्ष्य',
    'dashboard.tierBenefits': 'आपके विशेष सदस्य लाभ',
    'dashboard.activeCoupon': 'सक्रिय रिवॉर्ड',
    'dashboard.redeemNow': 'अभी भुनाएं',
    'dashboard.viewAll': 'सभी देखें',
    'dashboard.quickActions': 'त्वरित कार्य',
    'dashboard.liveFleetOnField': 'खेत पर कार्यरत मशीनरी',
    'dashboard.recentBookings': 'हालिया बुकिंग इतिहास',

    // Bookings View
    'bookings.title': 'कृषि उपकरण व सेवा बुकिंग',
    'bookings.subtitle': 'ट्रैक्टर, रोटावेटर, कल्टीवेटर व हार्वेस्टर का रीयल-टाइम शेड्यूल व ट्रैकिंग।',
    'bookings.newBookingBtn': '+ नई मशीनरी बुक करें',
    'bookings.filterAll': 'सभी बुकिंग',
    'bookings.filterActive': 'सक्रिय / प्रगति पर',
    'bookings.filterVerified': 'सत्यापित पूर्ण',
    'bookings.viewCalendar': 'कैलेंडर दृश्य',
    'bookings.viewList': 'सूची दृश्य',
    'bookings.viewMap': 'लाइव मैप ट्रैकिंग',
    'bookings.statusPending': 'लंबित (स्वीकृति बाकी)',
    'bookings.statusConfirmed': 'पुष्ट (ऑपरेटर आवंटित)',
    'bookings.statusInProgress': 'प्रगति पर (खेत पर चालू)',
    'bookings.statusVerified': 'सत्यापित व पूर्ण',
    'bookings.statusCancelled': 'रद्द',
    'bookings.trackMachine': 'ट्रैक्टर ट्रैक करें',
    'bookings.viewReceipt': 'डिजिटल रसीद देखें',
    'bookings.assignedOperator': 'आवंटित ऑपरेटर',
    'bookings.scheduledOn': 'निर्धारित तिथि व समय',
    'bookings.acresHours': 'क्षेत्रफल / समय',
    'bookings.estimatedAmount': 'अनुमानित बिल',
    'bookings.actualAmount': 'सत्यापित अंतिम राशि',
    'bookings.fuelUsed': 'डीजल खपत',
    'bookings.noBookings': 'कोई बुकिंग नहीं मिली। पहली मशीनरी बुक करने के लिए ऊपर बटन दबाएं।',

    // Services We Provide & Custom Price
    'services.title': 'हमारी कृषि यंत्र सेवाएं एवं कस्टम दर सूची',
    'services.subtitle': 'शक्तिशाली ट्रैक्टर, रोटावेटर, थ्रेशर, ट्रॉली व हार्वेस्टर सेवाएं — उचित व पारदर्शी कस्टम दरें।',
    'services.addServiceBtn': '+ नई सेवा व कस्टम दर जोड़ें',
    'services.customPriceLabel': 'कस्टम दर प्रति इकाई (₹)',
    'services.standardRate': 'मानक सरकारी/संस्था दर',
    'services.customRate': 'कस्टम तय दर',
    'services.bookWithCustomRate': 'इस सेवा को बुक करें',
    'services.featuredFleet': 'संबद्ध मशीनें व उपकरण',
    'services.minWork': 'न्यूनतम कार्य',

    // Gifts & Rewards
    'gifts.title': 'किसान लॉयल्टी रिवॉर्ड व उपहार कैटलॉग',
    'gifts.subtitle': 'हर बुकिंग पर बचत, टियर अपग्रेड होने पर आकर्षक कृषि उपहार।',
    'gifts.unlocked': 'आपके अनलॉक उपहार',
    'gifts.available': 'उपलब्ध रिवॉर्ड',
    'gifts.claimed': 'भुनाया जा चुका है',
    'gifts.redeem': 'कूपन भुनाएं',
    'gifts.worth': 'मूल्य',
    'gifts.howToEarn': 'रिवॉर्ड कैसे कमाएं?',

    // Profile
    'profile.title': 'किसान सदस्य प्रोफ़ाइल',
    'profile.personalDetails': 'व्यक्तिगत एवं कृषि विवरण',
    'profile.fullName': 'पूरा नाम',
    'profile.mobile': 'मोबाइल नंबर',
    'profile.membershipId': 'सदस्यता पहचान संख्या (ID)',
    'profile.village': 'गांव / ग्राम',
    'profile.district': 'जिला',
    'profile.state': 'राज्य',
    'profile.address': 'खेत व निवास का पूरा पता',
    'profile.edit': 'प्रोफ़ाइल बदलें / Edit',
    'profile.save': 'परिवर्तन सहेजें',
    'profile.cancel': 'रद्द करें',

    // Auth & Modals
    'auth.title': 'किसान लॉगिन एवं डिजिटल पंजीकरण',
    'auth.subtitle': 'अपने मोबाइल नंबर से 1-क्लिक ओटीपी लॉगिन करें।',
    'auth.mobileLabel': '10 अंकों का मोबाइल नंबर',
    'auth.enterMobile': '10 अंकों का मोबाइल नंबर दर्ज करें',
    'auth.sendOtp': 'ओटीपी भेजें (Send OTP)',
    'auth.enterOtp': '6-अंकों का ओटीपी पेस्ट करें',
    'auth.verifyOtp': 'ओटीपी सत्यापित करें व प्रवेश करें',
    'auth.newFarmer': 'नया किसान पंजीकरण (New Registration)',
    'auth.registerBtn': 'पंजीकरण पूरा करें व पास प्राप्त करें',

    // Admin Dashboard
    'admin.title': 'KhetMitra Operations',
    'admin.console': 'एडमिन कंसोल',
    'admin.subtitle': 'कृषि मशीनरी प्रबंधन, किसान सदस्यता एवं स्वचालित लॉयल्टी अपग्रेड',
    'admin.tabBookings': 'बुकिंग प्रबंधन',
    'admin.tabCustomers': 'पंजीकृत किसान',
    'admin.tabScanner': 'खेत QR स्कैनर',
    'admin.tabTiers': 'टियर नियम व छूट',
    'admin.tabGifts': 'लॉयल्टी उपहार',
    'admin.totalRevenue': 'कुल मशीनरी राजस्व',
    'admin.activeJobs': 'सक्रिय सेवाएं',
    'admin.verifiedJobs': 'सत्यापित पूर्ण सेवाएं',
    'admin.totalFarmers': 'कुल पंजीकृत किसान',
    'admin.verifyBtn': 'खेत सेवा सत्यापित करें',
    'admin.assignOperator': 'ऑपरेटर आवंटित करें',
  },
  en: {
    // Brand & Header
    'brand.name': 'KhetMitra',
    'brand.tagline': "Every Farmer's Partner, Savings on Every Service.",
    'brand.official': 'Official',
    'header.customerApp': '1. Customer App',
    'header.admin': '2. Admin Portal',
    'header.login': 'Login',
    'header.switchFarmer': 'Switch Farmer',
    'header.logout': 'Logout',
    'header.bookMachine': 'Book Machine Service',
    'header.langToggle': 'Language',
    'header.quotaWarning': 'Google Maps Platform quota reached.',

    // Customer App Tabs
    'tab.dashboard': 'Pass & Dashboard',
    'tab.bookings': 'Bookings & Machinery Tracking',
    'tab.services': 'Services We Provide & Custom Price',
    'tab.gifts': 'Rewards & Gifts',
    'tab.profile': 'Farmer Profile',

    // Dashboard & Membership Pass
    'dashboard.welcome': 'Welcome!',
    'dashboard.digitalPassTitle': 'Digital KhetMitra Membership Pass',
    'dashboard.flipToView': 'Click to flip membership card',
    'dashboard.scanAtFarm': 'Show QR code to field technician / operator',
    'dashboard.currentTier': 'Current Tier',
    'dashboard.verifiedBookings': 'Verified Services',
    'dashboard.lifetimeSpend': 'Total Agri Spend & Savings',
    'dashboard.nextTierGoal': 'Next Tier Milestone',
    'dashboard.tierBenefits': 'Your Exclusive Tier Benefits',
    'dashboard.activeCoupon': 'Active Tier Rewards',
    'dashboard.redeemNow': 'Redeem Now',
    'dashboard.viewAll': 'View All',
    'dashboard.quickActions': 'Quick Actions',
    'dashboard.liveFleetOnField': 'Live Fleet Working in Your Area',
    'dashboard.recentBookings': 'Recent Booking History',

    // Bookings View
    'bookings.title': 'Agricultural Equipment & Machinery Bookings',
    'bookings.subtitle': 'Real-time booking schedule and GPS tracking for Tractors, Rotavators & Harvesters.',
    'bookings.newBookingBtn': '+ Book New Machinery',
    'bookings.filterAll': 'All Bookings',
    'bookings.filterActive': 'Active / In-Progress',
    'bookings.filterVerified': 'Verified Completed',
    'bookings.viewCalendar': 'Calendar View',
    'bookings.viewList': 'List View',
    'bookings.viewMap': 'Live Map Tracking',
    'bookings.statusPending': 'Pending (Awaiting Dispatch)',
    'bookings.statusConfirmed': 'Confirmed (Operator Assigned)',
    'bookings.statusInProgress': 'In-Progress (Working on Field)',
    'bookings.statusVerified': 'Verified & Completed',
    'bookings.statusCancelled': 'Cancelled',
    'bookings.trackMachine': 'Track Tractor Live',
    'bookings.viewReceipt': 'View Digital Receipt',
    'bookings.assignedOperator': 'Assigned Operator',
    'bookings.scheduledOn': 'Scheduled Date & Slot',
    'bookings.acresHours': 'Area / Duration',
    'bookings.estimatedAmount': 'Estimated Bill',
    'bookings.actualAmount': 'Verified Final Amount',
    'bookings.fuelUsed': 'Diesel Consumed',
    'bookings.noBookings': 'No bookings found. Click above to book your first agricultural machine.',

    // Services We Provide & Custom Price
    'services.title': 'Farming Machinery Services & Custom Pricing',
    'services.subtitle': 'Heavy-duty tractors, tipping trolleys, rotavators & harvesters with transparent standard & custom negotiated rates.',
    'services.addServiceBtn': '+ Add New Service & Custom Price',
    'services.customPriceLabel': 'Custom Price per Unit (₹)',
    'services.standardRate': 'Standard Rate',
    'services.customRate': 'Custom Negotiated Rate',
    'services.bookWithCustomRate': 'Book This Service',
    'services.featuredFleet': 'Equipped Machinery & Fleet',
    'services.minWork': 'Min Order',

    // Gifts & Rewards
    'gifts.title': 'Farmer Loyalty Rewards & Gift Catalog',
    'gifts.subtitle': 'Save on every booking, unlock high-value farm rewards with each tier progression.',
    'gifts.unlocked': 'Your Unlocked Rewards',
    'gifts.available': 'Available Rewards',
    'gifts.claimed': 'Claimed / Redeemed',
    'gifts.redeem': 'Redeem Coupon',
    'gifts.worth': 'Worth',
    'gifts.howToEarn': 'How to Earn Rewards?',

    // Profile
    'profile.title': 'Farmer Member Profile',
    'profile.personalDetails': 'Personal & Farm Details',
    'profile.fullName': 'Full Name',
    'profile.mobile': 'Mobile Number',
    'profile.membershipId': 'Membership ID',
    'profile.village': 'Village',
    'profile.district': 'District',
    'profile.state': 'State',
    'profile.address': 'Full Farm & Residential Address',
    'profile.edit': 'Edit Profile',
    'profile.save': 'Save Changes',
    'profile.cancel': 'Cancel',

    // Auth & Modals
    'auth.title': 'Farmer Login & Digital Registration',
    'auth.subtitle': 'Sign in instantly with your 10-digit mobile number via OTP.',
    'auth.mobileLabel': '10-digit Mobile Number',
    'auth.enterMobile': 'Enter 10-digit mobile number',
    'auth.sendOtp': 'Send OTP',
    'auth.enterOtp': 'Paste 6-digit OTP',
    'auth.verifyOtp': 'Verify OTP & Enter',
    'auth.newFarmer': 'New Farmer Registration',
    'auth.registerBtn': 'Complete Registration & Get Pass',

    // Admin Dashboard
    'admin.title': 'KhetMitra Operations',
    'admin.console': 'Admin Console',
    'admin.subtitle': 'Agricultural fleet dispatch, farmer memberships, and automated loyalty tier upgrades.',
    'admin.tabBookings': 'Bookings Dispatch',
    'admin.tabCustomers': 'Registered Farmers',
    'admin.tabScanner': 'Field QR Scanner',
    'admin.tabTiers': 'Tier Perks & Criteria',
    'admin.tabGifts': 'Loyalty Rewards Catalog',
    'admin.totalRevenue': 'Total Fleet Spend',
    'admin.activeJobs': 'Active Dispatches',
    'admin.verifiedJobs': 'Verified Completed',
    'admin.totalFarmers': 'Total Registered Farmers',
    'admin.verifyBtn': 'Verify Field Work',
    'admin.assignOperator': 'Assign Operator',
  },
};

const LanguageContext = createContext<LanguageContextType>({
  language: 'hi',
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key: string, fallback?: string) => fallback || key,
  getLocalized: () => '',
});

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const stored = localStorage.getItem('khetmitra_lang');
      if (stored === 'en' || stored === 'hi') {
        return stored;
      }
    } catch {
      // fallback
    }
    return 'hi'; // Default to Hindi as per user request
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('khetmitra_lang', lang);
    } catch {
      // ignore
    }
  };

  const toggleLanguage = () => {
    const nextLang: Language = language === 'hi' ? 'en' : 'hi';
    setLanguage(nextLang);
  };

  const t = (key: string, fallback?: string): string => {
    const translation = TRANSLATIONS[language]?.[key];
    if (translation) return translation;
    const fallbackTranslation = TRANSLATIONS['hi']?.[key] || TRANSLATIONS['en']?.[key];
    return fallbackTranslation || fallback || key;
  };

  // Helper for objects that have bilingual properties (e.g. name / nameHindi, title / titleHindi, perks / perksHindi)
  const getLocalized = <T extends Record<string, any>>(obj: T | undefined | null, field: string): any => {
    if (!obj) return '';
    if (language === 'hi') {
      const hindiField = `${field}Hindi`;
      if (obj[hindiField] !== undefined && obj[hindiField] !== null && obj[hindiField] !== '') {
        return obj[hindiField];
      }
      return obj[field] ?? '';
    } else {
      if (obj[field] !== undefined && obj[field] !== null && obj[field] !== '') {
        return obj[field];
      }
      const hindiField = `${field}Hindi`;
      return obj[hindiField] ?? '';
    }
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t, getLocalized }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
