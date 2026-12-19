import React, { useState, useEffect, useCallback } from 'react';
import { Customer, ServiceDefinition, TierConfig, CouponDefinition, Booking } from '../types.ts';
import { INITIAL_SERVICES, INITIAL_COUPONS } from '../data/initialData.ts';
import {
  Tractor,
  Calendar,
  Clock,
  MapPin,
  LocateFixed,
  Check,
  X,
  FileText,
  Tag,
  IndianRupee,
  SlidersHorizontal,
  RefreshCw,
  Minus,
  Plus,
  Trash2,
  Ticket,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { MachineryVisual } from './MachineryVisual.tsx';
import { BILLING_UNITS, getBillingUnitShortLabel } from '../utils/billingUnits.ts';

export interface BookingCartPrefillItem {
  service: ServiceDefinition;
  units?: number;
  customRate?: number;
}

interface CartEquipmentLine {
  service: ServiceDefinition;
  units: number;
  unit: string;
  useCustomPrice: boolean;
  customRate: number;
}

interface AppliedCouponState {
  code: string;
  title: string;
  titleHindi: string;
  discountAmount: number;
  isSeasonal: boolean;
  seasonLabel?: string;
  seasonLabelHindi?: string;
  source: 'seasonal' | 'gift';
}

interface BookServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer;
  currentTierConfig?: TierConfig;
  initialDate?: string;
  initialUnits?: number;
  initialFieldAddress?: string;
  initialService?: ServiceDefinition;
  initialCustomRate?: number;
  initialServices?: BookingCartPrefillItem[];
  onBookingSuccess: (bookedCount?: number, createdBookings?: Booking[]) => void;
}

