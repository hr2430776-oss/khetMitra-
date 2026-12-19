import React, { useState, useEffect } from 'react';
import { ServiceDefinition, Customer, TierConfig, PartnerMachineListing } from '../types.ts';
import { INITIAL_SERVICES } from '../data/initialData.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { MachineryVisual } from './MachineryVisual.tsx';
import { CameraCaptureModal } from './CameraCaptureModal.tsx';
import {
  BILLING_UNITS,
  getBillingUnitHindi,
  getBillingUnitShortLabel,
} from '../utils/billingUnits.ts';
import {
  Plus,
  Tag,
  ArrowRight,
  IndianRupee,
  SlidersHorizontal,
  X,
  Check,
  Layers,
  Camera,
  ImagePlus,
  MapPin,
} from 'lucide-react';

async function resizeServicePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxDim = 760;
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

export interface SelectedEquipmentItem {
  service: ServiceDefinition;
  units?: number;
  customRate?: number;
}

interface ServicesCatalogViewProps {
  customer?: Customer | null;
  currentTierConfig?: TierConfig;
  onBookService: (service: ServiceDefinition, customRate?: number) => void;
  onBookMultipleServices?: (items: SelectedEquipmentItem[]) => void;
  isAdmin?: boolean;
  onServicesChanged?: () => void;
}

