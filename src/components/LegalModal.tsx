import React, { useState } from 'react';
import { X, ShieldCheck, FileText, Lock, Scale, MapPin, Camera, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';

export type LegalTab = 'privacy' | 'terms';

interface LegalModalProps {
  isOpen: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  isOpen,
  initialTab = 'privacy',
  onClose,
}) => {
  const { language } = useLanguage();
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const isHi = language === 'hi';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isHi ? 'गोपनीयता नीति और नियम व शर्तें' : 'Privacy Policy and Terms & Conditions'}
    >
      <div className="relative w-full max-w-3xl max-h-[88vh] bg-slate-900 text-slate-100 rounded-3xl border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              {activeTab === 'privacy' ? (
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              ) : (
                <FileText className="w-5 h-5 text-amber-400" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-extrabold text-base sm:text-lg leading-tight truncate">
                {isHi ? 'KrishNova कानूनी जानकारी' : 'KrishNova Legal Center'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {isHi
                  ? 'अंतिम अद्यतन: दिसंबर 2026 • Innovation That Grows With Farmers.'
                  : 'Last updated: December 2026 • Innovation That Grows With Farmers.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 transition cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-800 flex gap-2 bg-slate-900">
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{isHi ? 'गोपनीयता नीति (Privacy Policy)' : 'Privacy Policy'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'terms'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>{isHi ? 'नियम व शर्तें (Terms)' : 'Terms & Conditions'}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 text-xs sm:text-sm text-slate-300 leading-relaxed">
          {activeTab === 'privacy' ? (
            <>
              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {isHi ? '1. हम कौन-सी जानकारी एकत्र करते हैं' : '1. Information We Collect'}
                </h3>
                <p>
                  {isHi
                    ? 'KrishNova केवल सेवाएं प्रदान करने के लिए आवश्यक जानकारी एकत्र करता है:'
                    : 'KrishNova collects only the information necessary to deliver agricultural machinery rentals, loyalty memberships, fair-price crop trading, and AI farming assistance:'}
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-300/90">
                  <li>
                    {isHi
                      ? 'किसान, पार्टनर, ऑपरेटर और खरीदार की प्रोफ़ाइल: नाम, मोबाइल नंबर (OTP सत्यापन हेतु), ईमेल, गांव, जिला, राज्य और पता।'
                      : 'Account profiles for farmers, partners, operators, and buyers: name, mobile number (for OTP sign-in), email, village, district, state, and farm address.'}
                  </li>
                  <li>
                    {isHi
                      ? 'बुकिंग, सदस्यता श्रेणी और लेनदेन इतिहास: चुनी गई मशीन, क्षेत्रफल/इकाई (एकड़, बीघा, कट्ठा, घंटा, ट्रिप, वजन), लागू छूट और सत्यापित कार्य विवरण।'
                      : 'Booking, loyalty tier, and verification history: selected machine, billing units (acre, hour, trip, bigha, katha, weight), applied discounts, and verified completion records.'}
                  </li>
                  <li>
                    {isHi
                      ? 'मशीन और फसल फोटो (जब आप स्वयं अपलोड या कैमरे से कैप्चर करते हैं)।'
                      : 'Equipment and crop photos voluntarily uploaded or captured by you for listings and verification.'}
                  </li>
                  <li>
                    {isHi
                      ? 'AI किसान सहायक प्रश्न और अपलोड की गई फसल पत्तियों की फोटो।'
                      : 'Questions and optional crop images submitted to the AI Farming Assistant.'}
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-400" />
                  <span>{isHi ? '2. लोकेशन व कैमरा उपयोग' : '2. Location & Camera Permissions'}</span>
                </h3>
                <p>
                  {isHi
                    ? 'GPS लोकेशन केवल तब साझा की जाती है जब आप खेत का पिन सेट करते हैं, मशीन की भौगोलिक लोकेशन साझा करते हैं, या ऑपरेटर सक्रिय बुकिंग के दौरान लाइव ट्रैकिंग चालू करता है। कैमरा केवल प्रोफ़ाइल, मशीन या फसल की फोटो कैप्चर करने के लिए उपयोग होता है।'
                    : 'GPS location is accessed only when you pin a farm field, share a machine’s operating location, or when an assigned operator enables live tracking during an active booking. Camera access is used strictly when you capture a profile, equipment, or crop photo.'}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-400" />
                  <span>{isHi ? '3. डेटा सुरक्षा और गोपनीयता' : '3. Data Protection & Security'}</span>
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-slate-300/90">
                  <li>
                    {isHi
                      ? 'सभी पासवर्ड सुरक्षित क्रिप्टोग्राफिक हैशिंग (scrypt + salt) से सुरक्षित रखे जाते हैं।'
                      : 'All account passwords are stored as salted cryptographic hashes (scrypt) — never as readable plaintext.'}
                  </li>
                  <li>
                    {isHi
                      ? 'किसानों के मोबाइल नंबर सार्वजनिक फसल सूची में छिपाए जाते हैं और केवल KrishNova द्वारा सत्यापित खरीदारों, एडमिन या स्वयं किसान को ही दिखते हैं।'
                      : 'Farmer phone numbers are masked on public crop listings and revealed only to KrishNova-verified buyers, admins, or the farmer themselves.'}
                  </li>
                  <li>
                    {isHi
                      ? 'API कुंजियां और निजी क्रेडेंशियल केवल सर्वर वातावरण में सुरक्षित रखे जाते हैं।'
                      : 'Private API keys and integration credentials are kept strictly server-side.'}
                  </li>
                  <li>
                    {isHi
                      ? 'हम आपका व्यक्तिगत डेटा किसी तीसरे पक्ष को बेचते नहीं हैं।'
                      : 'We never sell your personal data to third-party advertisers or data brokers.'}
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  <Camera className="w-4 h-4 text-emerald-400" />
                  <span>{isHi ? '4. आपके अधिकार व डेटा हटाना' : '4. Your Rights & Data Deletion'}</span>
                </h3>
                <p>
                  {isHi
                    ? 'आप किसी भी समय अपनी प्रोफ़ाइल अपडेट कर सकते हैं, लाइव लोकेशन शेयरिंग बंद कर सकते हैं, या सहायता केंद्र के माध्यम से अपने खाते व व्यक्तिगत डेटा को हटाने का अनुरोध कर सकते हैं।'
                    : 'You may update your profile details, turn off live location sharing at any time, or request export or deletion of your account and personal records through KrishNova Support.'}
                </p>
              </section>

              <section className="p-3.5 rounded-2xl bg-emerald-950/50 border border-emerald-500/30 text-emerald-100 text-xs">
                {isHi
                  ? 'संपर्क: गोपनीयता या डेटा सुरक्षा संबंधी प्रश्नों के लिए ऐप के "सहायता केंद्र" से संपर्क करें।'
                  : 'Contact: For privacy, access, or data deletion requests, reach out anytime via the in-app KrishNova Support widget.'}
              </section>
            </>
          ) : (
            <>
              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {isHi ? '1. सेवा की स्वीकृति' : '1. Acceptance of Terms'}
                </h3>
                <p>
                  {isHi
                    ? 'KrishNova वेबसाइट/ऐप का उपयोग करके आप इन नियमों व शर्तों और गोपनीयता नीति से सहमत होते हैं। यदि आप सहमत नहीं हैं, तो कृपया प्लेटफ़ॉर्म का उपयोग न करें।'
                    : 'By accessing or using KrishNova, you agree to be bound by these Terms & Conditions and our Privacy Policy. If you do not agree, please discontinue use of the platform.'}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {isHi ? '2. खाते, सत्यापन और भूमिकाएं' : '2. Accounts, Verification & Roles'}
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-slate-300/90">
                  <li>
                    {isHi
                      ? 'किसानों, पार्टनर मालिकों, ऑपरेटरों और खरीदारों को सटीक व वास्तविक जानकारी देनी होगी।'
                      : 'Farmers, machinery partners, operators, and crop buyers must provide accurate and truthful registration information.'}
                  </li>
                  <li>
                    {isHi
                      ? 'मशीन मालिक (पार्टनर) और फसल खरीदारों के खाते KrishNova एडमिन सत्यापन के बाद ही सक्रिय होते हैं।'
                      : 'Partner (machine owner) and crop buyer accounts unlock only after KrishNova Admin verification.'}
                  </li>
                  <li>
                    {isHi
                      ? 'आप अपने लॉगिन पासवर्ड और OTP की गोपनीयता बनाए रखने के लिए स्वयं जिम्मेदार हैं।'
                      : 'You are responsible for keeping your password and OTP codes confidential.'}
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {isHi ? '3. बुकिंग, दरें और भुगतान' : '3. Machinery Bookings, Rates & Payments'}
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-slate-300/90">
                  <li>
                    {isHi
                      ? 'अनुमानित बिल चयनित इकाई (एकड़, घंटा, ट्रिप, बीघा, कट्ठा या वजन) और मानक/स्वीकृत कस्टम दर के आधार पर तय होता है।'
                      : 'Estimated pricing is calculated from the selected billing unit (acre, hour, trip, bigha, katha, or weight) and standard or approved custom rates.'}
                  </li>
                  <li>
                    {isHi
                      ? 'अंतिम राशि खेत पर वास्तविक कार्य के सत्यापन के बाद निर्धारित होती है। फ़र्ज़ी बुकिंग, दुरुपयोग या धोखाधड़ी पाए जाने पर सदस्यता कार्ड एक्सेस निलंबित किया जा सकता है।'
                      : 'Final payable amounts are confirmed upon verified field completion. Fake bookings, abuse, or fraudulent claims may result in suspension of membership card access and account privileges.'}
                  </li>
                  <li>
                    {isHi
                      ? 'ऑनलाइन पेमेंट गेटवे जुड़ने पर सभी भुगतान सुरक्षित और सर्वर-सत्यापित ऑर्डर के माध्यम से संसाधित होंगे।'
                      : 'When online payments are enabled, transactions are processed through authorized payment gateways with server-side amount verification.'}
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {isHi ? '4. उचित मूल्य फसल मंडी' : '4. Fair Price Crop Marketplace'}
                </h3>
                <p>
                  {isHi
                    ? 'फसल लॉट केवल KrishNova समीक्षा के बाद दिखते हैं। खरीदार व किसान फसल की वास्तविक गुणवत्ता, नमी और तौल का सत्यापन स्वयं सौदे से पहले करें। KrishNova केवल एक डिजिटल संपर्क मंच के रूप में कार्य करता है।'
                    : 'Crop listings become visible after KrishNova review. Buyers and farmers are responsible for independently inspecting grain quality, moisture levels, weight, and final settlement terms prior to trade.'}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>{isHi ? '5. AI सलाह अस्वीकरण' : '5. AI Assistant Disclaimer'}</span>
                </h3>
                <p>
                  {isHi
                    ? 'AI किसान सहायक केवल सूचनात्मक और मार्गदर्शक सहायता प्रदान करता है। कीटनाशक, उर्वरक की मात्रा, कानूनी या वित्तीय निर्णय लेने से पहले स्थानीय कृषि विशेषज्ञ या सरकारी कृषि केंद्र से पुष्टि अवश्य करें।'
                    : 'The AI Farming Assistant provides informational guidance only. Always verify pesticide dosages, fertilizer recommendations, and legal/financial decisions with a qualified local agronomist or official agricultural extension office.'}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {isHi ? '6. लागू कानून व परिवर्तन' : '6. Governing Law & Updates'}
                </h3>
                <p>
                  {isHi
                    ? 'ये नियम भारत के लागू कानूनों के अधीन हैं। KrishNova आवश्यकतानुसार इन शर्तों को अपडेट कर सकता है; अद्यतन संस्करण इसी पृष्ठ पर प्रकाशित किया जाएगा।'
                    : 'These terms are governed by the laws of India. We may update these policies periodically, with the latest version published here.'}
                </p>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            © {new Date().getFullYear()} KrishNova
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
          >
            {isHi ? 'समझ गया / बंद करें' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
