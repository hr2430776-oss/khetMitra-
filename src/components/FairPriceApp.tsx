import React, { useState, useEffect, useCallback } from 'react';
import {
  Customer,
  CropBuyer,
  CropListing,
  CropPurchaseInquiry,
  GovtMspRate,
  CropSaleChannel,
} from '../types.ts';
import { INITIAL_GOVT_MSP_RATES } from '../data/initialData.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { LanguageToggle } from './LanguageToggle.tsx';
import {
  Wheat,
  Upload,
  Camera,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  MapPin,
  Store,
  Landmark,
  Search,
  Home,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
  IndianRupee,
  ArrowRight,
  Sprout,
} from 'lucide-react';

interface FairPriceAppProps {
  customer: Customer | null;
  buyer: CropBuyer | null;
  onOpenFarmerAuth: () => void;
  onOpenBuyerAuth: () => void;
  onBuyerLogout: () => void;
  onSwitchHome: () => void;
  onOpenAiAssistant?: () => void;
  initialTab?: 'marketplace' | 'sell' | 'buyer';
}

// Client-side image compression via offscreen canvas so mobile camera photos stay fast & crisp
async function resizeCropPhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 960;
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
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const FairPriceApp: React.FC<FairPriceAppProps> = ({
  customer,
  buyer,
  onOpenFarmerAuth,
  onOpenBuyerAuth,
  onBuyerLogout,
  onSwitchHome,
  onOpenAiAssistant,
  initialTab = 'marketplace',
}) => {
  const { language } = useLanguage();
  const [activeTab, setActiveTab] = useState<'marketplace' | 'sell' | 'buyer'>(initialTab);

  const [mspRates, setMspRates] = useState<GovtMspRate[]>(INITIAL_GOVT_MSP_RATES);
  const [verifiedCrops, setVerifiedCrops] = useState<CropListing[]>([]);
  const [myCrops, setMyCrops] = useState<CropListing[]>([]);
  const [farmerInquiries, setFarmerInquiries] = useState<CropPurchaseInquiry[]>([]);
  const [buyerInquiries, setBuyerInquiries] = useState<CropPurchaseInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [channelFilter, setChannelFilter] = useState<'all' | 'govt_mill' | 'direct_buyer'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewCropPhoto, setPreviewCropPhoto] = useState<CropListing | null>(null);

  // Farmer Upload Crop Form States
  const [selectedMspId, setSelectedMspId] = useState<string>('msp_wheat');
  const [cropName, setCropName] = useState('Wheat (Gehu)');
  const [variety, setVariety] = useState('');
  const [harvestStage, setHarvestStage] = useState('Cut & Threshed (Separated from Chaff)');
  const [quantityQuintals, setQuantityQuintals] = useState<number>(20);
  const [moisturePercent, setMoisturePercent] = useState<string>('12');
  const [grade, setGrade] = useState<'A' | 'B' | 'C'>('A');
  const [askingPricePerQuintal, setAskingPricePerQuintal] = useState<number>(2450);
  const [govtMspReference, setGovtMspReference] = useState<number>(2425);
  const [saleChannel, setSaleChannel] = useState<CropSaleChannel>('both');
  const [preferredGovtMillName, setPreferredGovtMillName] = useState('PACS / FCI Govt Procurement Mill');
  const [pickupAddress, setPickupAddress] = useState(
    customer ? `${customer.village}, ${customer.district}` : ''
  );
  const [description, setDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submittingCrop, setSubmittingCrop] = useState(false);

  // Buyer Make Offer / Contact Modal States
  const [offerCrop, setOfferCrop] = useState<CropListing | null>(null);
  const [offerPrice, setOfferPrice] = useState<number>(0);
  const [offerQty, setOfferQty] = useState<number>(0);
  const [offerChannel, setOfferChannel] = useState<'direct_buyer' | 'govt_mill'>('direct_buyer');
  const [offerPickupDate, setOfferPickupDate] = useState(
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [offerMessage, setOfferMessage] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const getCustomerToken = () => localStorage.getItem('krishnova_customer_token') || '';
  const getBuyerToken = () => localStorage.getItem('krishnova_buyer_token') || '';

  const loadFairPriceData = useCallback(async () => {
    try {
      const custToken = getCustomerToken();
      const buyerToken = getBuyerToken();

      const [mspRes, marketRes, myRes, buyerDashRes] = await Promise.all([
        fetch('/api/fairprice/msp-rates'),
        fetch('/api/fairprice/crops', {
          headers: buyerToken
            ? { Authorization: `Bearer ${buyerToken}` }
            : custToken
            ? { Authorization: `Bearer ${custToken}` }
            : {},
        }),
        custToken
          ? fetch('/api/fairprice/my-crops', { headers: { Authorization: `Bearer ${custToken}` } })
          : Promise.resolve(null),
        buyerToken
          ? fetch('/api/fairprice/buyer/dashboard', {
              headers: { Authorization: `Bearer ${buyerToken}` },
            })
          : Promise.resolve(null),
      ]);

      const mspData = await mspRes.json();
      const marketData = await marketRes.json();

      if (mspData.success && Array.isArray(mspData.rates)) {
        setMspRates(mspData.rates);
      }
      if (marketData.success && Array.isArray(marketData.crops)) {
        setVerifiedCrops(marketData.crops);
      }
      if (myRes && myRes.ok) {
        const myData = await myRes.json();
        if (myData.success) {
          setMyCrops(myData.crops || []);
          setFarmerInquiries(myData.inquiries || []);
        }
      }
      if (buyerDashRes && buyerDashRes.ok) {
        const bData = await buyerDashRes.json();
        if (bData.success) {
          setBuyerInquiries(bData.inquiries || []);
        }
      }
    } catch (err) {
      console.error('Fair Price load error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFairPriceData();
  }, [loadFairPriceData, customer?.id, buyer?.id]);

  useEffect(() => {
    if (customer && !pickupAddress) {
      setPickupAddress(`${customer.fullAddress || customer.village}, ${customer.district}`);
    }
  }, [customer, pickupAddress]);

  const handleSelectMspPreset = (mspId: string) => {
    setSelectedMspId(mspId);
    if (mspId === 'custom') {
      setCropName('');
      setGovtMspReference(0);
      setPreferredGovtMillName('');
      return;
    }
    const found = mspRates.find((r) => r.id === mspId);
    if (found) {
      setCropName(found.cropName);
      setGovtMspReference(found.mspPerQuintal);
      setAskingPricePerQuintal(found.mspPerQuintal);
      setPreferredGovtMillName(found.govtCenterType);
    }
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeCropPhotoToDataUrl(file);
      setPhotoDataUrl(dataUrl);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not process image');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmitCropListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) {
      onOpenFarmerAuth();
      return;
    }
    if (!photoDataUrl) {
      showToast(
        'error',
        language === 'hi'
          ? 'कृपया कटाई व गहाई के बाद फसल की वास्तविक फोटो अपलोड करें।'
          : 'Please upload a clear photo of your harvested & separated crop lot.'
      );
      return;
    }

    setSubmittingCrop(true);
    try {
      const res = await fetch('/api/fairprice/crops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getCustomerToken()}`,
        },
        body: JSON.stringify({
          cropName: cropName.trim(),
          variety: variety.trim() || 'Clean Harvest',
          harvestStage,
          quantityQuintals: Number(quantityQuintals),
          moisturePercent: moisturePercent ? Number(moisturePercent) : undefined,
          grade,
          askingPricePerQuintal: Number(askingPricePerQuintal),
          govtMspReference: govtMspReference || undefined,
          saleChannel,
          preferredGovtMillName:
            saleChannel === 'direct_buyer' ? undefined : preferredGovtMillName.trim(),
          pickupAddress: pickupAddress.trim(),
          description: description.trim(),
          photoDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Upload failed');

      setPhotoDataUrl('');
      setVariety('');
      setDescription('');
      await loadFairPriceData();
      showToast(
        'success',
        language === 'hi'
          ? 'फसल विवरण अपलोड हो गया! KrishNova सत्यापन के बाद खरीदार आपसे संपर्क कर सकेंगे।'
          : 'Crop lot uploaded! Once verified by KrishNova Admin, buyers can view and buy.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to upload crop');
    } finally {
      setSubmittingCrop(false);
    }
  };

  const handleRespondInquiry = async (inquiryId: string, decision: 'accepted' | 'declined') => {
    try {
      const res = await fetch(`/api/fairprice/inquiries/${inquiryId}/respond`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getCustomerToken()}`,
        },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      await loadFairPriceData();
      showToast(
        'success',
        decision === 'accepted'
          ? language === 'hi'
            ? 'खरीदार का प्रस्ताव स्वीकार हुआ! फसल बेची गई चिह्नित।'
            : 'Offer accepted! Crop lot marked as Sold.'
          : language === 'hi'
          ? 'प्रस्ताव अस्वीकार किया गया।'
          : 'Offer declined.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update inquiry');
    }
  };

  const handleSendBuyerOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerCrop || !buyer) return;
    setSendingOffer(true);
    try {
      const res = await fetch('/api/fairprice/inquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getBuyerToken()}`,
        },
        body: JSON.stringify({
          cropListingId: offerCrop.id,
          channel: offerChannel,
          offeredPricePerQuintal: Number(offerPrice),
          quantityQuintals: Number(offerQty),
          pickupDate: offerPickupDate,
          message: offerMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Offer failed');

      setOfferCrop(null);
      setOfferMessage('');
      await loadFairPriceData();
      showToast(
        'success',
        language === 'hi'
          ? 'किसान को खरीद प्रस्ताव भेजा गया! आप सीधे कॉल करके भी बात कर सकते हैं।'
          : 'Purchase offer sent to the farmer! You can also call them directly.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to send offer');
    } finally {
      setSendingOffer(false);
    }
  };

  const filteredCrops = verifiedCrops.filter((c) => {
    const matchesChannel =
      channelFilter === 'all' || c.saleChannel === channelFilter || c.saleChannel === 'both';
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      c.cropName.toLowerCase().includes(q) ||
      c.variety.toLowerCase().includes(q) ||
      c.district.toLowerCase().includes(q) ||
      c.village.toLowerCase().includes(q);
    return matchesChannel && matchesSearch;
  });

  return (
    <div className="min-h-screen neu-surface text-slate-900 pb-20">
      {/* SINGLE UNIFIED GLASS HEADER */}
      <header className="sticky top-0 z-30 glass-header text-white pt-safe shadow-lg">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-0.5 border border-emerald-400/50 flex items-center justify-center shrink-0">
              <img
                src="/src/assets/images/krishnova_logo_1797645069839.jpg"
                alt="KrishNova Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm sm:text-base text-white truncate leading-none">
                {language === 'hi' ? 'KrishNova उचित मूल्य मंडी' : 'KrishNova Fair Price App'}
              </h1>
              <p className="text-[11px] text-emerald-100/85 truncate mt-0.5">
                {language === 'hi'
                  ? 'सरकारी मिल / MSP एवं सत्यापित खरीदार बिक्री'
                  : 'Post-Harvest Crop Sales · Govt Mills & Verified Buyers'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageToggle theme="dark" className="border-white/20 bg-slate-950/40" />

            {onOpenAiAssistant && (
              <button
                type="button"
                onClick={onOpenAiAssistant}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-teal-400/20 hover:bg-teal-400/30 border border-teal-300/40 text-teal-100 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                title={language === 'hi' ? 'AI किसान सहायक' : 'AI Kisan Assistant'}
              >
                <Sprout className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden md:inline">
                  {language === 'hi' ? 'AI सहायक' : 'AI Kisan'}
                </span>
              </button>
            )}

            {!buyer ? (
              <button
                type="button"
                onClick={onOpenBuyerAuth}
                className="min-h-[38px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Store className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {language === 'hi' ? 'खरीदार लॉगिन' : 'Buyer Sign In'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBuyerLogout}
                className="min-h-[38px] px-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Buyer Logout</span>
              </button>
            )}

            <button
              type="button"
              onClick={loadFairPriceData}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onSwitchHome}
              className="min-h-[38px] px-3 rounded-xl bg-slate-900/60 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span className="hidden sm:inline">{language === 'hi' ? 'वापस' : 'Back'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="max-w-7xl mx-auto px-3 sm:px-5 flex gap-1 border-t border-white/15 text-xs overflow-x-auto no-scrollbar">
          {[
            {
              id: 'marketplace' as const,
              icon: Wheat,
              labelHi: `सत्यापित फसल मंडी (${verifiedCrops.length})`,
              labelEn: `Verified Crops & Govt MSP (${verifiedCrops.length})`,
            },
            {
              id: 'sell' as const,
              icon: Upload,
              labelHi: `फसल बेचें / फोटो अपलोड (${myCrops.length})`,
              labelEn: `Sell Harvested Crop (${myCrops.length})`,
            },
            {
              id: 'buyer' as const,
              icon: Store,
              labelHi: buyer
                ? `खरीदार प्रस्ताव (${buyerInquiries.length})`
                : 'खरीदार पोर्टल (Buyer)',
              labelEn: buyer ? `Buyer Offers (${buyerInquiries.length})` : 'Buyer Portal',
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] py-2.5 px-4 font-bold border-b-2 whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'border-amber-300 text-amber-300 bg-white/10'
                    : 'border-transparent text-emerald-100/80 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{language === 'hi' ? tab.labelHi : tab.labelEn}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-5 pt-5 space-y-6">
        {toast && (
          <div
            className={`p-3.5 rounded-2xl text-xs font-bold shadow-lg animate-fade-in ${
              toast.type === 'success' ? 'bg-emerald-700 text-white' : 'bg-red-600 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* TAB 1: VERIFIED MARKETPLACE + GOVT MILL MSP RATES */}
        {activeTab === 'marketplace' && (
          <div className="space-y-6">
            {/* Govt MSP & Procurement Mill Benchmark Strip */}
            <section className="neu-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl neu-inset text-emerald-800 flex items-center justify-center shrink-0">
                    <Landmark className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                      {language === 'hi'
                        ? 'सरकारी मिल व MSP उचित मूल्य दर सूची'
                        : 'Government Mill & MSP Fair Price Benchmarks'}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {language === 'hi'
                        ? 'फसल काटने व भूसा अलग (थ्रेशिंग) करने के बाद सीधे सरकारी मिल या सत्यापित खरीदार को बेचें'
                        : 'Sell threshed grain directly to Govt Mills / Procurement Centers or KrishNova-verified Buyers'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('sell')}
                  className="min-h-[42px] px-4 py-2 rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'अपनी फसल बेचें' : 'Upload Crop & Price'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                {mspRates.slice(0, 8).map((r) => (
                  <div key={r.id} className="neu-inset rounded-2xl p-3 space-y-0.5">
                    <div className="text-xs font-extrabold text-slate-900 truncate">
                      {language === 'hi' ? r.cropNameHindi : r.cropName}
                    </div>
                    <div className="text-base font-black text-emerald-800">
                      ₹{r.mspPerQuintal.toLocaleString('en-IN')}
                      <span className="text-[11px] font-semibold text-slate-600">/qtl</span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {language === 'hi' ? r.govtCenterTypeHindi : r.govtCenterType}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Filter & Search Bar */}
            <div className="neu-card rounded-3xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'hi'
                      ? 'फसल, किस्म, गाँव या जिला खोजें...'
                      : 'Search crop, variety, village or district...'
                  }
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs overflow-x-auto no-scrollbar">
                {[
                  { id: 'all' as const, labelEn: 'All Verified Lots', labelHi: 'सभी सत्यापित फसल' },
                  { id: 'govt_mill' as const, labelEn: 'Govt Mill / MSP', labelHi: 'सरकारी मिल' },
                  { id: 'direct_buyer' as const, labelEn: 'Direct Buyers', labelHi: 'सीधे खरीदार' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setChannelFilter(f.id)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
                      channelFilter === f.id
                        ? 'bg-emerald-800 text-white'
                        : 'neu-btn text-slate-700'
                    }`}
                  >
                    {language === 'hi' ? f.labelHi : f.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="neu-card rounded-3xl p-10 text-center text-sm text-slate-600">
                {language === 'hi' ? 'फसल सूची लोड हो रही है...' : 'Loading verified crops...'}
              </div>
            ) : filteredCrops.length === 0 ? (
              <div className="neu-card rounded-3xl p-12 text-center space-y-3">
                <Wheat className="w-12 h-12 mx-auto text-emerald-700 opacity-50" />
                <p className="text-sm font-bold text-slate-700">
                  {language === 'hi'
                    ? 'अभी तक KrishNova द्वारा सत्यापित कोई फसल लॉट उपलब्ध नहीं है।'
                    : 'No KrishNova-verified crop lots available yet.'}
                </p>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  {language === 'hi'
                    ? 'किसान अपनी कटी व साफ की गई फसल की फोटो व उचित कीमत अपलोड कर सकते हैं, जो KrishNova सत्यापन के बाद यहाँ दिखेगी।'
                    : 'Farmers can upload their cut & threshed crop photo and asking price. Once verified by KrishNova Admin, verified buyers can view and buy.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredCrops.map((crop) => (
                  <article
                    key={crop.id}
                    className="neu-card rounded-3xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setPreviewCropPhoto(crop)}
                        className="w-full h-48 bg-slate-200 overflow-hidden relative block cursor-pointer group"
                      >
                        <img
                          src={crop.photoDataUrl}
                          alt={`${crop.cropName} harvested lot`}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        {crop.status === 'sold' && (
                          <div className="absolute inset-0 bg-slate-900/65 flex items-center justify-center">
                            <span className="text-white font-black text-base uppercase tracking-wider">
                              {language === 'hi' ? 'बिक चुका (Sold)' : 'Sold'}
                            </span>
                          </div>
                        )}
                      </button>

                      <div className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {language === 'hi' ? 'KrishNova सत्यापित' : 'KrishNova Verified'} · Grade{' '}
                                {crop.grade}
                              </span>
                            </div>
                            <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">
                              {crop.cropName}
                            </h3>
                            <p className="text-xs text-slate-600">
                              {crop.variety} · {crop.harvestStage}
                            </p>
                          </div>

                          <div className="text-right tabular-nums shrink-0">
                            <div className="text-xl font-black text-emerald-800">
                              ₹{crop.askingPricePerQuintal.toLocaleString('en-IN')}
                            </div>
                            <div className="text-[11px] text-slate-600">/ Quintal</div>
                          </div>
                        </div>

                        <div className="text-xs text-slate-700 space-y-1 pt-1 border-t border-slate-300/60 tabular-nums">
                          <div>
                            <strong>{crop.quantityQuintals} Quintals</strong>
                            {crop.moisturePercent !== undefined ? ` · Moisture ${crop.moisturePercent}%` : ''}
                            {crop.govtMspReference
                              ? ` · Govt MSP ₹${crop.govtMspReference.toLocaleString('en-IN')}/qtl`
                              : ''}
                          </div>
                          <div className="flex items-center gap-1 text-slate-600">
                            <MapPin className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                            <span>
                              {crop.village}, {crop.district}, {crop.state}
                            </span>
                          </div>
                          <div className="text-slate-600">
                            {crop.saleChannel === 'govt_mill'
                              ? `Govt Mill: ${crop.preferredGovtMillName || 'MSP Center'}`
                              : crop.saleChannel === 'both'
                              ? `Govt Mill (${crop.preferredGovtMillName || 'MSP'}) & Direct Buyers`
                              : 'Direct Buyer Sale'}
                          </div>
                        </div>

                        {crop.description && (
                          <p className="text-xs text-slate-600 line-clamp-2">{crop.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-slate-300/60 space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-700">
                        <span className="font-bold">{crop.farmerName}</span>
                        <span className="font-mono flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-emerald-700" />
                          {buyer ? (
                            <a href={`tel:+91${crop.farmerMobile}`} className="underline font-bold">
                              +91 {crop.farmerMobile}
                            </a>
                          ) : (
                            <span className="text-slate-500">
                              {language === 'hi' ? 'सत्यापित खरीदार हेतु' : 'Buyer Sign-In Required'}
                            </span>
                          )}
                        </span>
                      </div>

                      {crop.status === 'open' && (
                        buyer ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOfferCrop(crop);
                              setOfferPrice(crop.askingPricePerQuintal);
                              setOfferQty(crop.quantityQuintals);
                              setOfferChannel(
                                crop.saleChannel === 'govt_mill' ? 'govt_mill' : 'direct_buyer'
                              );
                            }}
                            className="w-full min-h-[44px] py-2.5 rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>
                              {language === 'hi'
                                ? 'खरीद प्रस्ताव भेजें / संपर्क करें'
                                : 'Buy & Contact Farmer'}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenBuyerAuth}
                            className="w-full min-h-[44px] py-2.5 rounded-2xl neu-btn text-emerald-900 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Store className="w-3.5 h-3.5" />
                            <span>
                              {language === 'hi'
                                ? 'खरीदने हेतु सत्यापित खरीदार लॉगिन करें'
                                : 'Sign In as Verified Buyer to Contact'}
                            </span>
                          </button>
                        )
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FARMER UPLOAD CROP PHOTO & FAIR PRICE */}
        {activeTab === 'sell' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7">
              {!customer ? (
                <div className="neu-card rounded-3xl p-8 text-center space-y-4">
                  <Wheat className="w-12 h-12 mx-auto text-emerald-700" />
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {language === 'hi'
                      ? 'फसल बेचने के लिए किसान लॉगिन करें'
                      : 'Sign In as Farmer to Sell Your Crop'}
                  </h2>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    {language === 'hi'
                      ? 'कटाई और थ्रेशिंग (भूसा अलग करने) के बाद फसल की फोटो और कीमत अपलोड करने हेतु अपने मोबाइल नंबर से लॉगिन करें।'
                      : 'Sign in with your farmer account to upload photos of your threshed crop, set a fair price, and sell to Govt Mills or verified buyers.'}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenFarmerAuth}
                    className="min-h-[48px] px-6 py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-black text-sm cursor-pointer"
                  >
                    {language === 'hi' ? 'किसान लॉगिन / पंजीकरण करें' : 'Farmer Login / Register'}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitCropListing}
                  className="neu-card rounded-3xl p-5 sm:p-6 space-y-4 text-xs"
                >
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {language === 'hi'
                        ? 'कटी व साफ फसल की जानकारी व फोटो अपलोड करें'
                        : 'Upload Separated Harvest Crop & Fair Price'}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {language === 'hi'
                        ? 'KrishNova द्वारा सत्यापन के बाद आपकी फसल सरकारी मिल या सत्यापित खरीदारों को दिखेगी।'
                        : 'After KrishNova verifies your photo & details, Govt procurement agents & verified buyers can contact you.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi' ? 'फसल चुनें (MSP तुलना सहित) *' : 'Select Crop (with Govt MSP) *'}
                      </label>
                      <select
                        value={selectedMspId}
                        onChange={(e) => handleSelectMspPreset(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-2xl neu-inset text-base sm:text-sm font-bold text-slate-900"
                      >
                        {mspRates.map((r) => (
                          <option key={r.id} value={r.id}>
                            {language === 'hi' ? r.cropNameHindi : r.cropName} (MSP ₹{r.mspPerQuintal}/qtl)
                          </option>
                        ))}
                        <option value="custom">Other Crop (Custom)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi' ? 'फसल का नाम *' : 'Crop Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={cropName}
                        onChange={(e) => setCropName(e.target.value)}
                        placeholder="e.g. Wheat, Paddy, Sugarcane"
                        className="w-full px-3.5 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi' ? 'किस्म / वैरायटी' : 'Crop Variety'}
                      </label>
                      <input
                        type="text"
                        value={variety}
                        onChange={(e) => setVariety(e.target.value)}
                        placeholder="e.g. HD-2967 / Sharbati / Basmati"
                        className="w-full px-3.5 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi' ? 'कटाई व सफाई की स्थिति *' : 'Post-Harvest Stage *'}
                      </label>
                      <select
                        value={harvestStage}
                        onChange={(e) => setHarvestStage(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900"
                      >
                        <option value="Cut & Threshed (Separated from Chaff)">
                          {language === 'hi'
                            ? 'कटाई व गहाई पूर्ण (भूसा अलग)'
                            : 'Cut & Threshed (Separated from Chaff)'}
                        </option>
                        <option value="Winnowed & Cleaned Grain">
                          {language === 'hi' ? 'साफ व छना हुआ दाना' : 'Winnowed & Cleaned Grain'}
                        </option>
                        <option value="Cut Crop Ready for Mill">
                          {language === 'hi' ? 'सीधे मिल ले जाने हेतु तैयार' : 'Cut Crop Ready for Mill'}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi' ? 'मात्रा (क्विंटल) *' : 'Qty (Quintals) *'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={quantityQuintals}
                        onChange={(e) => setQuantityQuintals(Number(e.target.value) || 1)}
                        className="w-full px-3 py-2.5 rounded-2xl neu-inset text-base sm:text-sm font-bold text-slate-900 tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi' ? 'गुणवत्ता ग्रेड' : 'Quality Grade'}
                      </label>
                      <select
                        value={grade}
                        onChange={(e) => setGrade(e.target.value as 'A' | 'B' | 'C')}
                        className="w-full px-3 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900"
                      >
                        <option value="A">Grade A (Clean/FAQ)</option>
                        <option value="B">Grade B (Standard)</option>
                        <option value="C">Grade C (Mill Feed)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi' ? 'नमी % (Moisture)' : 'Moisture %'}
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={moisturePercent}
                        onChange={(e) => setMoisturePercent(e.target.value)}
                        placeholder="12"
                        className="w-full px-3 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi'
                          ? 'आपकी उचित कीमत (₹ प्रति क्विंटल) *'
                          : 'Your Fair Price (₹ / Quintal) *'}
                      </label>
                      <div className="relative">
                        <IndianRupee className="absolute left-3 top-3 w-4 h-4 text-emerald-700" />
                        <input
                          type="number"
                          required
                          min={1}
                          value={askingPricePerQuintal}
                          onChange={(e) => setAskingPricePerQuintal(Number(e.target.value) || 0)}
                          className="w-full pl-9 pr-3 py-2.5 rounded-2xl neu-inset text-base font-black text-emerald-900 tabular-nums"
                        />
                      </div>
                      <span className="text-[11px] text-slate-600 block mt-1 tabular-nums">
                        {language === 'hi' ? 'अनुमानित कुल मूल्य:' : 'Est. Lot Value:'}{' '}
                        <strong>
                          ₹{(quantityQuintals * askingPricePerQuintal).toLocaleString('en-IN')}
                        </strong>
                        {govtMspReference > 0
                          ? ` · Govt MSP ₹${govtMspReference.toLocaleString('en-IN')}`
                          : ''}
                      </span>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi' ? 'बिक्री विकल्प *' : 'Where to Sell *'}
                      </label>
                      <select
                        value={saleChannel}
                        onChange={(e) => setSaleChannel(e.target.value as CropSaleChannel)}
                        className="w-full px-3.5 py-2.5 rounded-2xl neu-inset text-base sm:text-sm font-bold text-slate-900"
                      >
                        <option value="both">
                          {language === 'hi'
                            ? 'सरकारी मिल (MSP) + सीधे खरीदार दोनों'
                            : 'Both Govt Mill & Direct Buyers'}
                        </option>
                        <option value="govt_mill">
                          {language === 'hi'
                            ? 'केवल सरकारी मिल / PACS केंद्र'
                            : 'Government Mill / MSP Center Only'}
                        </option>
                        <option value="direct_buyer">
                          {language === 'hi' ? 'केवल सीधे सत्यापित खरीदार' : 'Direct Verified Buyers Only'}
                        </option>
                      </select>
                    </div>
                  </div>

                  {saleChannel !== 'direct_buyer' && (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {language === 'hi'
                          ? 'पसंदीदा सरकारी मिल / खरीद केंद्र'
                          : 'Preferred Govt Mill / Procurement Center'}
                      </label>
                      <input
                        type="text"
                        value={preferredGovtMillName}
                        onChange={(e) => setPreferredGovtMillName(e.target.value)}
                        placeholder="e.g. PACS Wheat Center / Sugar Mill / Rice Mill"
                        className="w-full px-3.5 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {language === 'hi' ? 'फसल पिकअप स्थान *' : 'Pickup Village / Mandi Address *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={pickupAddress}
                      onChange={(e) => setPickupAddress(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {language === 'hi' ? 'अतिरिक्त विवरण' : 'Quality & Grain Notes'}
                    </label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder={
                        language === 'hi'
                          ? 'अनाज की चमक, सफाई, बोरी पैकिंग आदि का विवरण...'
                          : 'Cleaned after threshing, zero husk/straw, packed in 50kg jute bags...'
                      }
                      className="w-full px-3.5 py-2.5 rounded-2xl neu-inset text-base sm:text-sm text-slate-900"
                    />
                  </div>

                  {/* Real Crop Photo Upload */}
                  <div className="p-4 rounded-2xl neu-inset space-y-3">
                    <label className="block font-extrabold text-slate-800">
                      {language === 'hi'
                        ? 'फसल की ताज़ा फोटो अपलोड करें (कैमरा या गैलरी) *'
                        : 'Upload Photo of Harvested Crop (Camera / Gallery) *'}
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 cursor-pointer">
                        <Camera className="w-4 h-4" />
                        <span>
                          {uploadingPhoto
                            ? '...'
                            : photoDataUrl
                            ? language === 'hi'
                              ? 'फोटो बदलें'
                              : 'Change Photo'
                            : language === 'hi'
                            ? 'फोटो चुनें / खींचें'
                            : 'Choose / Capture Photo'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoFileChange}
                          className="hidden"
                        />
                      </label>

                      {photoDataUrl && (
                        <div className="flex items-center gap-3">
                          <img
                            src={photoDataUrl}
                            alt="Crop preview"
                            className="w-20 h-16 object-cover rounded-xl border border-emerald-600/30"
                          />
                          <span className="text-emerald-800 font-bold text-xs">
                            ✓ {language === 'hi' ? 'फोटो संलग्न' : 'Photo attached'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submittingCrop || uploadingPhoto}
                    className="w-full min-h-[50px] py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-black text-sm shadow-lg cursor-pointer"
                  >
                    {submittingCrop
                      ? '...'
                      : language === 'hi'
                      ? 'KrishNova सत्यापन व बिक्री हेतु सबमिट करें'
                      : 'Upload Crop Lot for KrishNova Verification'}
                  </button>
                </form>
              )}
            </div>

            {/* Right Column: Farmer's Own Crop Lots + Incoming Buyer Offers */}
            <div className="lg:col-span-5 space-y-5">
              <div className="neu-card rounded-3xl p-5 space-y-3">
                <h3 className="text-base font-extrabold text-slate-900">
                  {language === 'hi'
                    ? 'मेरी अपलोड की गई फसलें'
                    : 'My Crop Listings & Verification Status'}
                </h3>

                {!customer ? (
                  <p className="text-xs text-slate-600">
                    {language === 'hi'
                      ? 'अपनी फसलें देखने के लिए लॉगिन करें।'
                      : 'Sign in as Farmer to track verification status.'}
                  </p>
                ) : myCrops.length === 0 ? (
                  <p className="text-xs text-slate-600">
                    {language === 'hi'
                      ? 'अभी कोई फसल अपलोड नहीं की गई है।'
                      : 'You have not uploaded any crop lots yet.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {myCrops.map((c) => (
                      <div key={c.id} className="neu-inset rounded-2xl p-3.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={c.photoDataUrl}
                              alt={c.cropName}
                              className="w-12 h-12 rounded-xl object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-extrabold text-slate-900 truncate">
                                {c.cropName} ({c.quantityQuintals} qtl)
                              </div>
                              <div className="text-slate-600 tabular-nums">
                                ₹{c.askingPricePerQuintal.toLocaleString('en-IN')}/qtl · {c.status}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`font-bold shrink-0 ${
                              c.verificationStatus === 'verified'
                                ? 'text-emerald-800'
                                : c.verificationStatus === 'rejected'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {c.verificationStatus === 'verified'
                              ? 'Verified'
                              : c.verificationStatus === 'rejected'
                              ? 'Declined'
                              : 'Pending KrishNova'}
                          </span>
                        </div>
                        {c.verificationNote && (
                          <p className="text-[11px] text-slate-600">Note: {c.verificationNote}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {customer && (
                <div className="neu-card rounded-3xl p-5 space-y-3">
                  <h3 className="text-base font-extrabold text-slate-900">
                    {language === 'hi'
                      ? `खरीदारों के प्राप्त प्रस्ताव (${farmerInquiries.length})`
                      : `Buyer Purchase Offers (${farmerInquiries.length})`}
                  </h3>

                  {farmerInquiries.length === 0 ? (
                    <p className="text-xs text-slate-600">
                      {language === 'hi'
                        ? 'सत्यापित होने के बाद खरीदार यहाँ खरीद प्रस्ताव भेजेंगे।'
                        : 'Verified buyer offers on your crops will appear here.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {farmerInquiries.map((inq) => (
                        <div key={inq.id} className="neu-inset rounded-2xl p-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-slate-900">
                                {inq.buyerBusinessName} ({inq.buyerName})
                              </div>
                              <div className="text-slate-600">
                                {inq.cropName} · {inq.quantityQuintals} qtl @ ₹
                                {inq.offeredPricePerQuintal.toLocaleString('en-IN')}/qtl
                              </div>
                              <div className="text-slate-600 font-mono mt-0.5">
                                <a href={`tel:+91${inq.buyerMobile}`} className="underline">
                                  +91 {inq.buyerMobile}
                                </a>{' '}
                                · {inq.buyerDistrict} · Pickup {inq.pickupDate}
                              </div>
                            </div>
                            <div className="text-right tabular-nums shrink-0">
                              <div className="font-black text-emerald-900">
                                ₹{inq.totalOfferAmount.toLocaleString('en-IN')}
                              </div>
                              <div className="font-bold capitalize text-amber-800">{inq.status}</div>
                            </div>
                          </div>

                          <p className="text-slate-700">{inq.message}</p>

                          {inq.status === 'pending' && (
                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleRespondInquiry(inq.id, 'accepted')}
                                className="flex-1 min-h-[38px] rounded-xl bg-emerald-800 text-white font-bold cursor-pointer flex items-center justify-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{language === 'hi' ? 'प्रस्ताव स्वीकार करें' : 'Accept & Sell'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRespondInquiry(inq.id, 'declined')}
                                className="flex-1 min-h-[38px] rounded-xl bg-rose-100 text-rose-800 font-bold cursor-pointer flex items-center justify-center gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>{language === 'hi' ? 'अस्वीकार' : 'Decline'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: VERIFIED BUYER PORTAL & SENT OFFERS */}
        {activeTab === 'buyer' && (
          <div className="space-y-4">
            {!buyer ? (
              <div className="neu-card rounded-3xl p-8 sm:p-10 text-center space-y-4 max-w-xl mx-auto">
                <Store className="w-12 h-12 mx-auto text-emerald-800" />
                <h2 className="text-xl font-extrabold text-slate-900">
                  {language === 'hi'
                    ? 'खरीदार / मिल / मंडी व्यापारी लॉगिन'
                    : 'Verified Crop Buyer & Mill Portal'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {language === 'hi'
                    ? 'खरीदार के रूप में पंजीकरण करें। KrishNova सत्यापन के बाद आप किसानों की कटी हुई फसल के फोटो, मूल्य देखकर उनसे सीधे संपर्क कर खरीद सकते हैं।'
                    : 'Register as a Crop Buyer, Mandi Trader, or Grain/Sugar Mill. Once verified by KrishNova Admin, you can view farmer contact details and send direct purchase offers.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenBuyerAuth}
                  className="min-h-[48px] px-6 py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-white font-black text-sm cursor-pointer"
                >
                  {language === 'hi' ? 'खरीदार लॉगिन / पंजीकरण' : 'Buyer Sign In / Register'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="neu-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {language === 'hi' ? 'KrishNova सत्यापित खरीदार' : 'Verified by KrishNova'} ·{' '}
                        {buyer.buyerType}
                      </span>
                    </div>
                    <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
                      {buyer.businessName} — {buyer.fullName}
                    </h2>
                    <p className="text-xs text-slate-600 font-mono">
                      {buyer.email} · +91 {buyer.mobile} · {buyer.district}, {buyer.state}
                      {buyer.licenseRef ? ` · Ref: ${buyer.licenseRef}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('marketplace')}
                    className="min-h-[42px] px-4 py-2 rounded-2xl bg-emerald-800 text-white font-bold text-xs cursor-pointer shrink-0"
                  >
                    {language === 'hi' ? 'फसल मंडी देखें' : 'Browse Crop Lots'}
                  </button>
                </div>

                <div className="neu-card rounded-3xl p-5 space-y-3">
                  <h3 className="text-base font-extrabold text-slate-900">
                    {language === 'hi'
                      ? `आपके भेजे गए खरीद प्रस्ताव (${buyerInquiries.length})`
                      : `Your Sent Purchase Offers (${buyerInquiries.length})`}
                  </h3>

                  {buyerInquiries.length === 0 ? (
                    <p className="text-xs text-slate-600">
                      {language === 'hi'
                        ? 'मंडी टैब से किसी सत्यापित फसल पर खरीद प्रस्ताव भेजें।'
                        : 'Browse verified crops in the marketplace and send your first offer.'}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {buyerInquiries.map((inq) => (
                        <div
                          key={inq.id}
                          className="neu-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-extrabold text-slate-900 text-sm">
                              {inq.cropName} · {inq.quantityQuintals} qtl
                            </div>
                            <div className="text-slate-700 mt-0.5">
                              Farmer: <strong>{inq.farmerName}</strong> ·{' '}
                              <a href={`tel:+91${inq.farmerMobile}`} className="underline font-mono">
                                +91 {inq.farmerMobile}
                              </a>
                            </div>
                            <div className="text-slate-600 mt-0.5">
                              Offer: ₹{inq.offeredPricePerQuintal.toLocaleString('en-IN')}/qtl · Pickup{' '}
                              {inq.pickupDate}
                            </div>
                          </div>

                          <div className="sm:text-right tabular-nums shrink-0">
                            <div className="text-base font-black text-emerald-900">
                              ₹{inq.totalOfferAmount.toLocaleString('en-IN')}
                            </div>
                            <div
                              className={`font-bold capitalize ${
                                inq.status === 'accepted'
                                  ? 'text-emerald-800'
                                  : inq.status === 'declined'
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {inq.status}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL: BUYER CONTACT FARMER & SEND PURCHASE OFFER */}
      {offerCrop && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 text-white animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setOfferCrop(null)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pr-10">
              <h3 className="text-lg font-extrabold">
                {language === 'hi' ? 'किसान से संपर्क व खरीद प्रस्ताव' : 'Contact Farmer & Send Offer'}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                {offerCrop.cropName} ({offerCrop.quantityQuintals} qtl) · {offerCrop.farmerName} (
                <a href={`tel:+91${offerCrop.farmerMobile}`} className="underline text-emerald-300">
                  +91 {offerCrop.farmerMobile}
                </a>
                )
              </p>
            </div>

            <form onSubmit={handleSendBuyerOffer} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'प्रस्तावित दर (₹/क्विंटल)' : 'Offer Price (₹/qtl)'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm font-bold text-amber-300 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'मात्रा (क्विंटल)' : 'Quantity (qtl)'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={offerCrop.quantityQuintals}
                    value={offerQty}
                    onChange={(e) => setOfferQty(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm font-bold text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'खरीद माध्यम' : 'Procurement Channel'}
                  </label>
                  <select
                    value={offerChannel}
                    onChange={(e) =>
                      setOfferChannel(e.target.value as 'direct_buyer' | 'govt_mill')
                    }
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  >
                    <option value="direct_buyer">Direct Buyer Purchase</option>
                    <option value="govt_mill">Govt Mill / MSP Agent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'पिकअप तिथि' : 'Pickup Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={offerPickupDate}
                    onChange={(e) => setOfferPickupDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'किसान के लिए संदेश' : 'Message to Farmer'}
                </label>
                <textarea
                  rows={2}
                  value={offerMessage}
                  onChange={(e) => setOfferMessage(e.target.value)}
                  placeholder="We will send tractor trolley for weighing & immediate payment..."
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                />
              </div>

              <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between tabular-nums">
                <span className="text-slate-300">
                  {language === 'hi' ? 'कुल प्रस्ताव राशि:' : 'Total Offer Value:'}
                </span>
                <strong className="text-lg text-emerald-300">
                  ₹{(offerPrice * offerQty).toLocaleString('en-IN')}
                </strong>
              </div>

              <button
                type="submit"
                disabled={sendingOffer}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
              >
                {sendingOffer
                  ? '...'
                  : language === 'hi'
                  ? 'प्रस्ताव भेजें व संपर्क साझा करें'
                  : 'Send Purchase Offer to Farmer'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FULL PHOTO LIGHTBOX */}
      {previewCropPhoto && (
        <div
          onClick={() => setPreviewCropPhoto(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full glass-dark rounded-3xl overflow-hidden text-white"
          >
            <button
              type="button"
              onClick={() => setPreviewCropPhoto(null)}
              className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewCropPhoto.photoDataUrl}
              alt={previewCropPhoto.cropName}
              className="w-full max-h-[70dvh] object-contain bg-black"
            />
            <div className="p-4 text-xs space-y-1">
              <div className="font-bold text-sm">
                {previewCropPhoto.cropName} ({previewCropPhoto.variety}) ·{' '}
                {previewCropPhoto.quantityQuintals} Quintals
              </div>
              <div className="text-slate-300">
                {previewCropPhoto.harvestStage} · ₹
                {previewCropPhoto.askingPricePerQuintal.toLocaleString('en-IN')}/qtl ·{' '}
                {previewCropPhoto.village}, {previewCropPhoto.district}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