export const ServicesCatalogView: React.FC<ServicesCatalogViewProps> = ({
  customer,
  currentTierConfig,
  onBookService,
  onBookMultipleServices,
  isAdmin = false,
  onServicesChanged,
}) => {
  const { language, t } = useLanguage();
  const [services, setServices] = useState<ServiceDefinition[]>(INITIAL_SERVICES);
  const [partnerMachines, setPartnerMachines] = useState<PartnerMachineListing[]>([]);
  const [editingPriceServiceId, setEditingPriceServiceId] = useState<string | null>(null);
  const [tempPrice, setTempPrice] = useState<number>(0);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Farmer multi-equipment selection state
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);

  // Owner-only Add New Service Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTitleHindi, setNewTitleHindi] = useState('');
  const [newUnit, setNewUnit] = useState('acres');
  const [newRate, setNewRate] = useState<number>(1200);
  const [newFleet, setNewFleet] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [isCameraCaptureOpen, setIsCameraCaptureOpen] = useState(false);
  const [addModalError, setAddModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Custom price calculator state
  const [calculatorService, setCalculatorService] = useState<ServiceDefinition>(INITIAL_SERVICES[0]);
  const [calcUnits, setCalcUnits] = useState<number>(4);
  const [calcBillingUnit, setCalcBillingUnit] = useState<string>(INITIAL_SERVICES[0].unit);
  const [calcCustomRate, setCalcCustomRate] = useState<number>(INITIAL_SERVICES[0].ratePerUnit);

  const showToast = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3500);
  };

  const fetchServices = async () => {
    try {
      const [srvRes, pmRes] = await Promise.all([
        fetch('/api/services'),
        fetch('/api/partner-machines/public'),
      ]);
      const data = await srvRes.json();
      if (data.success && Array.isArray(data.services) && data.services.length > 0) {
        setServices(data.services);
      }
      const pmData = await pmRes.json();
      if (pmData.success && Array.isArray(pmData.machines)) {
        setPartnerMachines(pmData.machines);
      }
    } catch {
      // Offline fallback
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  const handleUpdatePrice = async (serviceId: string) => {
    if (!isAdmin || !tempPrice || tempPrice <= 0) return;
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/services/${serviceId}/price`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ ratePerUnit: tempPrice }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Error updating price');
      }
      setServices((prev) =>
        prev.map((s) =>
          s.id === serviceId ? { ...s, ratePerUnit: tempPrice, isCustomPrice: true } : s
        )
      );
      setEditingPriceServiceId(null);
      showToast(
        'success',
        language === 'hi' ? 'कस्टम दर सहेजी गई।' : 'Custom rate saved.'
      );
    } catch (err: unknown) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'दर अपडेट करने में त्रुटि'
          : 'Error updating price'
      );
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setAddModalError(null);

    if (!newTitle.trim()) {
      setAddModalError(
        language === 'hi' ? 'कृपया सेवा या मशीन का नाम दर्ज करें।' : 'Please enter a service or machine title.'
      );
      return;
    }

    const parsedRate = Number(newRate);
    if (!parsedRate || isNaN(parsedRate) || parsedRate <= 0) {
      setAddModalError(
        language === 'hi' ? 'कृपया वैध दर (₹ > 0) दर्ज करें।' : 'Please enter a valid rate greater than ₹0.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch('/api/services', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          titleHindi: newTitleHindi.trim() || newTitle.trim(),
          description: `Modern ${newTitle.trim()} agricultural equipment service`,
          descriptionHindi: `${newTitleHindi.trim() || newTitle.trim()} आधुनिक कृषि यंत्र सेवा`,
          unit: newUnit.trim(),
          unitHindi: getBillingUnitHindi(newUnit.trim()),
          ratePerUnit: parsedRate,
          imageUrl: newImageUrl || undefined,
          featuredEquipments: newFleet ? [newFleet.trim()] : ['High-power Tractor & Implements'],
        }),
      });
      const rawText = await res.text();
      let data: { success?: boolean; message?: string; service?: ServiceDefinition } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {}

      if (!res.ok || !data.success || !data.service) {
        throw new Error(data.message || `Error creating service (HTTP ${res.status})`);
      }
      setServices((prev) => [data.service!, ...prev.filter((s) => s.id !== data.service!.id)]);
      onServicesChanged?.();
      setShowAddModal(false);
      setNewTitle('');
      setNewTitleHindi('');
      setNewFleet('');
      setNewImageUrl('');
      setAddModalError(null);
      showToast(
        'success',
        language === 'hi' ? 'नई सेवा सफलतापूर्वक जोड़ी गई।' : 'New service published.'
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'सेवा जोड़ने में त्रुटि'
          : 'Error creating custom service';
      setAddModalError(msg);
      showToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSelectService = (serviceId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]
    );
  };

  const handleBookSelectedServices = () => {
    const selectedObjects = services
      .filter((s) => selectedServiceIds.includes(s.id))
      .map((s) => ({ service: s, units: s.minUnits || 1 }));

    if (selectedObjects.length === 0) return;

    if (onBookMultipleServices) {
      onBookMultipleServices(selectedObjects);
    } else {
      onBookService(selectedObjects[0].service);
    }
  };

  const handleQuickSingleOrGroupBook = (service: ServiceDefinition) => {
    if (selectedServiceIds.length > 0 && onBookMultipleServices) {
      const mergedIds = selectedServiceIds.includes(service.id)
        ? selectedServiceIds
        : [...selectedServiceIds, service.id];
      const items = services
        .filter((s) => mergedIds.includes(s.id))
        .map((s) => ({ service: s, units: s.minUnits || 1 }));
      onBookMultipleServices(items);
      return;
    }
    onBookService(service);
  };

  const discountPercent = currentTierConfig?.discountPercent || 5;
  const selectedCount = selectedServiceIds.length;

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {notice && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold shadow-md animate-fade-in ${
            notice.type === 'success'
              ? 'bg-emerald-600 text-white'
              : 'bg-red-600 text-white'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Top Glass Hero Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 rounded-3xl p-5 sm:p-6 text-white border border-emerald-700/60 shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              {language === 'hi' ? 'KrishNova कृषि यंत्र बेड़ा' : 'KrishNova Fleet Services'}
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-1">
              {t('services.title')}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-2xl">
              {isAdmin
                ? t('services.subtitle')
                : language === 'hi'
                ? 'एक या एक से अधिक कृषि यंत्र चुनें और साथ में बुक करें — सदस्यता छूट स्वतः लागू होगी।'
                : 'Select one or multiple machinery services to book together in one schedule with automatic member discounts.'}
            </p>
          </div>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => {
                setAddModalError(null);
                setShowAddModal(true);
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-black text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{t('services.addServiceBtn')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (selectedCount > 0) {
                  handleBookSelectedServices();
                } else if (services[0]) {
                  if (onBookMultipleServices) {
                    onBookMultipleServices([{ service: services[0], units: services[0].minUnits || 1 }]);
                  } else {
                    onBookService(services[0]);
                  }
                }
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-black text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Layers className="w-4 h-4 stroke-[2.25]" />
              <span>
                {selectedCount > 0
                  ? language === 'hi'
                    ? `${selectedCount} यंत्र साथ में बुक करें`
                    : `Book ${selectedCount} Selected Equipment`
                  : language === 'hi'
                  ? 'मल्टी-मशीन बुकिंग खोलें'
                  : 'Book Multiple Equipment'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-Select Helper Strip for Farmers */}
      {!isAdmin && selectedCount > 0 && (
        <div className="glass-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-emerald-400/50 shadow-lg animate-fade-in">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-black text-sm flex items-center justify-center shrink-0 tabular-nums">
              {selectedCount}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-emerald-950 truncate">
                {language === 'hi'
                  ? `${selectedCount} कृषि यंत्र बुकिंग के लिए चुने गए`
                  : `${selectedCount} equipment selected for booking`}
              </p>
              <p className="text-[11px] text-emerald-800 truncate">
                {services
                  .filter((s) => selectedServiceIds.includes(s.id))
                  .map((s) => (language === 'hi' ? s.titleHindi || s.title : s.title))
                  .join(' • ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedServiceIds([])}
              className="min-h-[40px] px-3 py-1.5 rounded-xl neu-btn text-slate-700 text-xs font-bold cursor-pointer"
            >
              {language === 'hi' ? 'हटाएं' : 'Clear'}
            </button>
            <button
              type="button"
              onClick={handleBookSelectedServices}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <span>
                {language === 'hi' ? `${selectedCount} यंत्र बुक करें` : `Book ${selectedCount} Equipment`}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Services Neumorphic Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {services.map((service) => {
          const isEditing = isAdmin && editingPriceServiceId === service.id;
          const isSelected = !isAdmin && selectedServiceIds.includes(service.id);
          const discountedRate = Math.round(
            service.ratePerUnit - (service.ratePerUnit * discountPercent) / 100
          );

          return (
            <div
              key={service.id}
              className={`group rounded-3xl p-4 sm:p-5 flex flex-col justify-between space-y-4 transition ${
                isAdmin
                  ? 'neu-dark text-white'
                  : isSelected
                  ? 'neu-card text-slate-900 ring-2 ring-emerald-500 bg-emerald-50/40'
                  : 'neu-card text-slate-900'
              }`}
            >
              <div>
                <div className="relative">
                  <MachineryVisual
                    serviceId={service.id}
                    title={service.title}
                    imageUrl={service.imageUrl}
                    alt={language === 'hi' ? service.titleHindi || service.title : service.title}
                    className="aspect-[4/3] w-full rounded-2xl"
                    priceText={`₹${service.ratePerUnit.toLocaleString('en-IN')}/${
                      language === 'hi' ? service.unitHindi : service.unit
                    }`}
                    subPriceText={
                      service.isCustomPrice
                        ? language === 'hi'
                          ? 'कस्टम दर'
                          : 'Custom Rate'
                        : `${discountPercent}% OFF`
                    }
                  />
                  {isSelected && (
                    <div className="absolute top-2.5 right-2.5 w-8 h-8 rounded-xl bg-emerald-600 text-white shadow-lg flex items-center justify-center">
                      <Check className="w-5 h-5 stroke-[2.75]" />
                    </div>
                  )}
                </div>

                <div className="mt-3.5">
                  <h3 className="font-extrabold text-base leading-snug">
                    {language === 'hi' ? service.titleHindi || service.title : service.title}
                  </h3>
                  <p
                    className={`text-xs mt-1 leading-relaxed ${
                      isAdmin ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {language === 'hi'
                      ? service.descriptionHindi || service.description
                      : service.description}
                  </p>
                </div>

                {service.featuredEquipments && service.featuredEquipments.length > 0 && (
                  <p
                    className={`mt-3 pt-2.5 border-t text-xs font-mono ${
                      isAdmin
                        ? 'border-slate-700/70 text-emerald-300'
                        : 'border-slate-200/80 text-emerald-900'
                    }`}
                  >
                    {service.featuredEquipments.join(' • ')}
                  </p>
                )}

                <div
                  className={`mt-3 rounded-2xl p-2.5 flex items-center justify-between text-xs tabular-nums ${
                    isAdmin ? 'neu-dark-inset' : 'neu-inset'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-bold">
                    <Tag className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{customer?.tier || 'Nova'}</span>
                  </span>
                  <span className="font-extrabold text-emerald-600">
                    ₹{discountedRate}/{language === 'hi' ? service.unitHindi : service.unit} ({discountPercent}% OFF)
                  </span>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                {isAdmin && isEditing ? (
                  <div className="p-2.5 rounded-2xl neu-dark-inset space-y-2 animate-fade-in">
                    <label className="block text-[11px] font-bold text-slate-300">
                      {language === 'hi'
                        ? `नई कस्टम दर (₹ / ${service.unitHindi})`
                        : `New Custom Rate (₹ / ${service.unit})`}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={tempPrice}
                        onChange={(e) => setTempPrice(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-600 bg-slate-900 text-white text-base sm:text-sm font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdatePrice(service.id)}
                        className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 text-white font-bold text-xs cursor-pointer"
                      >
                        {language === 'hi' ? 'सहेजें' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPriceServiceId(null)}
                        className="min-h-[42px] px-3 rounded-xl bg-slate-700 text-slate-200 text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ) : isAdmin ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPriceServiceId(service.id);
                      setTempPrice(service.ratePerUnit);
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'दर बदलें' : 'Edit Rate'}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSelectService(service.id)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-400'
                          : 'neu-btn text-slate-700 hover:text-emerald-800'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>{language === 'hi' ? 'चयनित' : 'Selected'}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>{language === 'hi' ? 'चुनें' : 'Select'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickSingleOrGroupBook(service)}
                      className="flex-1 min-h-[44px] py-2 px-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>
                        {selectedCount > 0
                          ? language === 'hi'
                            ? 'सभी चुने हुए बुक करें'
                            : 'Book Selected'
                          : t('services.bookWithCustomRate')}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Verified Partner Machines */}
      {!isAdmin && partnerMachines.length > 0 && (
        <div className="space-y-4">
          <div className="px-1">
            <h3 className="font-extrabold text-lg text-slate-900">
              {language === 'hi'
                ? 'सत्यापित पार्टनर मालिकों की लाइव मशीनें'
                : 'Verified Partner Machines Available Now'}
            </h3>
            <p className="text-xs text-slate-600">
              {language === 'hi'
                ? 'स्थानीय मशीन मालिकों द्वारा फोटो व तय दर के साथ प्रकाशित'
                : 'Published directly by verified local machine owners with photos & rates'}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {partnerMachines.map((pm) => {
              const baseMatched = services.find((s) => s.id === pm.serviceCategory);
              const matchedService: ServiceDefinition = baseMatched
                ? {
                    ...baseMatched,
                    unit: pm.unit,
                    unitHindi: getBillingUnitHindi(pm.unit),
                    minUnits: pm.minOrderUnits || baseMatched.minUnits || 1,
                    ratePerUnit: pm.baseRatePerUnit,
                    imageUrl: pm.photoDataUrl || baseMatched.imageUrl,
                  }
                : {
                    id: pm.serviceCategory,
                    title: pm.machineTitle,
                    titleHindi: pm.machineTitle,
                    description: pm.description || pm.brandModel,
                    descriptionHindi: pm.description || pm.brandModel,
                    unit: pm.unit,
                    unitHindi: getBillingUnitHindi(pm.unit),
                    ratePerUnit: pm.baseRatePerUnit,
                    iconName: 'Tractor',
                    imageUrl: pm.photoDataUrl,
                    minUnits: pm.minOrderUnits || 1,
                    featuredEquipments: [pm.brandModel].filter(Boolean),
                  };

              const hasGpsLocation =
                typeof pm.machineLat === 'number' && typeof pm.machineLng === 'number';
              const localizedUnit = getBillingUnitShortLabel(pm.unit, language);

              return (
                <div
                  key={pm.id}
                  className="group neu-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-3">
                    <MachineryVisual
                      serviceId={pm.serviceCategory}
                      title={pm.machineTitle}
                      imageUrl={pm.photoDataUrl}
                      alt={pm.machineTitle}
                      className="aspect-[4/3] w-full rounded-2xl"
                      priceText={`₹${pm.baseRatePerUnit.toLocaleString('en-IN')}/${localizedUnit}`}
                      subPriceText={pm.partnerName}
                    />
                    <div>
                      <div className="text-[11px] font-bold text-emerald-700">
                        {pm.serviceCategory} · {pm.fuelType}
                      </div>
                      <h4 className="font-extrabold text-base text-slate-900 mt-0.5">
                        {pm.machineTitle}
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                        {pm.description ||
                          `${pm.brandModel} · ${
                            pm.fuelIncluded ? 'Fuel Included' : 'Fuel Extra'
                          } · ${pm.operatorIncluded ? 'Operator Included' : 'Machine Only'}`}
                      </p>
                      {(pm.locationLabel || hasGpsLocation) && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] bg-emerald-50/80 border border-emerald-200/80 rounded-xl px-2.5 py-1.5 text-emerald-900">
                          <span className="inline-flex items-center gap-1 font-semibold truncate">
                            <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span className="truncate">
                              {pm.locationLabel ||
                                `${pm.machineLat?.toFixed(4)}, ${pm.machineLng?.toFixed(4)}`}
                            </span>
                          </span>
                          {hasGpsLocation && (
                            <a
                              href={`https://www.google.com/maps?q=${pm.machineLat},${pm.machineLng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-emerald-700 hover:text-emerald-900 underline shrink-0"
                            >
                              {language === 'hi' ? 'लोकेशन देखें' : 'View Map'}
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBookService(matchedService, pm.baseRatePerUnit)}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>
                      {language === 'hi' ? 'यह मशीन बुक करें' : 'Book This Machine'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Price Calculator (Farmer View Only) */}
      {!isAdmin && (
        <div className="neu-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl neu-inset text-amber-700 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                {language === 'hi' ? 'कस्टम दर व बचत कैलकुलेटर' : 'Custom Price & Savings Calculator'}
              </h3>
              <p className="text-xs text-slate-600">
                {language === 'hi'
                  ? 'तय दर और रकबा डालें, तुरंत सदस्य छूट के साथ अंतिम बिल देखें'
                  : 'Enter negotiated price and work units to preview member discount'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-2xl neu-inset text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1.5">
                {language === 'hi' ? 'कृषि सेवा' : 'Service'}
              </label>
              <select
                value={calculatorService.id}
                onChange={(e) => {
                  const s = services.find((srv) => srv.id === e.target.value) || services[0];
                  setCalculatorService(s);
                  setCalcBillingUnit(s.unit);
                  setCalcCustomRate(s.ratePerUnit);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 text-base sm:text-sm"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {language === 'hi' ? s.titleHindi || s.title : s.title} (₹{s.ratePerUnit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1.5">
                {language === 'hi'
                  ? `मात्रा (${getBillingUnitShortLabel(calcBillingUnit, 'hi')})`
                  : `Units (${getBillingUnitShortLabel(calcBillingUnit, 'en')})`}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={calcUnits}
                  onChange={(e) => setCalcUnits(Math.max(1, Number(e.target.value)))}
                  className="w-20 shrink-0 min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 font-bold text-slate-900 bg-white text-base sm:text-sm tabular-nums"
                />
                <select
                  value={calcBillingUnit}
                  onChange={(e) => setCalcBillingUnit(e.target.value)}
                  className="flex-1 min-w-0 min-h-[44px] px-2 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 text-xs"
                >
                  {BILLING_UNITS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {language === 'hi' ? opt.labelHi : opt.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1.5">
                {language === 'hi' ? 'कस्टम दर प्रति इकाई (₹)' : 'Custom Rate (₹)'}
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={calcCustomRate}
                onChange={(e) => setCalcCustomRate(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-amber-300 font-bold text-amber-900 bg-amber-50/70 text-base sm:text-sm tabular-nums"
              />
            </div>

            <div className="glass-card p-3.5 rounded-2xl flex flex-col justify-between gap-2">
              <span className="text-[10px] font-bold uppercase text-emerald-800">
                {language === 'hi' ? `अंतिम राशि (${discountPercent}% छूट सहित)` : `Payable (${discountPercent}% OFF)`}
              </span>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xl font-black text-emerald-900 tabular-nums">
                  ₹
                  {Math.round(
                    calcCustomRate * calcUnits * (1 - discountPercent / 100)
                  ).toLocaleString('en-IN')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const serviceWithChosenUnit: ServiceDefinition = {
                      ...calculatorService,
                      unit: calcBillingUnit,
                      unitHindi: getBillingUnitHindi(calcBillingUnit),
                    };
                    if (onBookMultipleServices) {
                      onBookMultipleServices([
                        {
                          service: serviceWithChosenUnit,
                          units: calcUnits,
                          customRate: calcCustomRate,
                        },
                      ]);
                    } else {
                      onBookService(serviceWithChosenUnit, calcCustomRate);
                    }
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer"
                >
                  {language === 'hi' ? 'बुक करें' : 'Book'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Owner/Admin Only Modal: Add New Service */}
      {isAdmin && showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-lg neu-surface rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl text-slate-900 border border-white/80 space-y-4 max-h-[92dvh] overflow-y-auto animate-slide-up-sheet pb-safe">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    {language === 'hi' ? 'नई कृषि सेवा व दर जोड़ें' : 'Add Machinery Service'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {language === 'hi'
                      ? 'नई मशीनरी व कस्टम मूल्य सूची में जोड़ें'
                      : 'Register new equipment service with custom rate'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-full neu-btn cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddService} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'hi' ? 'सेवा का नाम (English) *' : 'Service Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Laser Land Leveler"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'hi' ? 'सेवा का नाम (हिन्दी)' : 'Title in Hindi'}
                  </label>
                  <input
                    type="text"
                    placeholder="उदा. लेज़र लेवलर"
                    value={newTitleHindi}
                    onChange={(e) => setNewTitleHindi(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'hi' ? 'माप इकाई *' : 'Billing Unit *'}
                  </label>
                  <select
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold text-slate-900"
                  >
                    {BILLING_UNITS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {language === 'hi' ? opt.labelHi : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'hi' ? 'कस्टम दर प्रति इकाई (₹) *' : 'Custom Rate per Unit (₹) *'}
                  </label>
                  <div className="relative">
                    <IndianRupee className="absolute left-3.5 top-3.5 w-4 h-4 text-emerald-700" />
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={newRate || ''}
                      onChange={(e) => setNewRate(Number(e.target.value) || 0)}
                      className="w-full pl-10 pr-3 py-3 rounded-2xl neu-inset font-black text-emerald-800 text-base sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'hi' ? 'मशीनरी मॉडल विवरण' : 'Fleet Equipment Model'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. John Deere 5310 + Rotary Tiller"
                  value={newFleet}
                  onChange={(e) => setNewFleet(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-2xl neu-inset text-base sm:text-sm font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'hi' ? 'मशीनरी फोटो अपलोड करें (वैकल्पिक)' : 'Upload Equipment Photo (Optional)'}
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsCameraCaptureOpen(true)}
                    className="min-h-[44px] px-4 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{language === 'hi' ? 'कैमरा से लें' : 'Capture Photo'}</span>
                  </button>

                  <label className="min-h-[44px] px-4 py-2 rounded-2xl neu-btn text-emerald-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    <span>{language === 'hi' ? 'फोटो चुनें' : 'Choose Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setAddModalError(null);
                        try {
                          const dataUrl = await resizeServicePhoto(file);
                          setNewImageUrl(dataUrl);
                        } catch (err) {
                          setAddModalError(
                            err instanceof Error ? err.message : 'Failed to process photo'
                          );
                        }
                      }}
                    />
                  </label>
                  {newImageUrl && (
                    <div className="flex items-center gap-2">
                      <img
                        src={newImageUrl}
                        alt="Preview"
                        className="w-12 h-9 rounded-lg object-cover border border-emerald-400"
                      />
                      <button
                        type="button"
                        onClick={() => setNewImageUrl('')}
                        className="text-xs font-bold text-red-600 cursor-pointer"
                      >
                        {language === 'hi' ? 'हटाएं' : 'Remove'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {addModalError && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-red-100 border border-red-300 text-xs font-bold text-red-800"
                >
                  {addModalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-2xl neu-btn text-slate-700 font-bold text-xs cursor-pointer"
                >
                  {language === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md cursor-pointer"
                >
                  {submitting
                    ? language === 'hi'
                      ? 'सहेजा जा रहा है...'
                      : 'Saving...'
                    : language === 'hi'
                    ? 'सेवा सुरक्षित करें'
                    : 'Save Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CameraCaptureModal
        isOpen={isCameraCaptureOpen}
        onClose={() => setIsCameraCaptureOpen(false)}
        onCapture={(dataUrl) => {
          setAddModalError(null);
          setNewImageUrl(dataUrl);
        }}
        onNativeFileSelected={async (file) => {
          setAddModalError(null);
          try {
            const dataUrl = await resizeServicePhoto(file);
            setNewImageUrl(dataUrl);
          } catch (err) {
            setAddModalError(
              err instanceof Error ? err.message : 'Failed to process photo'
            );
          }
        }}
      />
    </div>
  );
};