export const BookServiceModal: React.FC<BookServiceModalProps> = ({
  isOpen,
  onClose,
  customer,
  currentTierConfig,
  initialDate,
  initialUnits,
  initialFieldAddress,
  initialService,
  initialCustomRate,
  initialServices,
  onBookingSuccess,
}) => {
  const { language } = useLanguage();
  const [services, setServices] = useState<ServiceDefinition[]>(INITIAL_SERVICES);
  const [availableCoupons, setAvailableCoupons] = useState<CouponDefinition[]>(INITIAL_COUPONS);

  const buildInitialCart = (catalog: ServiceDefinition[]): CartEquipmentLine[] => {
    if (initialServices && initialServices.length > 0) {
      return initialServices.map((item) => {
        const matched = catalog.find((s) => s.id === item.service.id);
        const resolvedService = matched
          ? {
              ...matched,
              unit: item.service.unit || matched.unit,
              unitHindi: item.service.unitHindi || matched.unitHindi,
            }
          : item.service;
        return {
          service: resolvedService,
          units: item.units ?? item.service.minUnits ?? 1,
          unit: item.service.unit || resolvedService.unit || 'acres',
          useCustomPrice: Boolean(item.customRate && item.customRate > 0),
          customRate: item.customRate || resolvedService.ratePerUnit,
        };
      });
    }

    const matchedBase =
      initialService && catalog.find((s) => s.id === initialService.id);
    const baseService = initialService
      ? {
          ...(matchedBase || initialService),
          unit: initialService.unit || matchedBase?.unit || 'acres',
          unitHindi: initialService.unitHindi || matchedBase?.unitHindi || 'एकड़',
          ratePerUnit: initialService.ratePerUnit || matchedBase?.ratePerUnit || 1200,
        }
      : catalog[0];

    return [
      {
        service: baseService,
        units: initialUnits ?? baseService.minUnits ?? 2,
        unit: baseService.unit || 'acres',
        useCustomPrice: Boolean(initialCustomRate && initialCustomRate > 0),
        customRate: initialCustomRate || baseService.ratePerUnit,
      },
    ];
  };

  const [selectedItems, setSelectedItems] = useState<CartEquipmentLine[]>(() =>
    buildInitialCart(INITIAL_SERVICES)
  );

  const [date, setDate] = useState<string>(() => {
    if (initialDate) return initialDate;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });

  const [slot, setSlot] = useState<string>('Morning (6 AM - 10 AM)');
  const [fieldAddress, setFieldAddress] = useState<string>(
    () =>
      initialFieldAddress ||
      customer.fullAddress ||
      `${customer.village}, ${customer.district}`
  );
  const [specialInstructions, setSpecialInstructions] = useState<string>('');
  const [fieldCoords, setFieldCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);

  // Coupon & Seasonal Coupon states
  const [couponInput, setCouponInput] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState<boolean>(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchServicesAndCoupons = async () => {
    try {
      const [srvRes, cpnRes] = await Promise.all([fetch('/api/services'), fetch('/api/coupons')]);
      const srvData = await srvRes.json();
      if (srvData.success && Array.isArray(srvData.services) && srvData.services.length > 0) {
        setServices(srvData.services);
        setSelectedItems((prev) =>
          prev.map((line) => {
            const fresh = srvData.services.find((s: ServiceDefinition) => s.id === line.service.id);
            if (!fresh) return line;
            return {
              ...line,
              service: fresh,
              customRate: line.useCustomPrice ? line.customRate : fresh.ratePerUnit,
            };
          })
        );
      }

      const cpnData = await cpnRes.json();
      if (cpnData.success && Array.isArray(cpnData.coupons)) {
        setAvailableCoupons(cpnData.coupons);
      }
    } catch {
      // Offline fallback
    }
  };

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setCouponError(null);
      setAppliedCoupon(null);
      setCouponInput('');
      setFieldAddress(
        initialFieldAddress ||
          customer.fullAddress ||
          `${customer.village}, ${customer.district}`
      );
      setSelectedItems(buildInitialCart(services));
      fetchServicesAndCoupons();
    }
  }, [isOpen, initialService, initialCustomRate, initialServices, customer.fullAddress, customer.village, customer.district]);

  useEffect(() => {
    if (initialDate) setDate(initialDate);
  }, [initialDate]);

  useEffect(() => {
    if (initialFieldAddress) setFieldAddress(initialFieldAddress);
  }, [initialFieldAddress]);

  const discountPercent = customer.cardAccessRevoked
    ? 0
    : currentTierConfig
    ? currentTierConfig.discountPercent
    : 5;

  const lineBreakdowns = selectedItems.map((item) => {
    const effectiveBaseRate =
      item.useCustomPrice && item.customRate > 0 ? item.customRate : item.service.ratePerUnit;
    const subtotal = Math.round(effectiveBaseRate * Math.max(0.5, item.units));
    return {
      ...item,
      effectiveBaseRate,
      subtotal,
    };
  });

  const combinedEstimatedCost = lineBreakdowns.reduce((sum, l) => sum + l.subtotal, 0);
  const combinedDiscountAmount = Math.round((combinedEstimatedCost * discountPercent) / 100);
  const amountAfterTier = Math.max(0, combinedEstimatedCost - combinedDiscountAmount);
  const couponDiscountAmount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const combinedFinalAmount = Math.max(0, amountAfterTier - couponDiscountAmount);

  const validateAndApplyCoupon = useCallback(
    async (rawCode: string, currentAfterTier: number) => {
      const trimmed = rawCode.trim().toUpperCase();
      if (!trimmed) {
        setCouponError(
          language === 'hi'
            ? 'कृपया कूपन या मौसमी ऑफर कोड दर्ज करें।'
            : 'Please enter a coupon or seasonal offer code.'
        );
        return;
      }

      setValidatingCoupon(true);
      setCouponError(null);
      try {
        const res = await fetch('/api/coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: trimmed,
            customerId: customer.id,
            amountAfterTier: currentAfterTier,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.valid || !data.coupon) {
          setAppliedCoupon(null);
          setCouponError(
            language === 'hi'
              ? data.messageHindi || data.message || 'अमान्य कूपन कोड'
              : data.message || 'Invalid coupon code'
          );
          return;
        }
        setCouponInput(data.coupon.code);
        setAppliedCoupon(data.coupon);
      } catch {
        setCouponError(
          language === 'hi' ? 'कूपन जांचने में त्रुटि' : 'Unable to validate coupon right now'
        );
      } finally {
        setValidatingCoupon(false);
      }
    },
    [customer.id, language]
  );

  // Keep applied coupon discount synced whenever equipment units/selection change
  useEffect(() => {
    if (!isOpen || !appliedCoupon) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: appliedCoupon.code,
            customerId: customer.id,
            amountAfterTier,
          }),
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.valid || !data.coupon) {
          setAppliedCoupon(null);
          setCouponError(
            language === 'hi'
              ? data.messageHindi || data.message
              : data.message
          );
        } else if (data.coupon.discountAmount !== appliedCoupon.discountAmount) {
          setAppliedCoupon(data.coupon);
        }
      } catch {
        // Ignore offline errors
      }
    })();
    return () => {
      active = false;
    };
  }, [amountAfterTier, isOpen]);

  if (!isOpen) return null;

  const toggleEquipmentInCart = (srv: ServiceDefinition) => {
    setError(null);
    setSelectedItems((prev) => {
      const exists = prev.some((item) => item.service.id === srv.id);
      if (exists) {
        if (prev.length === 1) {
          return prev;
        }
        return prev.filter((item) => item.service.id !== srv.id);
      }
      return [
        ...prev,
        {
          service: srv,
          units: srv.minUnits || 1,
          unit: srv.unit || 'acres',
          useCustomPrice: false,
          customRate: srv.ratePerUnit,
        },
      ];
    });
  };

  const removeEquipmentLine = (serviceId: string) => {
    setSelectedItems((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.service.id !== serviceId);
    });
  };

  const updateLineUnits = (serviceId: string, newUnits: number) => {
    const safeUnits = Math.max(0.5, Math.min(2000, Number.isFinite(newUnits) ? newUnits : 1));
    setSelectedItems((prev) =>
      prev.map((item) => (item.service.id === serviceId ? { ...item, units: safeUnits } : item))
    );
  };

  const updateLineUnitType = (serviceId: string, newUnit: string) => {
    setSelectedItems((prev) =>
      prev.map((item) => (item.service.id === serviceId ? { ...item, unit: newUnit } : item))
    );
  };

  const toggleLineCustomPrice = (serviceId: string, checked: boolean) => {
    setSelectedItems((prev) =>
      prev.map((item) =>
        item.service.id === serviceId
          ? {
              ...item,
              useCustomPrice: checked,
              customRate: checked ? item.customRate : item.service.ratePerUnit,
            }
          : item
      )
    );
  };

  const updateLineCustomRate = (serviceId: string, newRate: number) => {
    setSelectedItems((prev) =>
      prev.map((item) =>
        item.service.id === serviceId ? { ...item, customRate: Math.max(0, newRate) } : item
      )
    );
  };

  const handleDetectFieldGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError(
        language === 'hi'
          ? 'इस डिवाइस पर GPS उपलब्ध नहीं है।'
          : 'GPS is not supported on this device/browser.'
      );
      return;
    }
    setDetectingGps(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFieldCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setDetectingGps(false);
      },
      (err) => {
        setDetectingGps(false);
        setError(
          language === 'hi'
            ? `GPS प्राप्त नहीं हो सका: ${err.message}`
            : `Unable to read GPS coordinates: ${err.message}`
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItems.length === 0) {
      setError(
        language === 'hi'
          ? 'कम से कम एक कृषि यंत्र चुनें।'
          : 'Please select at least one equipment service.'
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const customerToken = localStorage.getItem('krishnova_customer_token') || '';
      const res = await fetch('/api/bookings/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}),
        },
        body: JSON.stringify({
          customerId: customer.id,
          items: selectedItems.map((item) => ({
            serviceType: item.service.id,
            acresOrHours: Math.max(0.5, item.units),
            unit: item.unit || item.service.unit,
            customRate: item.useCustomPrice && item.customRate > 0 ? item.customRate : undefined,
          })),
          scheduledDate: date,
          scheduledSlot: slot,
          fieldAddress,
          ...(fieldCoords ? { fieldLat: fieldCoords.lat, fieldLng: fieldCoords.lng } : {}),
          specialInstructions: specialInstructions.trim() || undefined,
          couponCode: appliedCoupon?.code || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to place booking');
      }

      onBookingSuccess(data.count || selectedItems.length, data.bookings);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error placing booking');
    } finally {
      setLoading(false);
    }
  };

  const availableGiftCoupons = customer.unlockedGifts.filter((g) => g.status === 'available');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-2xl neu-surface rounded-t-3xl sm:rounded-3xl shadow-2xl border border-white/80 overflow-hidden max-h-[92dvh] flex flex-col animate-slide-up-sheet pb-safe">
        {/* Glass Brand Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 p-5 sm:p-6 text-white relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-white/85 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3 pr-10">
            <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/25 shrink-0">
              <Tractor className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold">
                {language === 'hi'
                  ? 'मल्टी-कृषि यंत्र बुकिंग'
                  : 'Book Multiple Equipment'}
              </h2>
              <p className="text-xs text-emerald-100/90">
                {language === 'hi'
                  ? `एक साथ कई मशीनें चुनें • ${customer.tier} की ${discountPercent}% छूट लागू`
                  : `Select 1 or more machines together • ${discountPercent}% ${customer.tier} discount auto-applied`}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
              {error}
            </div>
          )}

          {/* Multi-Equipment Picker Grid */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  {language === 'hi'
                    ? 'कृषि यंत्र चुनें (एक या अधिक टैप करें) *'
                    : 'Tap to Select Multiple Equipment *'}
                </label>
                <p className="text-[11px] text-slate-500">
                  {language === 'hi'
                    ? 'जरूरत अनुसार एक ही बुकिंग में कई मशीनें जोड़ें या हटाएं'
                    : 'Tap cards to add or remove multiple equipment in this booking'}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-extrabold shrink-0 tabular-nums">
                {selectedItems.length}{' '}
                {language === 'hi' ? 'चयनित' : 'Selected'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {services.map((srv) => {
                const isSelected = selectedItems.some((item) => item.service.id === srv.id);
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => toggleEquipmentInCart(srv)}
                    className={`group relative p-2 rounded-2xl text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-md ring-2 ring-emerald-400'
                        : 'neu-card-sm text-slate-800 hover:bg-white/90'
                    }`}
                  >
                    <div className="relative">
                      <MachineryVisual
                        serviceId={srv.id}
                        title={srv.title}
                        imageUrl={srv.imageUrl}
                        alt={language === 'hi' ? srv.titleHindi || srv.title : srv.title}
                        className="aspect-[4/3] w-full rounded-xl"
                      />
                      <span
                        className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center shadow-sm ${
                          isSelected
                            ? 'bg-white text-emerald-700'
                            : 'bg-slate-950/60 text-white'
                        }`}
                      >
                        {isSelected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Plus className="w-3.5 h-3.5" />}
                      </span>
                    </div>

                    <div className="px-1 pb-0.5">
                      <p className="font-bold text-xs line-clamp-2 leading-snug">
                        {language === 'hi' ? srv.titleHindi || srv.title : srv.title}
                      </p>
                      <div
                        className={`mt-1 text-xs font-black tabular-nums ${
                          isSelected ? 'text-amber-200' : 'text-emerald-800'
                        }`}
                      >
                        ₹{srv.ratePerUnit.toLocaleString('en-IN')}/
                        {language === 'hi' ? srv.unitHindi : srv.unit}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Equipment Cart Rows */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
              {language === 'hi'
                ? `चयनित यंत्र व मात्रा (${selectedItems.length})`
                : `Selected Equipment & Quantities (${selectedItems.length})`}
            </label>

            <div className="space-y-2.5">
              {lineBreakdowns.map((line) => (
                <div
                  key={line.service.id}
                  className="neu-card-sm rounded-2xl p-3.5 space-y-2.5 border border-emerald-200/60"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MachineryVisual
                        serviceId={line.service.id}
                        title={line.service.title}
                        imageUrl={line.service.imageUrl}
                        alt={line.service.title}
                        className="w-16 h-12 rounded-xl shrink-0"
                      />
                      <div className="min-w-0">
                        <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                          {language === 'hi'
                            ? line.service.titleHindi || line.service.title
                            : line.service.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {language === 'hi' ? 'मानक दर:' : 'Standard Rate:'} ₹
                          {line.service.ratePerUnit.toLocaleString('en-IN')}/
                          {language === 'hi' ? line.service.unitHindi : line.service.unit}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-black text-emerald-800 tabular-nums">
                        ₹{line.subtotal.toLocaleString('en-IN')}
                      </span>
                      {selectedItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeEquipmentLine(line.service.id)}
                          aria-label="Remove equipment"
                          className="min-w-[36px] min-h-[36px] rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Units Stepper + Custom Rate Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateLineUnits(line.service.id, Math.max(0.5, line.units - 1))}
                        aria-label="Decrease units"
                        className="min-w-[40px] min-h-[40px] rounded-xl neu-btn text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={0.5}
                        max={2000}
                        step={0.5}
                        required
                        value={line.units}
                        onChange={(e) =>
                          updateLineUnits(line.service.id, parseFloat(e.target.value) || 1)
                        }
                        className="w-20 min-h-[40px] px-2 py-1.5 rounded-xl neu-inset text-center font-extrabold text-slate-900 text-base sm:text-sm tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => updateLineUnits(line.service.id, line.units + 1)}
                        aria-label="Increase units"
                        className="min-w-[40px] min-h-[40px] rounded-xl neu-btn text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      <select
                        value={line.unit}
                        onChange={(e) => updateLineUnitType(line.service.id, e.target.value)}
                        aria-label={language === 'hi' ? 'बिल इकाई' : 'Billing Unit'}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white text-xs font-bold text-slate-800 ml-1"
                      >
                        {BILLING_UNITS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {language === 'hi' ? opt.labelHi : opt.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleLineCustomPrice(line.service.id, !line.useCustomPrice)}
                      className={`min-h-[36px] px-3 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        line.useCustomPrice
                          ? 'bg-amber-500 text-slate-950 shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>
                        {line.useCustomPrice
                          ? language === 'hi'
                            ? 'कस्टम दर लागू'
                            : 'Custom Rate On'
                          : language === 'hi'
                          ? 'कस्टम दर'
                          : 'Custom Rate'}
                      </span>
                    </button>
                  </div>

                  {line.useCustomPrice && (
                    <div className="pt-2 border-t border-slate-200/70 flex items-center gap-2 animate-fade-in">
                      <label className="text-[11px] font-bold text-amber-900 shrink-0">
                        {language === 'hi' ? 'तय दर (₹):' : 'Agreed Rate (₹):'}
                      </label>
                      <div className="relative flex-1 max-w-[160px]">
                        <IndianRupee className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-amber-600" />
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={line.customRate}
                          onChange={(e) =>
                            updateLineCustomRate(line.service.id, Number(e.target.value) || 0)
                          }
                          className="w-full pl-7 pr-2.5 py-1.5 rounded-xl border border-amber-300 font-extrabold text-slate-900 bg-white text-base sm:text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Date, Slot & Field Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {language === 'hi' ? 'बुकिंग तारीख *' : 'Scheduled Date *'}
              </label>
              <div className="relative">
                <Calendar className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full pl-10 pr-3 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {language === 'hi' ? 'समय स्लॉट *' : 'Preferred Slot *'}
              </label>
              <div className="relative">
                <Clock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                <select
                  value={slot}
                  onChange={(e) => setSlot(e.target.value)}
                  className="w-full pl-10 pr-3 py-3 rounded-2xl neu-inset text-base sm:text-sm font-semibold text-slate-900"
                >
                  <option value="Morning (6 AM - 10 AM)">
                    {language === 'hi' ? 'सुबह (6 AM - 10 AM)' : 'Morning (6 AM - 10 AM)'}
                  </option>
                  <option value="Day (10 AM - 2 PM)">
                    {language === 'hi' ? 'दोपहर (10 AM - 2 PM)' : 'Day (10 AM - 2 PM)'}
                  </option>
                  <option value="Afternoon (2 PM - 6 PM)">
                    {language === 'hi' ? 'शाम (2 PM - 6 PM)' : 'Afternoon (2 PM - 6 PM)'}
                  </option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {language === 'hi' ? 'खेत का स्थान *' : 'Field Location *'}
                </label>
                <button
                  type="button"
                  onClick={handleDetectFieldGps}
                  disabled={detectingGps}
                  className="text-[11px] font-extrabold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>
                    {detectingGps
                      ? '...'
                      : fieldCoords
                      ? language === 'hi'
                        ? 'GPS पिन संलग्न ✓'
                        : 'GPS Attached ✓'
                      : language === 'hi'
                      ? 'GPS पिन जोड़ें'
                      : 'Attach GPS Pin'}
                  </span>
                </button>
              </div>
              <div className="relative">
                <MapPin className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={fieldAddress}
                  onChange={(e) => setFieldAddress(e.target.value)}
                  placeholder={language === 'hi' ? 'खेत या चक संख्या' : 'Plot or landmark'}
                  className="w-full pl-10 pr-3 py-3 rounded-2xl neu-inset text-base sm:text-sm font-medium text-slate-900"
                />
              </div>
              {fieldCoords && (
                <p className="text-[10px] font-mono text-emerald-700 mt-1 tabular-nums">
                  GPS: {fieldCoords.lat.toFixed(5)}, {fieldCoords.lng.toFixed(5)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {language === 'hi' ? 'विशेष निर्देश (वैकल्पिक)' : 'Notes (Optional)'}
              </label>
              <div className="relative">
                <FileText className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder={
                    language === 'hi' ? 'उदा. गहरी जुताई चाहिए' : 'Any special instructions'
                  }
                  className="w-full pl-10 pr-3 py-3 rounded-2xl neu-inset text-base sm:text-sm font-medium text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Coupon Code & Seasonal Coupon Code Section */}
          <div className="glass-card rounded-2xl p-4 space-y-3 border border-amber-300/60">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
                  <Ticket className="w-4 h-4" />
                </div>
                <div>
                  <label className="text-xs font-extrabold text-slate-900 block">
                    {language === 'hi'
                      ? 'कूपन कोड या मौसमी ऑफर कोड'
                      : 'Coupon Code or Seasonal Offer Code'}
                  </label>
                  <p className="text-[11px] text-slate-500">
                    {language === 'hi'
                      ? 'अतिरिक्त छूट के लिए कोड डालें या नीचे से मौसमी ऑफर चुनें'
                      : 'Enter a promo/seasonal coupon or tap an active seasonal offer below'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold uppercase text-slate-500">
                {language === 'hi' ? 'वैकल्पिक' : 'Optional'}
              </span>
            </div>

            {appliedCoupon ? (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-3 animate-fade-in">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-black text-xs text-emerald-900 bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                      {appliedCoupon.code}
                    </span>
                    {appliedCoupon.isSeasonal && (
                      <span className="text-[10px] font-bold text-amber-800 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-600" />
                        {language === 'hi'
                          ? appliedCoupon.seasonLabelHindi || 'मौसमी कूपन'
                          : appliedCoupon.seasonLabel || 'Seasonal Offer'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-emerald-800 mt-1">
                    {language === 'hi' ? appliedCoupon.titleHindi : appliedCoupon.title} •{' '}
                    <span className="font-black">
                      -₹{appliedCoupon.discountAmount.toLocaleString('en-IN')}{' '}
                      {language === 'hi' ? 'बचत' : 'Saved'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                    setCouponError(null);
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                >
                  {language === 'hi' ? 'हटाएं' : 'Remove'}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    if (couponError) setCouponError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      validateAndApplyCoupon(couponInput, amountAfterTier);
                    }
                  }}
                  placeholder={
                    language === 'hi'
                      ? 'कोड दर्ज करें (जैसे RABI2026)'
                      : 'Enter coupon / seasonal code (e.g. RABI2026)'
                  }
                  className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl neu-inset font-mono font-bold text-slate-900 uppercase text-base sm:text-sm"
                />
                <button
                  type="button"
                  disabled={validatingCoupon}
                  onClick={() => validateAndApplyCoupon(couponInput, amountAfterTier)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shadow-sm cursor-pointer shrink-0"
                >
                  {validatingCoupon
                    ? '...'
                    : language === 'hi'
                    ? 'लागू करें'
                    : 'Apply'}
                </button>
              </div>
            )}

            {couponError && (
              <p className="text-xs font-semibold text-red-600 animate-fade-in">{couponError}</p>
            )}

            {/* Quick-Tap Seasonal Coupons & Member Gift Codes */}
            {!appliedCoupon && (availableCoupons.length > 0 || availableGiftCoupons.length > 0) && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  {language === 'hi'
                    ? 'उपलब्ध मौसमी व विशेष कूपन (टैप कर लागू करें):'
                    : 'Available Seasonal & Promo Coupons (Tap to Apply):'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableCoupons.map((cpn) => (
                    <button
                      key={cpn.id}
                      type="button"
                      onClick={() => validateAndApplyCoupon(cpn.code, amountAfterTier)}
                      className="text-left p-2.5 rounded-xl neu-card-sm hover:bg-white border border-amber-200/70 transition cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-black text-xs text-emerald-900">
                            {cpn.code}
                          </span>
                          {cpn.isSeasonal && (
                            <span className="text-[10px] font-bold text-amber-700 truncate">
                              • {language === 'hi' ? cpn.seasonLabelHindi || 'मौसमी' : cpn.seasonLabel || 'Seasonal'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 truncate">
                          {language === 'hi' ? cpn.titleHindi : cpn.title}
                        </p>
                      </div>
                      <span className="text-[11px] font-extrabold text-emerald-700 shrink-0">
                        {cpn.discountType === 'percent'
                          ? `${cpn.discountValue}% OFF`
                          : `₹${cpn.discountValue} OFF`}
                      </span>
                    </button>
                  ))}

                  {availableGiftCoupons.map((gift) => (
                    <button
                      key={gift.id}
                      type="button"
                      onClick={() => validateAndApplyCoupon(gift.code, amountAfterTier)}
                      className="text-left p-2.5 rounded-xl neu-card-sm hover:bg-white border border-emerald-200 transition cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-black text-xs text-emerald-900 block">
                          {gift.code}
                        </span>
                        <p className="text-[11px] text-slate-600 truncate">
                          {language === 'hi' ? gift.titleHindi || gift.title : gift.title}
                        </p>
                      </div>
                      <span className="text-[11px] font-extrabold text-amber-700 shrink-0">
                        ₹{gift.worth} OFF
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Combined Pricing Breakdown */}
          <div className="neu-card-sm rounded-2xl p-4 space-y-2 tabular-nums">
            <div className="space-y-1.5 border-b border-slate-200/70 pb-2">
              {lineBreakdowns.map((line) => (
                <div key={line.service.id} className="flex items-center justify-between text-xs text-slate-600">
                  <span className="truncate pr-2">
                    {language === 'hi' ? line.service.titleHindi || line.service.title : line.service.title} ({line.units}{' '}
                    {getBillingUnitShortLabel(line.unit, language)} × ₹
                    {line.effectiveBaseRate})
                  </span>
                  <span className="font-bold text-slate-800 shrink-0">
                    ₹{line.subtotal.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>{language === 'hi' ? 'कुल अनुमानित मूल्य' : 'Subtotal'}</span>
              <span className="font-bold text-slate-800">
                ₹{combinedEstimatedCost.toLocaleString('en-IN')}
              </span>
            </div>

            <div
              className={`flex items-center justify-between text-xs font-bold ${
                customer.cardAccessRevoked ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" />
                <span>
                  {customer.cardAccessRevoked
                    ? language === 'hi'
                      ? `${customer.tier} (0% — कार्ड एक्सेस बंद)`
                      : `${customer.tier} (0% — Card Suspended)`
                    : `${customer.tier} (${discountPercent}% OFF)`}
                </span>
              </span>
              <span>-₹{combinedDiscountAmount.toLocaleString('en-IN')}</span>
            </div>

            {appliedCoupon && couponDiscountAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-amber-700 font-bold">
                <span className="flex items-center gap-1.5">
                  <Ticket className="w-3.5 h-3.5" />
                  <span>
                    {language === 'hi' ? 'कूपन छूट' : 'Coupon'} ({appliedCoupon.code})
                  </span>
                </span>
                <span>-₹{couponDiscountAmount.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div className="pt-2 border-t border-slate-300/60 flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold text-slate-800">
                  {language === 'hi' ? 'अनुमानित कुल राशि' : 'Estimated Total'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {language === 'hi' ? 'कार्य सत्यापन पर देय' : 'Payable upon verification'}
                </p>
              </div>
              <span className="text-2xl font-black text-emerald-800">
                ₹{combinedFinalAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
          >
            {loading ? (
              <RefreshCw className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Check className="w-5 h-5" />
                <span>
                  {selectedItems.length > 1
                    ? language === 'hi'
                      ? `${selectedItems.length} यंत्रों की बुकिंग पक्की करें`
                      : `Confirm Booking (${selectedItems.length} Equipment)`
                    : language === 'hi'
                    ? 'बुकिंग पक्की करें'
                    : 'Confirm Booking'}
                </span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
