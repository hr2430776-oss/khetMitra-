import React, { useState, useEffect } from 'react';
import {
  Customer,
  Booking,
  TierConfig,
  GiftCatalogItem,
  CouponDefinition,
  BusinessStats,
  MembershipTier,
  PartnerOwner,
  PartnerMachineListing,
  CropListing,
  CropBuyer,
  CropPurchaseInquiry,
  BookingTrackingPhase,
  SupportContact,
} from '../types.ts';
import { DigitalMembershipCard } from './DigitalMembershipCard.tsx';
import { ServicesCatalogView } from './ServicesCatalogView.tsx';
import { HowToOperateChart } from './HowToOperateChart.tsx';
import { MachineryLiveTrackingMap } from './MachineryLiveTrackingMap.tsx';
import { useLiveLocationBroadcaster } from '../utils/liveLocationSender.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { LanguageToggle } from './LanguageToggle.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { MachineryVisual } from './MachineryVisual.tsx';
import { useFirebaseSync } from '../context/FirebaseContext.tsx';
import { CloudSyncBanner } from './CloudSyncBanner.tsx';
import {
  Tractor,
  Users,
  CalendarCheck,
  CheckCircle,
  Search,
  ShieldCheck,
  Gift,
  Sliders,
  RefreshCw,
  Plus,
  X,
  Terminal,
  Server,
  Cloud,
  Check,
  QrCode,
  LogOut,
  MapPin,
  KeyRound,
  Lock,
  CheckCircle2,
  User,
  BookOpen,
  Ticket,
  Building2,
  Clock,
  XCircle,
  Wheat,
  Store,
  Navigation,
  Radio,
  LocateFixed,
  ShieldOff,
  Trash2,
  Headset,
} from 'lucide-react';

interface AdminDashboardProps {
  onLogout: () => void;
  onRefreshData: () => void;
  onSwitchToCustomer?: () => void;
  tiers: TierConfig[];
  onTierPromoted?: (
    customer: Customer,
    oldTier: MembershipTier,
    newTier: MembershipTier,
    reward?: string
  ) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onLogout,
  onRefreshData,
  onSwitchToCustomer,
  tiers,
  onTierPromoted,
}) => {
  const { language } = useLanguage();
  const { syncFleetToCloud } = useFirebaseSync();
  const [activeTab, setActiveTab] = useState<
    'customers' | 'bookings' | 'partners' | 'fairprice' | 'scanner' | 'tiers' | 'gifts' | 'services' | 'deploy'
  >('bookings');

  const [stats, setStats] = useState<BusinessStats | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [partners, setPartners] = useState<PartnerOwner[]>([]);
  const [allPartnerMachines, setAllPartnerMachines] = useState<PartnerMachineListing[]>([]);
  const [partnerNoteMap, setPartnerNoteMap] = useState<Record<string, string>>({});
  const [machinePriceNoteMap, setMachinePriceNoteMap] = useState<Record<string, string>>({});
  const [machineApprovedRateMap, setMachineApprovedRateMap] = useState<Record<string, string>>({});
  const [verifyingMachineId, setVerifyingMachineId] = useState<string | null>(null);
  const [fairPriceCrops, setFairPriceCrops] = useState<CropListing[]>([]);
  const [fairPriceBuyers, setFairPriceBuyers] = useState<CropBuyer[]>([]);
  const [fairPriceInquiries, setFairPriceInquiries] = useState<CropPurchaseInquiry[]>([]);
  const [fairPriceNoteMap, setFairPriceNoteMap] = useState<Record<string, string>>({});
  const [gifts, setGifts] = useState<GiftCatalogItem[]>([]);
  const [coupons, setCoupons] = useState<CouponDefinition[]>([]);
  const [pendingOtps, setPendingOtps] = useState<
    Array<{ mobile: string; otp: string; expiresAt: number }>
  >([]);
  const [smsConfigured, setSmsConfigured] = useState<boolean>(false);
  const [smsProvider, setSmsProvider] = useState<'fast2sms' | 'twilio' | 'none'>('none');
  const [lastSmsError, setLastSmsError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Search & Filter
  const [customerSearch, setCustomerSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string>('all');

  // Modals & Drawers
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [pendingTierOverride, setPendingTierOverride] = useState<MembershipTier | null>(null);
  const [cardRevokeReason, setCardRevokeReason] = useState('');
  const [togglingCardAccessId, setTogglingCardAccessId] = useState<string | null>(null);
  const [verifyingBooking, setVerifyingBooking] = useState<Booking | null>(null);
  const [assigningOperatorBooking, setAssigningOperatorBooking] = useState<Booking | null>(null);
  const [trackingBookingId, setTrackingBookingId] = useState<string | null>(null);
  const [editingTier, setEditingTier] = useState<TierConfig | null>(null);
  const [isAddGiftOpen, setIsAddGiftOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const trackedBooking = bookings.find((b) => b.id === trackingBookingId) || null;
  const adminBroadcaster = useLiveLocationBroadcaster(
    () => localStorage.getItem('krishnova_admin_token') || ''
  );

  // Field Scanner
  const [scannerCode, setScannerCode] = useState('');
  const [scannedCustomer, setScannedCustomer] = useState<Customer | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);

  // Verification Form states (no hardcoded person names)
  const [actualUnits, setActualUnits] = useState<number>(0);
  const [actualAmount, setActualAmount] = useState<number>(0);
  const [verifiedBy, setVerifiedBy] = useState('');
  const [techNotes, setTechNotes] = useState('');
  const [verifyingProcess, setVerifyingProcess] = useState(false);

  // Operator Assign Form states (no hardcoded demo driver/plate)
  const [operatorName, setOperatorName] = useState('');
  const [operatorPhone, setOperatorPhone] = useState('');
  const [operatorFleet, setOperatorFleet] = useState('');
  const [operatorReg, setOperatorReg] = useState('');

  // New Gift states
  const [newGiftTitle, setNewGiftTitle] = useState('');
  const [newGiftHindi, setNewGiftHindi] = useState('');
  const [newGiftMinTier, setNewGiftMinTier] = useState<MembershipTier>('Silver');
  const [newGiftCode, setNewGiftCode] = useState('KM-GIFT');
  const [newGiftWorth, setNewGiftWorth] = useState(1500);
  const [confirmRemoveGiftId, setConfirmRemoveGiftId] = useState<string | null>(null);
  const [removingGiftId, setRemovingGiftId] = useState<string | null>(null);

  // Seasonal & Promo Coupon states
  const [isAddCouponOpen, setIsAddCouponOpen] = useState(false);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponTitle, setNewCouponTitle] = useState('');
  const [newCouponTitleHi, setNewCouponTitleHi] = useState('');
  const [newCouponDiscountType, setNewCouponDiscountType] = useState<'percent' | 'flat'>('percent');
  const [newCouponValue, setNewCouponValue] = useState<number>(10);
  const [newCouponMaxDiscount, setNewCouponMaxDiscount] = useState<number>(500);
  const [newCouponMinOrder, setNewCouponMinOrder] = useState<number>(1500);
  const [newCouponSeasonal, setNewCouponSeasonal] = useState<boolean>(true);
  const [newCouponSeasonLabel, setNewCouponSeasonLabel] = useState('Rabi Season');

  // Admin Change Password states
  const [adminEmail, setAdminEmail] = useState('');
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [passwordChangeLoading, setPasswordChangeLoading] = useState(false);
  const [passwordChangeMsg, setPasswordChangeMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Customer Care Contact states
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [supportName, setSupportName] = useState('');
  const [supportNameHindi, setSupportNameHindi] = useState('');
  const [supportMobile, setSupportMobile] = useState('');
  const [supportWhatsapp, setSupportWhatsapp] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportSaving, setSupportSaving] = useState(false);
  const [supportSaveMsg, setSupportSaveMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeMsg(null);
    if (newAdminPassword !== confirmAdminPassword) {
      setPasswordChangeMsg({
        type: 'error',
        text:
          language === 'hi'
            ? 'नया पासवर्ड और पुष्टि पासवर्ड मेल नहीं खाते'
            : 'New password and confirm password do not match',
      });
      return;
    }
    if (newAdminPassword.trim().length < 4) {
      setPasswordChangeMsg({
        type: 'error',
        text:
          language === 'hi'
            ? 'नया पासवर्ड कम से कम 4 अक्षरों का होना चाहिए'
            : 'New password must be at least 4 characters',
      });
      return;
    }
    setPasswordChangeLoading(true);
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          currentPassword: currentAdminPassword,
          newPassword: newAdminPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to update password');
      }
      setPasswordChangeMsg({
        type: 'success',
        text:
          language === 'hi'
            ? 'एडमिन पासवर्ड सफलतापूर्वक बदल दिया गया।'
            : 'Admin password updated successfully.',
      });
      setCurrentAdminPassword('');
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      setTimeout(() => {
        setIsChangePasswordOpen(false);
        setPasswordChangeMsg(null);
      }, 1500);
    } catch (err) {
      setPasswordChangeMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error updating password',
      });
    } finally {
      setPasswordChangeLoading(false);
    }
  };

  const openSupportContactModal = async () => {
    setSupportSaveMsg(null);
    setIsSupportModalOpen(true);
    try {
      const res = await fetch('/api/support-contact');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.supportContact) {
          const sc = data.supportContact as SupportContact;
          setSupportName(sc.name || '');
          setSupportNameHindi(sc.nameHindi || '');
          setSupportMobile(sc.mobile || '');
          setSupportWhatsapp(sc.whatsappNumber || '');
          setSupportEmail(sc.email || '');
        }
      }
    } catch {
      // Keep current field values if fetch fails
    }
  };

  const handleSaveSupportContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportSaveMsg(null);
    setSupportSaving(true);
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch('/api/admin/support-contact', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          name: supportName.trim(),
          nameHindi: supportNameHindi.trim() || supportName.trim(),
          mobile: supportMobile.trim(),
          whatsappNumber: supportWhatsapp.trim(),
          email: supportEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to update customer care details');
      }
      window.dispatchEvent(
        new CustomEvent('krishnova-support-contact-updated', { detail: data.supportContact })
      );
      setSupportSaveMsg({
        type: 'success',
        text:
          language === 'hi'
            ? 'कस्टमर केयर विवरण सफलतापूर्वक अपडेट हुए।'
            : 'Customer care details updated successfully.',
      });
      showToast(
        'success',
        language === 'hi' ? 'कस्टमर केयर विवरण सहेजे गए।' : 'Customer care details saved.'
      );
      setTimeout(() => {
        setIsSupportModalOpen(false);
        setSupportSaveMsg(null);
      }, 1200);
    } catch (err) {
      setSupportSaveMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error updating customer care details',
      });
    } finally {
      setSupportSaving(false);
    }
  };

  const fetchAdminData = async () => {
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const authHeaders: HeadersInit = adminToken ? { Authorization: `Bearer ${adminToken}` } : {};
      const [
        statsRes,
        custRes,
        bookRes,
        giftsRes,
        couponsRes,
        otpRes,
        partnersRes,
        fairPriceRes,
        accountRes,
      ] = await Promise.all([
        fetch('/api/stats', { headers: authHeaders }),
        fetch('/api/customers', { headers: authHeaders }),
        fetch('/api/bookings', { headers: authHeaders }),
        fetch('/api/gifts', { headers: authHeaders }),
        fetch('/api/coupons?includeInactive=true', { headers: authHeaders }),
        adminToken
          ? fetch('/api/admin/pending-otps', { headers: authHeaders })
          : Promise.resolve(null),
        adminToken
          ? fetch('/api/admin/partners', { headers: authHeaders })
          : Promise.resolve(null),
        adminToken
          ? fetch('/api/admin/fairprice', { headers: authHeaders })
          : Promise.resolve(null),
        adminToken
          ? fetch('/api/admin/account', { headers: authHeaders })
          : Promise.resolve(null),
      ]);

      const statsData = await statsRes.json();
      const custData = await custRes.json();
      const bookData = await bookRes.json();
      const giftsData = await giftsRes.json();
      const couponsData = await couponsRes.json();

      if (statsData.success) setStats(statsData.stats);
      if (custData.success) setCustomers(custData.customers);
      if (bookData.success) setBookings(bookData.bookings);
      if (giftsData.success) setGifts(giftsData.gifts);
      if (couponsData.success) setCoupons(couponsData.coupons);

      if (otpRes && otpRes.ok) {
        const otpData = await otpRes.json();
        if (otpData.success) {
          setSmsConfigured(Boolean(otpData.smsConfigured));
          setSmsProvider(otpData.smsProvider || 'none');
          setLastSmsError(
            otpData.lastSmsDiagnostic && !otpData.lastSmsDiagnostic.ok
              ? otpData.lastSmsDiagnostic.error || null
              : null
          );
          setPendingOtps(otpData.pendingOtps || []);
        }
      }

      if (partnersRes && partnersRes.ok) {
        const partnersData = await partnersRes.json();
        if (partnersData.success) {
          setPartners(partnersData.partners || []);
          setAllPartnerMachines(partnersData.allPartnerMachines || []);
        }
      }

      if (fairPriceRes && fairPriceRes.ok) {
        const fpData = await fairPriceRes.json();
        if (fpData.success) {
          setFairPriceCrops(fpData.crops || []);
          setFairPriceBuyers(fpData.buyers || []);
          setFairPriceInquiries(fpData.inquiries || []);
        }
      }

      if (accountRes && accountRes.ok) {
        const accData = await accountRes.json();
        if (accData.success && accData.admin?.email) {
          setAdminEmail(accData.admin.email);
        }
      }
    } catch (err) {
      console.error('Failed to load admin data:', err);
    }
  };

  const handleVerifyPartner = async (
    partnerId: string,
    status: 'verified' | 'rejected' | 'pending'
  ) => {
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/admin/partners/${partnerId}/verify`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status,
          note: partnerNoteMap[partnerId]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Verification update failed');
      await fetchAdminData();
      syncFleetToCloud().catch(() => {});
      showToast(
        'success',
        status === 'verified'
          ? language === 'hi'
            ? 'पार्टनर प्रोफ़ाइल सत्यापित हुई — अब मालिक लॉगिन कर सकते हैं।'
            : 'Partner owner profile verified! Owner can now sign in to Partner App.'
          : language === 'hi'
          ? 'पार्टनर स्थिति अपडेट की गई।'
          : `Partner status updated to ${status}.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update partner');
    }
  };

  const handleVerifyMachinePrice = async (
    machineId: string,
    status: 'verified' | 'rejected' | 'pending'
  ) => {
    setVerifyingMachineId(machineId);
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const rawApproved = machineApprovedRateMap[machineId]?.trim();
      const res = await fetch(`/api/admin/partner-machines/${encodeURIComponent(machineId)}/verify-price`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          status,
          note: machinePriceNoteMap[machineId]?.trim() || undefined,
          ...(rawApproved ? { approvedRate: Number(rawApproved) } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Price verification update failed');
      }
      await fetchAdminData();
      onRefreshData();
      showToast(
        'success',
        status === 'verified'
          ? language === 'hi'
            ? 'मशीन मूल्य सत्यापित हुआ — अब यह किसानों को दिखेगी।'
            : 'Machine price verified and approved for farmers!'
          : language === 'hi'
          ? 'मशीन मूल्य अस्वीकार किया गया।'
          : `Machine price marked as ${status}.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to verify machine price');
    } finally {
      setVerifyingMachineId(null);
    }
  };

  const handleVerifyCrop = async (
    cropId: string,
    status: 'verified' | 'rejected' | 'pending'
  ) => {
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/admin/fairprice/crops/${cropId}/verify`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status,
          note: fairPriceNoteMap[`crop-${cropId}`]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Crop verification update failed');
      await fetchAdminData();
      showToast(
        'success',
        status === 'verified'
          ? language === 'hi'
            ? 'फसल लॉट सत्यापित और खरीदारों/मिलों के लिए लाइव किया गया!'
            : 'Crop lot verified & published for buyers and Govt mills!'
          : language === 'hi'
          ? 'फसल स्थिति अपडेट की गई।'
          : `Crop listing updated to ${status}.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update crop');
    }
  };

  const handleVerifyBuyer = async (
    buyerId: string,
    status: 'verified' | 'rejected' | 'pending'
  ) => {
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/admin/fairprice/buyers/${buyerId}/verify`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status,
          note: fairPriceNoteMap[`buyer-${buyerId}`]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Buyer verification update failed');
      await fetchAdminData();
      showToast(
        'success',
        status === 'verified'
          ? language === 'hi'
            ? 'खरीदार प्रोफ़ाइल सत्यापित हुई — अब वे किसानों से संपर्क कर सकते हैं।'
            : 'Buyer verified! They can now sign in and contact farmers.'
          : language === 'hi'
          ? 'खरीदार स्थिति अपडेट की गई।'
          : `Buyer status updated to ${status}.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update buyer');
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleScannerLookup = async (codeToLookup?: string) => {
    const code = (codeToLookup || scannerCode).trim();
    if (!code) return;
    setScannerError(null);
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/customers/lookup/${encodeURIComponent(code)}`, {
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Customer pass not found');
      }
      setScannedCustomer(data.customer);
    } catch (err: unknown) {
      setScannerError(err instanceof Error ? err.message : 'Card not found');
      setScannedCustomer(null);
    }
  };

  const handleConfirmVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingBooking) return;

    setVerifyingProcess(true);
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/bookings/${verifyingBooking.id}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          verifiedBy: verifiedBy.trim() || 'Admin Inspector',
          actualWorkUnits: actualUnits,
          actualAmountCharged: actualAmount,
          technicianNotes: techNotes.trim() || 'Field work verified on farm.',
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Verification failed');
      }

      setVerifyingBooking(null);
      await fetchAdminData();
      onRefreshData();

      if (data.upgraded && onTierPromoted) {
        onTierPromoted(data.customer, data.oldTier, data.newTier, data.unlockedReward);
      } else {
        showToast(
          'success',
          language === 'hi'
            ? `${data.booking.customerName} की सेवा सत्यापित हुई।`
            : `Service for ${data.booking.customerName} verified.`
        );
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error verifying booking');
    } finally {
      setVerifyingProcess(false);
    }
  };

  const handleAssignOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningOperatorBooking) return;

    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/bookings/${assigningOperatorBooking.id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          status: 'Confirmed',
          assignedOperator: {
            name: operatorName.trim(),
            phone: operatorPhone.trim(),
            equipmentModel: operatorFleet.trim(),
            regNumber: operatorReg.trim().toUpperCase(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);

      setAssigningOperatorBooking(null);
      setOperatorName('');
      setOperatorPhone('');
      setOperatorReg('');
      fetchAdminData();
      onRefreshData();
      showToast(
        'success',
        language === 'hi' ? 'ऑपरेटर व ट्रैक्टर आवंटित।' : 'Operator assigned and dispatched.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error assigning operator');
    }
  };

  const handleQuickStatusChange = async (bookingId: string, newStatus: Booking['status']) => {
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/bookings/${bookingId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        fetchAdminData();
        onRefreshData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveTierConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTier) return;

    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/tiers/${editingTier.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify(editingTier),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);

      setEditingTier(null);
      fetchAdminData();
      onRefreshData();
      showToast(
        'success',
        language === 'hi'
          ? `${editingTier.id} श्रेणी नियम अपडेट हुए।`
          : `${editingTier.id} tier criteria updated.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update tier');
    }
  };

  const handleCreateGift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch('/api/gifts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          title: newGiftTitle,
          titleHindi: newGiftHindi || newGiftTitle,
          description: newGiftTitle,
          descriptionHindi: newGiftHindi || newGiftTitle,
          category: 'Agri Inputs',
          minTier: newGiftMinTier,
          couponCode: newGiftCode,
          worth: Number(newGiftWorth),
          active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);

      setIsAddGiftOpen(false);
      setNewGiftTitle('');
      setNewGiftHindi('');
      fetchAdminData();
      showToast(
        'success',
        language === 'hi' ? 'नया उपहार प्रकाशित हुआ।' : 'New loyalty reward published.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to create gift');
    }
  };

  const handleDeleteGift = async (giftId: string) => {
    setRemovingGiftId(giftId);
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/gifts/${encodeURIComponent(giftId)}`, {
        method: 'DELETE',
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to remove reward');
      }
      setConfirmRemoveGiftId(null);
      await fetchAdminData();
      onRefreshData();
      showToast(
        'success',
        language === 'hi' ? 'पुरस्कार सफलतापूर्वक हटाया गया।' : 'Reward removed from catalog.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to remove reward');
    } finally {
      setRemovingGiftId(null);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch('/api/coupons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          code: newCouponCode.trim().toUpperCase(),
          title: newCouponTitle.trim(),
          titleHindi: newCouponTitleHi.trim() || newCouponTitle.trim(),
          discountType: newCouponDiscountType,
          discountValue: Number(newCouponValue),
          maxDiscount: newCouponDiscountType === 'percent' ? Number(newCouponMaxDiscount) || undefined : undefined,
          minOrderAmount: Number(newCouponMinOrder) || undefined,
          isSeasonal: newCouponSeasonal,
          seasonLabel: newCouponSeasonal ? newCouponSeasonLabel.trim() || 'Seasonal Offer' : undefined,
          seasonLabelHindi: newCouponSeasonal ? 'मौसमी ऑफर' : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to create coupon');
      setIsAddCouponOpen(false);
      setNewCouponCode('');
      setNewCouponTitle('');
      setNewCouponTitleHi('');
      fetchAdminData();
      showToast(
        'success',
        language === 'hi' ? 'मौसमी कूपन प्रकाशित हुआ।' : 'Seasonal/promo coupon published.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to create coupon');
    }
  };

  const handleToggleCoupon = async (couponId: string) => {
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/coupons/${couponId}/toggle`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (data.success) {
        fetchAdminData();
      }
    } catch {
      showToast('error', language === 'hi' ? 'कूपन स्थिति बदलने में त्रुटि' : 'Failed to update coupon');
    }
  };

  const handleManualTierOverride = async (customerId: string, newTier: MembershipTier) => {
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/customers/${customerId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({ tier: newTier }),
      });
      const data = await res.json();
      if (data.success) {
        setSelectedCustomer(data.customer);
        setPendingTierOverride(null);
        fetchAdminData();
        onRefreshData();
        showToast(
          'success',
          language === 'hi' ? `श्रेणी ${newTier} में बदली गई।` : `Tier changed to ${newTier}.`
        );
      }
    } catch {
      showToast('error', language === 'hi' ? 'श्रेणी बदलने में त्रुटि' : 'Failed to override tier');
    }
  };

  const handleToggleCustomerCardAccess = async (
    customerId: string,
    revoke: boolean,
    reason?: string
  ) => {
    setTogglingCardAccessId(customerId);
    try {
      const adminToken = localStorage.getItem('krishnova_admin_token') || '';
      const res = await fetch(`/api/admin/customers/${customerId}/card-access`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          revoked: revoke,
          reason: reason?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to update card access');
      }

      if (selectedCustomer?.id === customerId) {
        setSelectedCustomer(data.customer);
      }
      if (scannedCustomer?.id === customerId) {
        setScannedCustomer(data.customer);
      }
      setCardRevokeReason('');
      await fetchAdminData();
      onRefreshData();
      showToast(
        'success',
        revoke
          ? language === 'hi'
            ? 'किसान का डिजिटल कार्ड एक्सेस बंद कर दिया गया।'
            : 'Farmer digital card access removed.'
          : language === 'hi'
          ? 'किसान का डिजिटल कार्ड एक्सेस बहाल कर दिया गया।'
          : 'Farmer digital card access restored.'
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to update farmer card access'
      );
    } finally {
      setTogglingCardAccessId(null);
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const matchesTier = tierFilter === 'all' || c.tier.toLowerCase() === tierFilter.toLowerCase();
    const q = customerSearch.toLowerCase();
    const matchesSearch =
      !q ||
      c.fullName.toLowerCase().includes(q) ||
      c.mobile.includes(q) ||
      c.membershipId.toLowerCase().includes(q) ||
      c.village.toLowerCase().includes(q) ||
      c.district.toLowerCase().includes(q);
    return matchesTier && matchesSearch;
  });

  const filteredBookings = bookings.filter((b) => {
    if (bookingStatusFilter === 'all') return true;
    return b.status.toLowerCase() === bookingStatusFilter.toLowerCase();
  });

  return (
    <div className="min-h-screen bg-[#081018] text-slate-100 pb-20">
      {/* SINGLE UNIFIED GLASSMORPHIC DARK HEADER */}
      <header className="sticky top-0 z-30 glass-dark pt-safe shadow-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-0.5 border border-amber-500/40 flex items-center justify-center shrink-0">
              <img
                src="/src/assets/images/krishnova_logo_1797645069839.jpg"
                alt="KrishNova Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-sm sm:text-lg text-white leading-none truncate">
                  Krish<span className="text-emerald-400">Nova</span>
                </h1>
                <span className="text-[10px] font-mono uppercase bg-amber-400/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-400/30 font-bold shrink-0">
                  Admin
                </span>
              </div>
              <p className="text-[10px] text-slate-400 hidden sm:block truncate mt-0.5">
                {language === 'hi'
                  ? 'संचालन नियंत्रण एवं किसान सदस्यता प्रबंधन'
                  : 'Fleet Dispatch & Membership Operations'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton compact={true} />
            <LanguageToggle theme="dark" className="border-slate-700 bg-slate-900/80" />

            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              className="min-h-[38px] min-w-[38px] sm:px-3 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              title={language === 'hi' ? 'संचालन चार्ट' : 'Operations Chart'}
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden lg:inline">
                {language === 'hi' ? 'कैसे चलाएं' : 'Guide'}
              </span>
            </button>

            {onSwitchToCustomer && (
              <button
                type="button"
                onClick={onSwitchToCustomer}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                title={language === 'hi' ? 'किसान ऐप देखें' : 'Customer App'}
              >
                <User className="w-4 h-4" />
                <span className="hidden md:inline">
                  {language === 'hi' ? 'किसान ऐप' : 'Farmer View'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                fetchAdminData();
                onRefreshData();
              }}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={openSupportContactModal}
              className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title={language === 'hi' ? 'कस्टमर केयर विवरण' : 'Customer Care Details'}
            >
              <Headset className="w-4 h-4" />
              <span className="hidden xl:inline">
                {language === 'hi' ? 'सहायता' : 'Care'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPasswordChangeMsg(null);
                setIsChangePasswordOpen(true);
              }}
              className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title={language === 'hi' ? 'पासवर्ड बदलें' : 'Change Password'}
            >
              <KeyRound className="w-4 h-4" />
              <span className="hidden xl:inline">
                {language === 'hi' ? 'पासवर्ड बदलें' : 'Password'}
              </span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title={language === 'hi' ? 'लॉगआउट' : 'Exit Admin'}
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">
                {language === 'hi' ? 'बाहर' : 'Exit'}
              </span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="max-w-7xl mx-auto px-3 sm:px-4 flex gap-1 border-t border-slate-800/80 text-xs overflow-x-auto no-scrollbar">
          {[
            {
              id: 'bookings' as const,
              icon: CalendarCheck,
              labelHi: 'बुकिंग व सत्यापन',
              labelEn: 'Bookings',
            },
            {
              id: 'partners' as const,
              icon: Building2,
              labelHi: `पार्टनर सत्यापन (${
                partners.filter((p) => p.verificationStatus === 'pending').length +
                allPartnerMachines.filter((m) => m.priceVerificationStatus === 'pending').length
              })`,
              labelEn: `Partners (${
                partners.filter((p) => p.verificationStatus === 'pending').length +
                allPartnerMachines.filter((m) => m.priceVerificationStatus === 'pending').length
              } Pending)`,
            },
            {
              id: 'fairprice' as const,
              icon: Wheat,
              labelHi: `उचित मूल्य सत्यापन (${
                fairPriceCrops.filter((c) => c.verificationStatus === 'pending').length +
                fairPriceBuyers.filter((b) => b.verificationStatus === 'pending').length
              })`,
              labelEn: `Fair Price (${
                fairPriceCrops.filter((c) => c.verificationStatus === 'pending').length +
                fairPriceBuyers.filter((b) => b.verificationStatus === 'pending').length
              } Pending)`,
            },
            {
              id: 'customers' as const,
              icon: Users,
              labelHi: `किसान (${customers.length})`,
              labelEn: `Farmers (${customers.length})`,
            },
            {
              id: 'services' as const,
              icon: Tractor,
              labelHi: 'सेवाएं व दरें',
              labelEn: 'Services & Prices',
            },
            {
              id: 'scanner' as const,
              icon: QrCode,
              labelHi: 'QR पास जांच',
              labelEn: 'QR Inspector',
            },
            {
              id: 'tiers' as const,
              icon: Sliders,
              labelHi: 'टियर नियम',
              labelEn: 'Tier Rules',
            },
            {
              id: 'gifts' as const,
              icon: Gift,
              labelHi: 'उपहार सूची',
              labelEn: 'Rewards',
            },
            {
              id: 'deploy' as const,
              icon: Cloud,
              labelHi: 'लॉन्च गाइड',
              labelEn: 'Deploy',
            },
          ].map((tab) => {
            const TabIcon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] py-2.5 px-3.5 font-bold border-b-2 whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'border-amber-400 text-amber-400 bg-slate-800/40'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <TabIcon className="w-4 h-4 shrink-0" />
                <span>{language === 'hi' ? tab.labelHi : tab.labelEn}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-3 sm:px-4 pt-5 space-y-6">
        {toast && (
          <div
            className={`p-3.5 rounded-2xl text-xs font-bold shadow-lg animate-fade-in ${
              toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Top KPI Bar */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
            <div className="neu-dark p-4 rounded-2xl">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                {language === 'hi' ? 'कुल किसान' : 'Total Farmers'}
              </span>
              <div className="text-2xl font-black text-white mt-1">{stats.totalCustomers}</div>
            </div>

            <div className="neu-dark p-4 rounded-2xl">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                {language === 'hi' ? 'कुल बुकिंग' : 'Bookings'}
              </span>
              <div className="text-2xl font-black text-white mt-1">{stats.totalBookings}</div>
            </div>

            <div className="neu-dark p-4 rounded-2xl">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                {language === 'hi' ? 'सत्यापित काम' : 'Verified Jobs'}
              </span>
              <div className="text-2xl font-black text-emerald-400 mt-1">
                {stats.verifiedBookings}
              </div>
            </div>

            <div className="neu-dark p-4 rounded-2xl">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                {language === 'hi' ? 'सत्यापित राजस्व' : 'Verified Revenue'}
              </span>
              <div className="text-2xl font-black text-amber-400 mt-1">
                ₹{stats.totalVerifiedRevenue.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="neu-dark p-4 rounded-2xl col-span-2 sm:col-span-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                {language === 'hi' ? 'श्रेणी वितरण' : 'Tier Split'}
              </span>
              <div className="flex items-center gap-2 mt-2 text-xs font-bold">
                <span className="text-[#e0995e]">B:{stats.tierDistribution.Bronze}</span>
                <span className="text-slate-300">S:{stats.tierDistribution.Silver}</span>
                <span className="text-amber-400">G:{stats.tierDistribution.Gold}</span>
                <span className="text-cyan-400">P:{stats.tierDistribution.Platinum}</span>
              </div>
            </div>
          </div>
        )}

        {/* TAB: BOOKINGS */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div className="neu-dark p-4 sm:p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  {language === 'hi' ? 'मशीनरी बुकिंग एवं सत्यापन' : 'Machinery Bookings & Verification'}
                </h3>
                <p className="text-xs text-slate-400">
                  {language === 'hi'
                    ? 'सेवा पूरी होने पर सत्यापित करें — किसान की श्रेणी स्वतः अपग्रेड होगी।'
                    : 'Verify completed field jobs to trigger automated farmer tier upgrades.'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-xs overflow-x-auto no-scrollbar">
                {['all', 'Pending', 'Confirmed', 'In-Progress', 'Completed', 'Verified'].map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setBookingStatusFilter(st)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold transition cursor-pointer capitalize shrink-0 ${
                        bookingStatusFilter === st
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="neu-dark rounded-3xl p-12 text-center text-slate-400">
                <Tractor className="w-12 h-12 mx-auto mb-2 opacity-40" />
                <p className="text-sm font-semibold">
                  {language === 'hi'
                    ? 'अभी कोई बुकिंग उपलब्ध नहीं है।'
                    : 'No bookings recorded yet.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredBookings.map((b) => (
                  <div key={b.id} className="neu-dark rounded-3xl p-4 sm:p-5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono font-bold text-sm text-amber-400">{b.id}</span>
                          <span className="text-xs font-bold text-emerald-300">{b.status}</span>
                          <span className="text-xs text-slate-400 tabular-nums">
                            {b.scheduledDate} • {b.scheduledSlot}
                          </span>
                        </div>

                        <h4 className="font-extrabold text-base text-white">
                          {b.serviceType} ({b.acresOrHours} {b.unit})
                        </h4>

                        <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">{b.customerName}</span>
                          <span className="font-mono text-slate-400">+91 {b.customerMobile}</span>
                          <span className="flex items-center gap-1 text-slate-400">
                            <MapPin className="w-3.5 h-3.5" />
                            {b.customerVillage}, {b.customerDistrict}
                          </span>
                        </div>

                        {b.assignedOperator ? (
                          <div className="text-xs text-slate-300 neu-dark-inset p-2.5 rounded-xl flex items-center gap-2">
                            <Tractor className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span>
                              {b.assignedOperator.equipmentModel} ({b.assignedOperator.regNumber}) •{' '}
                              {b.assignedOperator.name} ({b.assignedOperator.phone})
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-amber-300 bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/20 flex items-center justify-between gap-2">
                            <span>
                              {language === 'hi'
                                ? 'ऑपरेटर आवंटित नहीं हुआ'
                                : 'Operator not assigned'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setAssigningOperatorBooking(b);
                                setOperatorFleet(b.serviceType);
                              }}
                              className="text-amber-300 underline font-bold cursor-pointer shrink-0"
                            >
                              {language === 'hi' ? 'ऑपरेटर चुनें' : 'Assign Driver'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-700/70">
                        <div className="lg:text-right tabular-nums">
                          <span className="text-[11px] text-slate-400 block">
                            {language === 'hi' ? 'बिल राशि' : 'Billed / Est.'}
                          </span>
                          <span className="text-xl font-black text-amber-400">
                            ₹
                            {(
                              b.verification?.actualAmountCharged || b.finalEstimatedAmount
                            ).toLocaleString('en-IN')}
                          </span>
                          {b.couponCode && (
                            <span className="block text-[10px] font-mono font-bold text-emerald-400 mt-0.5">
                              {b.couponCode} (-₹{(b.couponDiscountAmount || 0).toLocaleString('en-IN')})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setTrackingBookingId(b.id)}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>{language === 'hi' ? 'लाइव ट्रैक' : 'Live Track'}</span>
                          </button>

                          {b.status !== 'Verified' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyingBooking(b);
                                setActualUnits(b.acresOrHours);
                                setActualAmount(b.finalEstimatedAmount);
                              }}
                              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <ShieldCheck className="w-4 h-4" />
                              <span>{language === 'hi' ? 'सत्यापित करें' : 'Verify & Upgrade'}</span>
                            </button>
                          )}

                          {b.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => handleQuickStatusChange(b.id, 'Confirmed')}
                              className="min-h-[42px] px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer"
                            >
                              {language === 'hi' ? 'पुष्टि करें' : 'Confirm'}
                            </button>
                          )}

                          {b.status === 'Confirmed' && (
                            <button
                              type="button"
                              onClick={() => handleQuickStatusChange(b.id, 'In-Progress')}
                              className="min-h-[42px] px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs cursor-pointer"
                            >
                              {language === 'hi' ? 'शुरू करें' : 'Start'}
                            </button>
                          )}

                          {b.status === 'In-Progress' && (
                            <button
                              type="button"
                              onClick={() => handleQuickStatusChange(b.id, 'Completed')}
                              className="min-h-[42px] px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer"
                            >
                              {language === 'hi' ? 'पूर्ण चिह्नित' : 'Complete'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: PARTNERS VERIFICATION */}
        {activeTab === 'partners' && (
          <div className="space-y-4">
            <CloudSyncBanner
              onRestored={() => {
                fetchAdminData();
                onRefreshData();
              }}
            />
            <div className="neu-dark p-4 sm:p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  {language === 'hi'
                    ? 'मशीन मालिक (पार्टनर) प्रोफ़ाइल सत्यापन'
                    : 'Machine Owner (Partner) Profile Verification'}
                </h3>
                <p className="text-xs text-slate-400">
                  {language === 'hi'
                    ? 'KrishNova द्वारा सत्यापन मिलने के बाद ही मशीन मालिक पार्टनर ऐप में लॉगिन कर सकेंगे।'
                    : 'Machine owners can sign into the Partner App only after you verify and approve their profile here.'}
                </p>
              </div>
              <button
                type="button"
                onClick={fetchAdminData}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300 flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'रिफ्रेश' : 'Refresh'}</span>
              </button>
            </div>

            {/* Pending Machine Price Verification Queue */}
            {(() => {
              const pendingPriceMachines = allPartnerMachines.filter(
                (m) => m.priceVerificationStatus === 'pending'
              );
              if (pendingPriceMachines.length === 0) return null;
              return (
                <div className="neu-dark rounded-3xl p-4 sm:p-5 border border-amber-500/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm sm:text-base font-extrabold text-amber-300 flex items-center gap-2">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>
                          {language === 'hi'
                            ? `मशीन मूल्य सत्यापन बाकी (${pendingPriceMachines.length})`
                            : `Machine Price Verification Queue (${pendingPriceMachines.length})`}
                        </span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {language === 'hi'
                          ? 'पार्टनर द्वारा प्रकाशित/संशोधित नई दरें जांचें, चाहें तो संशोधित करें और स्वीकार या अस्वीकार करें।'
                          : 'Review newly published or updated machine prices before they appear to farmers.'}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {pendingPriceMachines.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-2xl neu-dark-inset flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <MachineryVisual
                            serviceId={m.serviceCategory}
                            title={m.machineTitle}
                            imageUrl={m.photoDataUrl}
                            alt={m.machineTitle}
                            className="w-16 h-12 rounded-xl shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                              {m.machineTitle}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {m.partnerName} · {m.serviceCategory}
                              {m.regNumber ? ` · ${m.regNumber}` : ''}
                            </div>
                            <div className="text-xs font-black text-amber-400 tabular-nums">
                              {language === 'hi' ? 'प्रस्तावित दर:' : 'Submitted:'} ₹
                              {m.baseRatePerUnit.toLocaleString('en-IN')}/{m.unit}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                          <input
                            type="number"
                            min={1}
                            value={machineApprovedRateMap[m.id] ?? ''}
                            onChange={(e) =>
                              setMachineApprovedRateMap((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            placeholder={`₹ ${m.baseRatePerUnit}`}
                            className="sm:w-28 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white tabular-nums"
                            title={language === 'hi' ? 'वैकल्पिक: संशोधित स्वीकृत दर' : 'Optional: adjust approved rate'}
                          />
                          <input
                            type="text"
                            value={machinePriceNoteMap[m.id] ?? ''}
                            onChange={(e) =>
                              setMachinePriceNoteMap((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            placeholder={language === 'hi' ? 'टिप्पणी (वैकल्पिक)' : 'Note (optional)'}
                            className="sm:w-44 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                          />
                          <button
                            type="button"
                            disabled={verifyingMachineId === m.id}
                            onClick={() => handleVerifyMachinePrice(m.id, 'verified')}
                            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-xs flex items-center justify-center gap-1 cursor-pointer shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{language === 'hi' ? 'स्वीकृत करें' : 'Approve Price'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={verifyingMachineId === m.id}
                            onClick={() => handleVerifyMachinePrice(m.id, 'rejected')}
                            className="min-h-[38px] px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-60 text-rose-300 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer shrink-0"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{language === 'hi' ? 'अस्वीकार' : 'Reject'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {partners.length === 0 ? (
              <div className="neu-dark rounded-3xl p-12 text-center text-slate-400">
                <Building2 className="w-12 h-12 mx-auto mb-2 opacity-40" />
                <p className="text-sm font-semibold">
                  {language === 'hi'
                    ? 'अभी तक कोई पार्टनर प्रोफ़ाइल सबमिट नहीं हुई है।'
                    : 'No machine owner profiles submitted yet.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {partners.map((p) => {
                  const partnerMachines = allPartnerMachines.filter((m) => m.partnerId === p.id);
                  return (
                    <div key={p.id} className="neu-dark rounded-3xl p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-amber-400">{p.id}</span>
                            {p.verificationStatus === 'verified' ? (
                              <span className="font-bold text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {language === 'hi' ? 'सत्यापित (Verified)' : 'Verified'}
                              </span>
                            ) : p.verificationStatus === 'rejected' ? (
                              <span className="font-bold text-rose-400 flex items-center gap-1">
                                <XCircle className="w-3.5 h-3.5" />
                                {language === 'hi' ? 'अस्वीकृत (Declined)' : 'Declined'}
                              </span>
                            ) : (
                              <span className="font-bold text-amber-300 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                {language === 'hi' ? 'सत्यापन बाकी (Pending)' : 'Pending Verification'}
                              </span>
                            )}
                            <span className="text-slate-400">
                              · {partnerMachines.length} {language === 'hi' ? 'लिस्टेड मशीनें' : 'machines listed'}
                              {p.isOnline ? ' · Online' : ''}
                            </span>
                          </div>

                          <h4 className="font-extrabold text-base text-white">
                            {p.businessName} — <span className="text-emerald-300">{p.fullName}</span>
                          </h4>
                          <p className="text-xs text-slate-300">
                            {p.email} · +91 {p.mobile} · {p.village}, {p.district}, {p.state}
                          </p>
                          <p className="text-xs text-slate-400 font-mono">
                            {language === 'hi' ? 'घोषित मशीनें:' : 'Declared Fleet:'}{' '}
                            {p.fleetCountDeclared}
                            {p.documentProofRef
                              ? ` · ${language === 'hi' ? 'प्रमाण रेफरेंस:' : 'Proof Ref:'} ${p.documentProofRef}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={partnerNoteMap[p.id] ?? p.verificationNote ?? ''}
                            onChange={(e) =>
                              setPartnerNoteMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            placeholder={
                              language === 'hi' ? 'सत्यापन टिप्पणी (वैकल्पिक)' : 'Verification note (optional)'
                            }
                            className="px-3 py-2 rounded-xl neu-dark-inset text-base sm:text-xs text-white"
                          />
                          {p.verificationStatus !== 'verified' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyPartner(p.id, 'verified')}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{language === 'hi' ? 'सत्यापित व स्वीकृत करें' : 'Verify & Approve'}</span>
                            </button>
                          )}
                          {p.verificationStatus !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyPartner(p.id, 'rejected')}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>{language === 'hi' ? 'अस्वीकार करें' : 'Decline'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {partnerMachines.length > 0 && (
                        <div className="pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {partnerMachines.map((m) => (
                            <div
                              key={m.id}
                              className="p-2.5 rounded-2xl neu-dark-inset space-y-2"
                            >
                              <div className="flex items-center gap-3">
                                <MachineryVisual
                                  serviceId={m.serviceCategory}
                                  title={m.machineTitle}
                                  imageUrl={m.photoDataUrl}
                                  alt={m.machineTitle}
                                  className="w-16 h-12 rounded-xl shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-bold text-white truncate">
                                    {m.machineTitle}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    {m.regNumber ? `${m.regNumber} · ` : ''}
                                    {m.serviceCategory}
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-black text-amber-400 tabular-nums">
                                      ₹{m.baseRatePerUnit.toLocaleString('en-IN')}/{m.unit}
                                    </span>
                                    {m.priceVerificationStatus === 'pending' && (
                                      <span className="text-[10px] font-bold text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded-md">
                                        {language === 'hi' ? 'बाकी' : 'Pending'}
                                      </span>
                                    )}
                                    {m.priceVerificationStatus === 'rejected' && (
                                      <span className="text-[10px] font-bold text-rose-300 bg-rose-500/20 px-1.5 py-0.5 rounded-md">
                                        {language === 'hi' ? 'अस्वीकृत' : 'Rejected'}
                                      </span>
                                    )}
                                    {m.priceVerificationStatus === 'verified' && (
                                      <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded-md">
                                        {language === 'hi' ? 'सत्यापित' : 'Verified'}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {m.priceVerificationStatus !== 'verified' && (
                                <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/70">
                                  <button
                                    type="button"
                                    disabled={verifyingMachineId === m.id}
                                    onClick={() => handleVerifyMachinePrice(m.id, 'verified')}
                                    className="flex-1 min-h-[30px] px-2 py-1 rounded-lg bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                                  >
                                    {language === 'hi' ? 'दर स्वीकृत करें' : 'Approve Price'}
                                  </button>
                                  {m.priceVerificationStatus !== 'rejected' && (
                                    <button
                                      type="button"
                                      disabled={verifyingMachineId === m.id}
                                      onClick={() => handleVerifyMachinePrice(m.id, 'rejected')}
                                      className="flex-1 min-h-[30px] px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-[10px] cursor-pointer"
                                    >
                                      {language === 'hi' ? 'अस्वीकार' : 'Reject'}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: FAIR PRICE VERIFICATION (CROPS + BUYERS) */}
        {activeTab === 'fairprice' && (
          <div className="space-y-6">
            <div className="neu-dark p-4 sm:p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Wheat className="w-5 h-5 text-amber-400" />
                  <span>
                    {language === 'hi'
                      ? 'उचित मूल्य मंडी — फसल लॉट व खरीदार प्रोफ़ाइल सत्यापन'
                      : 'Fair Price Marketplace — Crop Lots & Buyer Profile Verification'}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {language === 'hi'
                    ? 'फसल फोटो/मूल्य और खरीदार प्रोफ़ाइल की जांच कर सत्यापन करें ताकि किसान और खरीदार सुरक्षित लेनदेन कर सकें।'
                    : 'Verify harvested crop uploads & buyer profiles before buyers can contact farmers and purchase.'}
                </p>
              </div>
              <button
                type="button"
                onClick={fetchAdminData}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300 flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'रिफ्रेश' : 'Refresh'}</span>
              </button>
            </div>

            {/* Section 1: Farmer Crop Lots Verification */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h4 className="text-sm font-extrabold text-emerald-300 flex items-center gap-2">
                  <Wheat className="w-4 h-4" />
                  <span>
                    {language === 'hi'
                      ? `किसान फसल लॉट (${fairPriceCrops.length})`
                      : `Farmer Harvested Crop Lots (${fairPriceCrops.length})`}
                  </span>
                </h4>
                <span className="text-xs text-slate-400 tabular-nums">
                  {fairPriceInquiries.length} {language === 'hi' ? 'कुल खरीदार ऑफर' : 'buyer offers'}
                </span>
              </div>

              {fairPriceCrops.length === 0 ? (
                <div className="neu-dark rounded-3xl p-10 text-center text-slate-400">
                  <Wheat className="w-10 h-10 mx-auto mb-2 opacity-40" />
                  <p className="text-sm font-semibold">
                    {language === 'hi'
                      ? 'अभी तक किसी किसान ने फसल अपलोड नहीं की है।'
                      : 'No harvested crop lots uploaded yet.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {fairPriceCrops.map((crop) => (
                    <div key={crop.id} className="neu-dark rounded-3xl p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex flex-col sm:flex-row gap-4">
                          <img
                            src={crop.photoDataUrl}
                            alt={`${crop.cropName} lot`}
                            className="w-full sm:w-28 h-36 sm:h-28 rounded-2xl object-cover border border-slate-700 shrink-0 bg-slate-900"
                          />
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-amber-400">{crop.id}</span>
                              {crop.verificationStatus === 'verified' ? (
                                <span className="font-bold text-emerald-400 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {language === 'hi' ? 'सत्यापित (Verified)' : 'Verified'}
                                </span>
                              ) : crop.verificationStatus === 'rejected' ? (
                                <span className="font-bold text-rose-400 flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5" />
                                  {language === 'hi' ? 'अस्वीकृत (Declined)' : 'Declined'}
                                </span>
                              ) : (
                                <span className="font-bold text-amber-300 flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {language === 'hi' ? 'सत्यापन बाकी (Pending)' : 'Pending Verification'}
                                </span>
                              )}
                              <span className="text-slate-400">
                                · {crop.status === 'sold' ? 'Sold' : 'Open'} ·{' '}
                                {crop.saleChannel === 'govt_mill'
                                  ? 'Govt Mill / MSP'
                                  : crop.saleChannel === 'both'
                                  ? 'Govt Mill & Direct Buyers'
                                  : 'Direct Buyer'}
                              </span>
                            </div>

                            <h5 className="font-extrabold text-base text-white">
                              {crop.cropName} —{' '}
                              <span className="text-amber-300 tabular-nums">
                                ₹{crop.askingPricePerQuintal.toLocaleString('en-IN')}/qtl
                              </span>
                              {typeof crop.govtMspReference === 'number' && crop.govtMspReference > 0 && (
                                <span className="text-xs text-slate-400 font-normal ml-2 tabular-nums">
                                  ({language === 'hi' ? 'MSP:' : 'Govt MSP:'} ₹
                                  {crop.govtMspReference.toLocaleString('en-IN')}/qtl)
                                </span>
                              )}
                            </h5>

                            <p className="text-xs text-slate-300 tabular-nums">
                              {crop.quantityQuintals} qtl · {crop.harvestStage} · {crop.variety} · Grade{' '}
                              {crop.grade}
                              {typeof crop.moisturePercent === 'number'
                                ? ` (${crop.moisturePercent}% moisture)`
                                : ''}
                            </p>
                            <p className="text-xs text-slate-400">
                              {crop.farmerName} (+91 {crop.farmerMobile}) · {crop.village}, {crop.district},{' '}
                              {crop.state}
                              {crop.preferredGovtMillName ? ` · Mill: ${crop.preferredGovtMillName}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={fairPriceNoteMap[`crop-${crop.id}`] ?? crop.verificationNote ?? ''}
                            onChange={(e) =>
                              setFairPriceNoteMap((prev) => ({
                                ...prev,
                                [`crop-${crop.id}`]: e.target.value,
                              }))
                            }
                            placeholder={
                              language === 'hi' ? 'सत्यापन टिप्पणी (वैकल्पिक)' : 'Verification note (optional)'
                            }
                            className="px-3 py-2 rounded-xl neu-dark-inset text-base sm:text-xs text-white"
                          />
                          {crop.verificationStatus !== 'verified' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyCrop(crop.id, 'verified')}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{language === 'hi' ? 'सत्यापित व लाइव करें' : 'Verify & Publish'}</span>
                            </button>
                          )}
                          {crop.verificationStatus !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyCrop(crop.id, 'rejected')}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>{language === 'hi' ? 'अस्वीकार करें' : 'Decline'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section 2: Buyers / Mills KYC Verification */}
            <div className="space-y-3 pt-2">
              <h4 className="text-sm font-extrabold text-amber-300 flex items-center gap-2 px-1">
                <Store className="w-4 h-4" />
                <span>
                  {language === 'hi'
                    ? `खरीदार व मिल प्रोफ़ाइल (${fairPriceBuyers.length})`
                    : `Crop Buyers & Mill Profiles (${fairPriceBuyers.length})`}
                </span>
              </h4>

              {fairPriceBuyers.length === 0 ? (
                <div className="neu-dark rounded-3xl p-10 text-center text-slate-400">
                  <Store className="w-10 h-10 mx-auto mb-2 opacity-40" />
                  <p className="text-sm font-semibold">
                    {language === 'hi'
                      ? 'अभी तक कोई खरीदार प्रोफ़ाइल सबमिट नहीं हुई है।'
                      : 'No buyer or mill profiles registered yet.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {fairPriceBuyers.map((buyer) => (
                    <div key={buyer.id} className="neu-dark rounded-3xl p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-amber-400">{buyer.id}</span>
                            {buyer.verificationStatus === 'verified' ? (
                              <span className="font-bold text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {language === 'hi' ? 'सत्यापित (Verified)' : 'Verified'}
                              </span>
                            ) : buyer.verificationStatus === 'rejected' ? (
                              <span className="font-bold text-rose-400 flex items-center gap-1">
                                <XCircle className="w-3.5 h-3.5" />
                                {language === 'hi' ? 'अस्वीकृत (Declined)' : 'Declined'}
                              </span>
                            ) : (
                              <span className="font-bold text-amber-300 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                {language === 'hi' ? 'सत्यापन बाकी (Pending)' : 'Pending Verification'}
                              </span>
                            )}
                            <span className="text-slate-400">· {buyer.buyerType}</span>
                          </div>

                          <h5 className="font-extrabold text-base text-white">
                            {buyer.businessName} — <span className="text-emerald-300">{buyer.fullName}</span>
                          </h5>
                          <p className="text-xs text-slate-300">
                            {buyer.email} · +91 {buyer.mobile} · {buyer.district}, {buyer.state}
                          </p>
                          {buyer.licenseRef && (
                            <p className="text-xs text-slate-400 font-mono">
                              {language === 'hi' ? 'मंडी/लाइसेंस संदर्भ:' : 'Mandi / GST / Mill Ref:'}{' '}
                              {buyer.licenseRef}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={fairPriceNoteMap[`buyer-${buyer.id}`] ?? buyer.verificationNote ?? ''}
                            onChange={(e) =>
                              setFairPriceNoteMap((prev) => ({
                                ...prev,
                                [`buyer-${buyer.id}`]: e.target.value,
                              }))
                            }
                            placeholder={
                              language === 'hi' ? 'सत्यापन टिप्पणी (वैकल्पिक)' : 'Verification note (optional)'
                            }
                            className="px-3 py-2 rounded-xl neu-dark-inset text-base sm:text-xs text-white"
                          />
                          {buyer.verificationStatus !== 'verified' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyBuyer(buyer.id, 'verified')}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{language === 'hi' ? 'खरीदार सत्यापित करें' : 'Verify Buyer'}</span>
                            </button>
                          )}
                          {buyer.verificationStatus !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyBuyer(buyer.id, 'rejected')}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>{language === 'hi' ? 'अस्वीकार करें' : 'Decline'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: CUSTOMERS */}
        {activeTab === 'customers' && (
          <div className="space-y-4">
            <div className="neu-dark p-4 rounded-3xl flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder={
                    language === 'hi' ? 'नाम, मोबाइल, गांव या आईडी खोजें...' : 'Search farmer, mobile, village...'
                  }
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs w-full sm:w-auto overflow-x-auto no-scrollbar">
                {['all', 'Bronze', 'Silver', 'Gold', 'Platinum'].map((tierOption) => (
                  <button
                    key={tierOption}
                    type="button"
                    onClick={() => setTierFilter(tierOption)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold transition cursor-pointer capitalize shrink-0 ${
                      tierFilter === tierOption
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {tierOption}
                  </button>
                ))}
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="neu-dark rounded-3xl p-12 text-center text-slate-400">
                <Users className="w-12 h-12 mx-auto mb-2 opacity-40" />
                <p className="text-sm font-semibold">
                  {language === 'hi'
                    ? 'अभी कोई पंजीकृत किसान नहीं है।'
                    : 'No registered farmers yet.'}
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="lg:hidden space-y-3">
                  {filteredCustomers.map((cust) => (
                    <div
                      key={cust.id}
                      className={`neu-dark rounded-2xl p-4 flex items-center justify-between gap-3 ${
                        cust.cardAccessRevoked ? 'border border-rose-500/40' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-mono text-xs font-bold text-amber-300">
                            {cust.membershipId}
                          </p>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                              cust.cardAccessRevoked
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            }`}
                          >
                            {cust.cardAccessRevoked
                              ? language === 'hi'
                                ? 'कार्ड बंद'
                                : 'Card Removed'
                              : language === 'hi'
                              ? 'कार्ड सक्रिय'
                              : 'Card Active'}
                          </span>
                        </div>
                        <h4 className="font-extrabold text-sm text-white truncate mt-0.5">
                          {cust.fullName}
                        </h4>
                        <p className="text-xs text-slate-400 truncate">
                          +91 {cust.mobile} • {cust.village}, {cust.district}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-1.5">
                        <span className="block text-xs font-bold text-emerald-400 tabular-nums">
                          {cust.tier} • ₹{cust.totalAmountSpent.toLocaleString('en-IN')}
                        </span>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={togglingCardAccessId === cust.id}
                            onClick={() =>
                              handleToggleCustomerCardAccess(
                                cust.id,
                                !cust.cardAccessRevoked
                              )
                            }
                            className={`min-h-[36px] px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                              cust.cardAccessRevoked
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30'
                            }`}
                          >
                            {cust.cardAccessRevoked
                              ? language === 'hi'
                                ? 'बहाल करें'
                                : 'Restore'
                              : language === 'hi'
                              ? 'कार्ड हटाएं'
                              : 'Revoke'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomer(cust);
                              setPendingTierOverride(null);
                              setCardRevokeReason(cust.cardRevokedReason || '');
                            }}
                            className="min-h-[36px] px-3 py-1 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
                          >
                            {language === 'hi' ? 'कार्ड देखें' : 'View'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden lg:block neu-dark rounded-3xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300 tabular-nums">
                      <thead className="bg-slate-900/80 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-700">
                        <tr>
                          <th className="py-3.5 px-4">Pass ID</th>
                          <th className="py-3.5 px-4">{language === 'hi' ? 'किसान नाम' : 'Farmer'}</th>
                          <th className="py-3.5 px-4">{language === 'hi' ? 'मोबाइल' : 'Mobile'}</th>
                          <th className="py-3.5 px-4">{language === 'hi' ? 'गांव व जिला' : 'Location'}</th>
                          <th className="py-3.5 px-4">{language === 'hi' ? 'श्रेणी' : 'Tier'}</th>
                          <th className="py-3.5 px-4 text-center">{language === 'hi' ? 'कार्ड स्थिति' : 'Card Status'}</th>
                          <th className="py-3.5 px-4 text-right">{language === 'hi' ? 'कुल खर्च' : 'Spend'}</th>
                          <th className="py-3.5 px-4 text-center">{language === 'hi' ? 'कार्रवाई' : 'Actions'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {filteredCustomers.map((cust) => (
                          <tr key={cust.id} className="hover:bg-slate-800/60 transition">
                            <td className="py-3 px-4 font-mono font-bold text-amber-300">
                              {cust.membershipId}
                            </td>
                            <td className="py-3 px-4 font-bold text-white">{cust.fullName}</td>
                            <td className="py-3 px-4 font-mono">+91 {cust.mobile}</td>
                            <td className="py-3 px-4">
                              <span>{cust.village}</span>
                              <span className="text-slate-400 block text-[10px]">
                                {cust.district}, {cust.state}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-bold text-emerald-300">
                              {cust.tier}
                              <span className="block text-[10px] text-slate-400 font-normal">
                                {cust.completedServicesCount} {language === 'hi' ? 'काम' : 'jobs'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              {cust.cardAccessRevoked ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 font-bold text-[11px]">
                                  <ShieldOff className="w-3 h-3" />
                                  {language === 'hi' ? 'कार्ड बंद' : 'Revoked'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold text-[11px]">
                                  <ShieldCheck className="w-3 h-3" />
                                  {language === 'hi' ? 'सक्रिय' : 'Active'}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-black text-emerald-400">
                              ₹{cust.totalAmountSpent.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCustomer(cust);
                                    setPendingTierOverride(null);
                                    setCardRevokeReason(cust.cardRevokedReason || '');
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs cursor-pointer"
                                >
                                  {language === 'hi' ? 'कार्ड देखें' : 'View Card'}
                                </button>
                                <button
                                  type="button"
                                  disabled={togglingCardAccessId === cust.id}
                                  onClick={() =>
                                    handleToggleCustomerCardAccess(
                                      cust.id,
                                      !cust.cardAccessRevoked
                                    )
                                  }
                                  className={`px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer disabled:opacity-50 ${
                                    cust.cardAccessRevoked
                                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                      : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30'
                                  }`}
                                >
                                  {cust.cardAccessRevoked
                                    ? language === 'hi'
                                      ? 'एक्सेस दें'
                                      : 'Restore Card'
                                    : language === 'hi'
                                    ? 'कार्ड हटाएं'
                                    : 'Remove Access'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB: FIELD QR INSPECTOR */}
        {activeTab === 'scanner' && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="neu-dark p-6 rounded-3xl text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <QrCode className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-white">
                  {language === 'hi' ? 'किसान पास QR एवं ID जांच' : 'Field QR & Pass Inspector'}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {language === 'hi'
                    ? 'किसान का 10 अंकों का मोबाइल नंबर या पास आईडी दर्ज करें'
                    : 'Enter a farmer Membership ID or 10-digit mobile number to inspect their pass'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={scannerCode}
                  onChange={(e) => setScannerCode(e.target.value)}
                  placeholder={language === 'hi' ? 'पास ID या मोबाइल नंबर' : 'Pass ID or Mobile'}
                  className="flex-1 px-4 py-3 rounded-2xl neu-dark-inset text-base sm:text-sm font-mono text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => handleScannerLookup()}
                  className="min-h-[44px] px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer"
                >
                  {language === 'hi' ? 'पास जांचें' : 'Verify Pass'}
                </button>
              </div>

              {/* Dynamic quick-select from live registered customers only */}
              {customers.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400 pt-1">
                  <span>{language === 'hi' ? 'हाल के किसान:' : 'Recent Farmers:'}</span>
                  {customers.slice(0, 3).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setScannerCode(c.membershipId);
                        handleScannerLookup(c.membershipId);
                      }}
                      className="underline hover:text-white font-mono cursor-pointer"
                    >
                      {c.membershipId}
                    </button>
                  ))}
                </div>
              )}

              {scannerError && (
                <div className="p-3 bg-red-500/15 border border-red-500/30 rounded-2xl text-xs text-red-300">
                  {scannerError}
                </div>
              )}
            </div>

            {scannedCustomer && (
              <div
                className={`neu-dark border rounded-3xl p-5 sm:p-6 space-y-5 animate-fade-in ${
                  scannedCustomer.cardAccessRevoked
                    ? 'border-rose-500/50'
                    : 'border-emerald-500/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700">
                  {scannedCustomer.cardAccessRevoked ? (
                    <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase">
                      <ShieldOff className="w-4 h-4" />
                      <span>
                        {language === 'hi'
                          ? 'कार्ड एक्सेस एडमिन द्वारा बंद'
                          : 'Card Access Revoked by Admin'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase">
                      <CheckCircle className="w-4 h-4" />
                      <span>{language === 'hi' ? 'मान्य सदस्यता पास' : 'Valid KrishNova Pass'}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 font-mono">
                      {scannedCustomer.membershipId}
                    </span>
                    <button
                      type="button"
                      disabled={togglingCardAccessId === scannedCustomer.id}
                      onClick={() =>
                        handleToggleCustomerCardAccess(
                          scannedCustomer.id,
                          !scannedCustomer.cardAccessRevoked
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
                        scannedCustomer.cardAccessRevoked
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {scannedCustomer.cardAccessRevoked
                        ? language === 'hi'
                          ? 'कार्ड बहाल करें'
                          : 'Restore Access'
                        : language === 'hi'
                        ? 'कार्ड एक्सेस हटाएं'
                        : 'Remove Card Access'}
                    </button>
                  </div>
                </div>

                <DigitalMembershipCard
                  customerName={scannedCustomer.fullName}
                  membershipId={scannedCustomer.membershipId}
                  tier={scannedCustomer.tier}
                  village={scannedCustomer.village}
                  district={scannedCustomer.district}
                  totalVerifiedJobs={scannedCustomer.completedServicesCount}
                  revoked={Boolean(scannedCustomer.cardAccessRevoked)}
                  revokedReason={scannedCustomer.cardRevokedReason}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB: TIERS */}
        {activeTab === 'tiers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tiers.map((tier) => (
              <div key={tier.id} className="neu-dark rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-lg font-black text-white">
                      {language === 'hi' ? tier.nameHindi : tier.name}
                    </h4>
                    <span className="text-xs text-slate-400">{tier.id}</span>
                  </div>
                  <span className="text-sm font-extrabold px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 tabular-nums">
                    {tier.discountPercent}% OFF
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                  <div className="neu-dark-inset p-3 rounded-2xl">
                    <span className="text-[10px] text-slate-400 block font-bold">
                      {language === 'hi' ? 'न्यूनतम काम' : 'MIN BOOKINGS'}
                    </span>
                    <span className="font-extrabold text-white text-sm">{tier.minBookings}</span>
                  </div>
                  <div className="neu-dark-inset p-3 rounded-2xl">
                    <span className="text-[10px] text-slate-400 block font-bold">
                      {language === 'hi' ? 'न्यूनतम खर्च' : 'MIN SPEND'}
                    </span>
                    <span className="font-extrabold text-emerald-400 text-sm">
                      ₹{tier.minSpend.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingTier(tier)}
                  className="w-full min-h-[44px] py-2 rounded-2xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs cursor-pointer"
                >
                  {language === 'hi' ? 'नियम संपादित करें' : 'Edit Tier Rules'}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB: GIFTS */}
        {activeTab === 'gifts' && (
          <div className="space-y-4">
            <div className="neu-dark p-4 sm:p-5 rounded-3xl flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">
                  {language === 'hi' ? 'लॉयल्टी पुरस्कार कैटलॉग' : 'Loyalty Rewards Catalog'}
                </h3>
                <p className="text-xs text-slate-400">
                  {language === 'hi'
                    ? 'सदस्यता श्रेणी के लिए उपहार प्रबंधन'
                    : 'Manage farm rewards across tiers'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddGiftOpen(true)}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'hi' ? 'नया उपहार' : 'New Reward'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {gifts.length === 0 ? (
                <div className="md:col-span-2 neu-dark rounded-3xl p-6 text-center text-xs text-slate-400">
                  {language === 'hi'
                    ? 'कैटलॉग में कोई पुरस्कार नहीं है। नया उपहार जोड़ने के लिए ऊपर बटन दबाएँ।'
                    : 'No rewards in the catalog. Click "New Reward" above to add one.'}
                </div>
              ) : (
                gifts.map((gift) => (
                  <div key={gift.id} className="neu-dark rounded-3xl p-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                          {gift.category} • {gift.minTier}+
                        </span>
                        <h4 className="font-bold text-sm text-white mt-0.5">
                          {language === 'hi' ? gift.titleHindi || gift.title : gift.title}
                        </h4>
                      </div>
                      <span className="text-xs font-bold text-emerald-400 tabular-nums shrink-0">
                        ₹{gift.worth.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      {language === 'hi' ? gift.descriptionHindi || gift.description : gift.description}
                    </p>
                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono text-slate-400 truncate">
                        {gift.couponCode}
                      </span>
                      {confirmRemoveGiftId === gift.id ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={removingGiftId === gift.id}
                            onClick={() => handleDeleteGift(gift.id)}
                            className="min-h-[32px] px-3 py-1 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              {removingGiftId === gift.id
                                ? language === 'hi'
                                  ? 'हट रहा है...'
                                  : 'Removing...'
                                : language === 'hi'
                                ? 'पुष्टि करें'
                                : 'Confirm'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={removingGiftId === gift.id}
                            onClick={() => setConfirmRemoveGiftId(null)}
                            className="min-h-[32px] px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                          >
                            {language === 'hi' ? 'रद्द करें' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveGiftId(gift.id)}
                          className="min-h-[32px] px-3 py-1 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{language === 'hi' ? 'हटाएँ' : 'Remove'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Seasonal & Promo Coupon Codes Manager */}
            <div className="neu-dark p-4 sm:p-5 rounded-3xl flex items-center justify-between gap-3 mt-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Ticket className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {language === 'hi' ? 'मौसमी व प्रमोशनल कूपन कोड' : 'Seasonal & Promo Coupon Codes'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {language === 'hi'
                      ? 'किसानों द्वारा बुकिंग के समय उपयोग किए जाने वाले कूपन प्रबंधित करें'
                      : 'Manage active seasonal and promotional coupon codes shown during booking'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddCouponOpen(true)}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'hi' ? 'नया मौसमी कूपन' : 'New Seasonal Coupon'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {coupons.map((cpn) => (
                <div key={cpn.id} className="neu-dark rounded-3xl p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-black text-sm text-amber-400">
                          {cpn.code}
                        </span>
                        {cpn.isSeasonal && (
                          <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-md">
                            {language === 'hi' ? cpn.seasonLabelHindi || 'मौसमी' : cpn.seasonLabel || 'Seasonal'}
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-sm text-white mt-1">
                        {language === 'hi' ? cpn.titleHindi : cpn.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleCoupon(cpn.id)}
                      className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold cursor-pointer ${
                        cpn.active
                          ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      {cpn.active
                        ? language === 'hi'
                          ? 'सक्रिय'
                          : 'Active'
                        : language === 'hi'
                        ? 'निष्क्रिय'
                        : 'Paused'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-300">
                    {cpn.discountType === 'percent'
                      ? `${cpn.discountValue}% OFF${cpn.maxDiscount ? ` (Max ₹${cpn.maxDiscount})` : ''}`
                      : `₹${cpn.discountValue} Flat OFF`}
                    {cpn.minOrderAmount ? ` • Min ₹${cpn.minOrderAmount.toLocaleString('en-IN')}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: SERVICES & CUSTOM PRICING */}
        {activeTab === 'services' && (
          <ServicesCatalogView
            isAdmin={true}
            onBookService={() => {}}
            onServicesChanged={onRefreshData}
          />
        )}

        {/* TAB: DEPLOY GUIDE & SMS/OTP DESK */}
        {activeTab === 'deploy' && (
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="neu-dark rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      {language === 'hi' ? 'OTP सत्यापन एवं SMS गेटवे' : 'OTP Desk & SMS Gateway'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {smsConfigured
                        ? language === 'hi'
                          ? `SMS गेटवे (${smsProvider.toUpperCase()}) सक्रिय है — कोड सीधे किसान के फोन पर जा रहे हैं`
                          : `Live SMS Gateway (${smsProvider.toUpperCase()}) configured — OTPs dispatch directly via SMS`
                        : language === 'hi'
                        ? 'SMS API कुंजी अभी नहीं लगी है। FAST2SMS_API_KEY या Twilio जोड़ें। तब तक सक्रिय OTP अनुरोध यहाँ दिखेंगे।'
                        : 'No SMS API key detected on the server yet. Add FAST2SMS_API_KEY or Twilio secrets. Until then, active OTP requests appear here for Admin dispatch.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={fetchAdminData}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'रिफ्रेश' : 'Refresh'}</span>
                </button>
              </div>

              {smsConfigured && lastSmsError && (
                <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
                  <span className="font-bold">
                    {language === 'hi' ? 'अंतिम SMS त्रुटि:' : 'Last SMS delivery error:'}
                  </span>{' '}
                  {lastSmsError}
                </div>
              )}

              {pendingOtps.length === 0 ? (
                <div className="neu-dark-inset p-4 rounded-2xl text-xs text-slate-400 text-center">
                  {language === 'hi'
                    ? 'अभी कोई सक्रिय OTP अनुरोध नहीं है।'
                    : 'No pending OTP requests at the moment.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {pendingOtps.map((item) => (
                    <div
                      key={item.mobile}
                      className="neu-dark-inset p-3.5 rounded-2xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-white">+91 {item.mobile}</span>
                        <span className="block text-[11px] text-slate-400">
                          {language === 'hi' ? 'मान्य समय:' : 'Expires:'}{' '}
                          {new Date(item.expiresAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <span className="font-mono text-base font-black tracking-widest text-amber-300 bg-amber-500/15 px-3 py-1 rounded-xl border border-amber-500/30 select-all">
                        {item.otp}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="neu-dark rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                  <Cloud className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">KrishNova Launch Checklist</h3>
                  <p className="text-xs text-slate-400">
                    Ready for desktop, Android & iPhone PWA launch
                  </p>
                </div>
              </div>

              <div className="neu-dark-inset p-4 rounded-2xl font-mono text-xs text-emerald-300 space-y-1.5">
                <p className="text-slate-400"># Build & Launch Production Server</p>
                <p>npm run build</p>
                <p>npm run start</p>
                <p className="text-slate-400 pt-2"># Optional Live SMS Env Vars</p>
                <p>FAST2SMS_API_KEY=... (or TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER)</p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MODAL: VERIFY BOOKING */}
      {verifyingBooking && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-lg glass-dark border border-emerald-500/40 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setVerifyingBooking(null)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-white pr-10">
              {language === 'hi' ? 'कार्य सत्यापित करें' : 'Verify Completed Service'}
            </h3>

            <form onSubmit={handleConfirmVerification} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? `वास्तविक काम (${verifyingBooking.unit})` : `Actual (${verifyingBooking.unit})`}
                  </label>
                  <input
                    type="number"
                    step={0.5}
                    required
                    value={actualUnits}
                    onChange={(e) => setActualUnits(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-white font-bold text-base sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'अंतिम राशि (₹)' : 'Final Amount (₹)'}
                  </label>
                  <input
                    type="number"
                    required
                    value={actualAmount}
                    onChange={(e) => setActualAmount(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-emerald-400 font-bold text-base sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'सत्यापन अधिकारी का नाम *' : 'Verified By (Inspector Name) *'}
                </label>
                <input
                  type="text"
                  required
                  value={verifiedBy}
                  onChange={(e) => setVerifiedBy(e.target.value)}
                  placeholder={language === 'hi' ? 'अधिकारी का नाम लिखें' : 'Enter inspector name'}
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'टिप्पणी' : 'Inspection Notes'}
                </label>
                <textarea
                  rows={2}
                  value={techNotes}
                  onChange={(e) => setTechNotes(e.target.value)}
                  placeholder={language === 'hi' ? 'खेत पर कार्य का विवरण' : 'Field work verification notes'}
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={verifyingProcess}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle className="w-5 h-5" />
                <span>
                  {verifyingProcess
                    ? '...'
                    : language === 'hi'
                    ? 'सत्यापित करें और अपग्रेड जांचें'
                    : 'Confirm Verification'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN OPERATOR */}
      {assigningOperatorBooking && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setAssigningOperatorBooking(null)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-white pr-10">
              {language === 'hi' ? 'ट्रैक्टर व ड्राइवर आवंटित करें' : 'Assign Operator & Tractor'}
            </h3>

            <form onSubmit={handleAssignOperator} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'ड्राइवर का नाम *' : 'Operator Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder={language === 'hi' ? 'ड्राइवर का पूरा नाम' : 'Enter driver name'}
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'मोबाइल नंबर *' : 'Driver Mobile *'}
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={operatorPhone}
                  onChange={(e) => setOperatorPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white font-mono text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'मशीन / ट्रैक्टर मॉडल *' : 'Machinery Model *'}
                </label>
                <input
                  type="text"
                  required
                  value={operatorFleet}
                  onChange={(e) => setOperatorFleet(e.target.value)}
                  placeholder="Tractor & Implement"
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'वाहन पंजीकरण संख्या *' : 'Vehicle Registration No *'}
                </label>
                <input
                  type="text"
                  required
                  value={operatorReg}
                  onChange={(e) => setOperatorReg(e.target.value)}
                  placeholder={language === 'hi' ? 'वाहन नंबर दर्ज करें' : 'Enter vehicle registration no.'}
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white font-mono text-base sm:text-sm uppercase"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
              >
                {language === 'hi' ? 'आवंटन सहेजें' : 'Confirm Dispatch'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CUSTOMER DETAIL & INLINE TIER OVERRIDE */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="relative w-full max-w-lg glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-5 max-h-[92dvh] overflow-y-auto animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setSelectedCustomer(null)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pr-10">
              <h3 className="text-lg font-bold text-white">{selectedCustomer.fullName}</h3>
              <p className="text-xs text-slate-400 font-mono">
                +91 {selectedCustomer.mobile} • {selectedCustomer.village},{' '}
                {selectedCustomer.district}
              </p>
            </div>

            <DigitalMembershipCard
              customerName={selectedCustomer.fullName}
              membershipId={selectedCustomer.membershipId}
              tier={selectedCustomer.tier}
              village={selectedCustomer.village}
              district={selectedCustomer.district}
              totalVerifiedJobs={selectedCustomer.completedServicesCount}
              revoked={Boolean(selectedCustomer.cardAccessRevoked)}
              revokedReason={selectedCustomer.cardRevokedReason}
            />

            {/* Digital Card Access Control (Remove / Restore) */}
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                selectedCustomer.cardAccessRevoked
                  ? 'bg-rose-500/10 border-rose-500/35'
                  : 'neu-dark-inset border-slate-700/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {selectedCustomer.cardAccessRevoked ? (
                    <ShieldOff className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  <span className="text-xs font-bold text-white">
                    {language === 'hi'
                      ? 'डिजिटल कार्ड एक्सेस नियंत्रण'
                      : 'Digital Card Access Control'}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                    selectedCustomer.cardAccessRevoked
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {selectedCustomer.cardAccessRevoked
                    ? language === 'hi'
                      ? 'एक्सेस बंद'
                      : 'Access Removed'
                    : language === 'hi'
                    ? 'सक्रिय'
                    : 'Active'}
                </span>
              </div>

              {selectedCustomer.cardAccessRevoked ? (
                <div className="space-y-3">
                  <p className="text-xs text-rose-200 leading-relaxed">
                    {selectedCustomer.cardRevokedReason ||
                      (language === 'hi'
                        ? 'एडमिन द्वारा इस किसान का डिजिटल कार्ड और पास छूट बंद की गई है।'
                        : 'This farmer’s digital card QR pass and tier discounts are currently disabled.')}
                  </p>
                  <button
                    type="button"
                    disabled={togglingCardAccessId === selectedCustomer.id}
                    onClick={() => handleToggleCustomerCardAccess(selectedCustomer.id, false)}
                    className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {language === 'hi'
                        ? 'कार्ड एक्सेस बहाल करें'
                        : 'Restore Farmer Card Access'}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={cardRevokeReason}
                    onChange={(e) => setCardRevokeReason(e.target.value)}
                    placeholder={
                      language === 'hi'
                        ? 'कारण लिखें (वैकल्पिक, जैसे: डुप्लिकेट खाता)'
                        : 'Reason (optional, e.g. Duplicate account or policy review)'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl neu-dark-inset text-base sm:text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <button
                    type="button"
                    disabled={togglingCardAccessId === selectedCustomer.id}
                    onClick={() =>
                      handleToggleCustomerCardAccess(
                        selectedCustomer.id,
                        true,
                        cardRevokeReason
                      )
                    }
                    className="w-full min-h-[44px] py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldOff className="w-4 h-4" />
                    <span>
                      {language === 'hi'
                        ? 'किसान का कार्ड एक्सेस हटाएं'
                        : 'Remove Farmer Card Access'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 neu-dark-inset rounded-2xl space-y-3">
              <span className="text-xs font-bold text-slate-300 block">
                {language === 'hi' ? 'श्रेणी बदलें (Manual Tier Override):' : 'Change Membership Tier:'}
              </span>
              <div className="grid grid-cols-4 gap-2">
                {(['Bronze', 'Silver', 'Gold', 'Platinum'] as MembershipTier[]).map((tOption) => (
                  <button
                    key={tOption}
                    type="button"
                    disabled={selectedCustomer.tier === tOption}
                    onClick={() => setPendingTierOverride(tOption)}
                    className={`min-h-[40px] rounded-xl text-xs font-bold transition ${
                      selectedCustomer.tier === tOption
                        ? 'bg-amber-500 text-slate-950'
                        : pendingTierOverride === tOption
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer'
                    }`}
                  >
                    {tOption}
                  </button>
                ))}
              </div>

              {pendingTierOverride && pendingTierOverride !== selectedCustomer.tier && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-700">
                  <span className="text-xs text-amber-300">
                    {language === 'hi'
                      ? `${pendingTierOverride} में बदलें?`
                      : `Switch to ${pendingTierOverride}?`}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingTierOverride(null)}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
                    >
                      {language === 'hi' ? 'नहीं' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleManualTierOverride(selectedCustomer.id, pendingTierOverride)
                      }
                      className="min-h-[36px] px-3 rounded-lg bg-emerald-600 text-xs font-bold text-white cursor-pointer"
                    >
                      {language === 'hi' ? 'हाँ, बदलें' : 'Confirm'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT TIER */}
      {editingTier && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setEditingTier(null)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-white pr-10">Edit {editingTier.id} Rules</h3>

            <form onSubmit={handleSaveTierConfig} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Min Verified Jobs</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editingTier.minBookings}
                  onChange={(e) =>
                    setEditingTier({ ...editingTier, minBookings: parseInt(e.target.value) || 0 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white font-bold text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-bold mb-1">Min Spend (₹)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editingTier.minSpend}
                  onChange={(e) =>
                    setEditingTier({ ...editingTier, minSpend: parseInt(e.target.value) || 0 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-emerald-400 font-bold text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-bold mb-1">Discount (%)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={editingTier.discountPercent}
                  onChange={(e) =>
                    setEditingTier({
                      ...editingTier,
                      discountPercent: parseInt(e.target.value) || 5,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-amber-300 font-bold text-base sm:text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[48px] py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                {language === 'hi' ? 'सहेजें' : 'Save Tier Rules'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE SEASONAL / PROMO COUPON */}
      {isAddCouponOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setIsAddCouponOpen(false)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-white pr-10">
              {language === 'hi' ? 'नया मौसमी / ऑफर कूपन बनाएं' : 'Create Seasonal / Promo Coupon'}
            </h3>

            <form onSubmit={handleCreateCoupon} className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={newCouponCode}
                onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                placeholder="Coupon Code (e.g. MONSOON20) *"
                className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-amber-300 font-mono font-bold uppercase text-base sm:text-sm"
              />
              <input
                type="text"
                required
                value={newCouponTitle}
                onChange={(e) => setNewCouponTitle(e.target.value)}
                placeholder="Offer Title (English) *"
                className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
              />
              <input
                type="text"
                value={newCouponTitleHi}
                onChange={(e) => setNewCouponTitleHi(e.target.value)}
                placeholder="ऑफर नाम (हिन्दी)"
                className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newCouponDiscountType}
                  onChange={(e) => setNewCouponDiscountType(e.target.value as 'percent' | 'flat')}
                  className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                >
                  <option value="percent">% Discount</option>
                  <option value="flat">Flat ₹ OFF</option>
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  value={newCouponValue}
                  onChange={(e) => setNewCouponValue(Number(e.target.value) || 0)}
                  placeholder={newCouponDiscountType === 'percent' ? 'Discount %' : 'Amount ₹'}
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-emerald-400 font-bold text-base sm:text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min={0}
                  value={newCouponMinOrder}
                  onChange={(e) => setNewCouponMinOrder(Number(e.target.value) || 0)}
                  placeholder="Min Booking (₹)"
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                />
                {newCouponDiscountType === 'percent' && (
                  <input
                    type="number"
                    min={0}
                    value={newCouponMaxDiscount}
                    onChange={(e) => setNewCouponMaxDiscount(Number(e.target.value) || 0)}
                    placeholder="Max Discount (₹)"
                    className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                  />
                )}
              </div>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newCouponSeasonal}
                  onChange={(e) => setNewCouponSeasonal(e.target.checked)}
                />
                <span>{language === 'hi' ? 'मौसमी कूपन (Seasonal Offer)' : 'Mark as Seasonal Coupon'}</span>
              </label>
              {newCouponSeasonal && (
                <input
                  type="text"
                  value={newCouponSeasonLabel}
                  onChange={(e) => setNewCouponSeasonLabel(e.target.value)}
                  placeholder="Season Name (e.g. Rabi Season / Zaid Offer)"
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                />
              )}
              <button
                type="submit"
                className="w-full min-h-[48px] py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                {language === 'hi' ? 'कूपन प्रकाशित करें' : 'Publish Coupon'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE GIFT */}
      {isAddGiftOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setIsAddGiftOpen(false)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-white pr-10">
              {language === 'hi' ? 'नया पुरस्कार जोड़ें' : 'Create Loyalty Reward'}
            </h3>

            <form onSubmit={handleCreateGift} className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={newGiftTitle}
                onChange={(e) => setNewGiftTitle(e.target.value)}
                placeholder="Reward Title (English) *"
                className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
              />
              <input
                type="text"
                value={newGiftHindi}
                onChange={(e) => setNewGiftHindi(e.target.value)}
                placeholder="पुरस्कार का नाम (हिन्दी)"
                className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newGiftMinTier}
                  onChange={(e) => setNewGiftMinTier(e.target.value as MembershipTier)}
                  className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
                >
                  <option value="Bronze">Bronze</option>
                  <option value="Silver">Silver</option>
                  <option value="Gold">Gold</option>
                  <option value="Platinum">Platinum</option>
                </select>
                <input
                  type="number"
                  required
                  value={newGiftWorth}
                  onChange={(e) => setNewGiftWorth(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-emerald-400 font-bold text-base sm:text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
              >
                {language === 'hi' ? 'प्रकाशित करें' : 'Publish Reward'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT CUSTOMER CARE DETAILS */}
      {isSupportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md glass-dark border border-emerald-500/40 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 text-white animate-slide-up-sheet pb-safe max-h-[92dvh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setIsSupportModalOpen(false)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pr-10">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Headset className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold">
                  {language === 'hi' ? 'कस्टमर केयर विवरण' : 'Customer Care Details'}
                </h3>
                <p className="text-xs text-slate-400">
                  {language === 'hi'
                    ? 'यह जानकारी सभी उपयोगकर्ताओं को सहायता बटन में दिखाई देगी'
                    : 'Shown across the app in the Support widget'}
                </p>
              </div>
            </div>

            {supportSaveMsg && (
              <div
                className={`p-3 rounded-2xl text-xs border flex items-center gap-2 ${
                  supportSaveMsg.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-500/15 border-red-500/40 text-red-300'
                }`}
              >
                {supportSaveMsg.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                <span>{supportSaveMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleSaveSupportContact} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">
                    {language === 'hi' ? 'नाम (अंग्रेज़ी)' : 'Contact Name'}
                  </label>
                  <input
                    required
                    type="text"
                    value={supportName}
                    onChange={(e) => setSupportName(e.target.value)}
                    placeholder="Support name"
                    className="w-full min-h-[44px] neu-dark-inset rounded-2xl px-3 text-white text-sm"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">
                    {language === 'hi' ? 'नाम (हिंदी)' : 'Name (Hindi)'}
                  </label>
                  <input
                    type="text"
                    value={supportNameHindi}
                    onChange={(e) => setSupportNameHindi(e.target.value)}
                    placeholder="हिंदी नाम"
                    className="w-full min-h-[44px] neu-dark-inset rounded-2xl px-3 text-white text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">
                    {language === 'hi' ? 'मोबाइल नंबर' : 'Mobile Number'}
                  </label>
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    value={supportMobile}
                    onChange={(e) => setSupportMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full min-h-[44px] neu-dark-inset rounded-2xl px-3 text-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">
                    {language === 'hi' ? 'WhatsApp (कंट्री कोड सहित)' : 'WhatsApp (with code)'}
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={supportWhatsapp}
                    onChange={(e) => setSupportWhatsapp(e.target.value)}
                    placeholder="91XXXXXXXXXX"
                    className="w-full min-h-[44px] neu-dark-inset rounded-2xl px-3 text-white text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">
                  {language === 'hi' ? 'ईमेल पता' : 'Email Address'}
                </label>
                <input
                  required
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="support@example.com"
                  className="w-full min-h-[44px] neu-dark-inset rounded-2xl px-3 text-white text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={supportSaving}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
              >
                {supportSaving
                  ? language === 'hi'
                    ? 'सहेजा जा रहा है...'
                    : 'Saving...'
                  : language === 'hi'
                  ? 'कस्टमर केयर विवरण सहेजें'
                  : 'Save Customer Care Details'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CHANGE ADMIN PASSWORD */}
      {isChangePasswordOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md glass-dark border border-amber-500/40 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 text-white animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setIsChangePasswordOpen(false)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pr-10">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold">
                  {language === 'hi' ? 'एडमिन पासवर्ड बदलें' : 'Change Admin Password'}
                </h3>
                <p className="text-xs text-slate-400 font-mono">
                  {adminEmail || 'Admin Account'}
                </p>
              </div>
            </div>

            {passwordChangeMsg && (
              <div
                className={`p-3 rounded-2xl text-xs border flex items-center gap-2 ${
                  passwordChangeMsg.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-500/15 border-red-500/40 text-red-300'
                }`}
              >
                {passwordChangeMsg.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                <span>{passwordChangeMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleChangeAdminPassword} className="space-y-3.5 text-xs">
              <input
                type="password"
                required
                value={currentAdminPassword}
                onChange={(e) => setCurrentAdminPassword(e.target.value)}
                placeholder={language === 'hi' ? 'वर्तमान पासवर्ड *' : 'Current Password *'}
                className="w-full px-3.5 py-3 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
              />
              <input
                type="password"
                required
                minLength={4}
                value={newAdminPassword}
                onChange={(e) => setNewAdminPassword(e.target.value)}
                placeholder={language === 'hi' ? 'नया पासवर्ड (न्यूनतम 4 अक्षर) *' : 'New Password (min 4 chars) *'}
                className="w-full px-3.5 py-3 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
              />
              <input
                type="password"
                required
                minLength={4}
                value={confirmAdminPassword}
                onChange={(e) => setConfirmAdminPassword(e.target.value)}
                placeholder={language === 'hi' ? 'नया पासवर्ड दोहराएं *' : 'Confirm New Password *'}
                className="w-full px-3.5 py-3 rounded-2xl neu-dark-inset text-white text-base sm:text-sm"
              />

              <button
                type="submit"
                disabled={passwordChangeLoading}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                {passwordChangeLoading
                  ? '...'
                  : language === 'hi'
                  ? 'पासवर्ड अपडेट करें'
                  : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DARK OPERATIONS FLOWCHART */}
      {isGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0b131e] border border-slate-700 p-4 sm:p-6 shadow-2xl animate-slide-up-sheet pb-safe">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                {language === 'hi' ? 'संचालन चार्ट' : 'Operations Chart'}
              </span>
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-800 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <HowToOperateChart
              tiers={tiers}
              theme="dark"
              onStartAction={() => setIsGuideOpen(false)}
              actionLabel={language === 'hi' ? 'बंद करें' : 'Close Guide'}
            />
          </div>
        </div>
      )}
      {/* MODAL: ADMIN LIVE MACHINERY TRACKING */}
      {trackedBooking && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0b131e] border border-sky-500/40 p-4 sm:p-6 shadow-2xl space-y-4 text-white animate-slide-up-sheet pb-safe">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-mono font-bold text-sky-400">
                  {trackedBooking.id} · {trackedBooking.serviceType}
                </div>
                <h3 className="text-lg font-extrabold text-white">
                  {language === 'hi' ? 'लाइव मशीनरी ट्रैकिंग व नियंत्रण' : 'Live Machinery Tracking & Dispatch'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (adminBroadcaster.sharingGps && adminBroadcaster.activeBookingId === trackedBooking.id) {
                    adminBroadcaster.stopGpsWatch();
                  }
                  setTrackingBookingId(null);
                }}
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-800 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Admin Dispatch GPS & Stage Bar */}
            <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'dispatched', en: 'Dispatched', hi: 'रवाना' },
                    { id: 'en_route', en: 'En Route', hi: 'रास्ते में' },
                    { id: 'arrived', en: 'At Field', hi: 'खेत पर' },
                    { id: 'working', en: 'Working', hi: 'कार्य जारी' },
                    { id: 'completed', en: 'Completed', hi: 'पूर्ण' },
                  ] as Array<{ id: BookingTrackingPhase; en: string; hi: string }>
                ).map((st) => {
                  const activePhase = trackedBooking.liveTracking?.phase || 'idle';
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={async () => {
                        const ok = await adminBroadcaster.sendPhaseUpdate(trackedBooking.id, st.id);
                        if (ok) {
                          await fetchAdminData();
                          showToast(
                            'success',
                            language === 'hi'
                              ? `ट्रैकिंग चरण: ${st.hi}`
                              : `Tracking phase set to ${st.en}`
                          );
                        }
                      }}
                      className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                        activePhase === st.id
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {language === 'hi' ? st.hi : st.en}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  const isSharing =
                    adminBroadcaster.sharingGps && adminBroadcaster.activeBookingId === trackedBooking.id;
                  if (isSharing) {
                    adminBroadcaster.stopGpsWatch();
                    showToast('success', language === 'hi' ? 'GPS शेयरिंग रोकी गई।' : 'GPS sharing stopped.');
                  } else {
                    adminBroadcaster.startLiveGps(trackedBooking.id, 'en_route');
                    showToast(
                      'success',
                      language === 'hi' ? 'लाइव GPS लोकेशन प्रसारण शुरू।' : 'Streaming live GPS signal!'
                    );
                  }
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                  adminBroadcaster.sharingGps && adminBroadcaster.activeBookingId === trackedBooking.id
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                {adminBroadcaster.sharingGps && adminBroadcaster.activeBookingId === trackedBooking.id ? (
                  <>
                    <Radio className="w-4 h-4 animate-pulse" />
                    <span>{language === 'hi' ? 'GPS रोकें' : 'Stop GPS'}</span>
                  </>
                ) : (
                  <>
                    <LocateFixed className="w-4 h-4" />
                    <span>{language === 'hi' ? 'मेरा GPS शेयर करें' : 'Broadcast GPS'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="bg-white rounded-3xl p-2 sm:p-3 text-slate-900">
              <MachineryLiveTrackingMap
                booking={trackedBooking}
                apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''}
                farmerVillage={trackedBooking.customerVillage}
                farmerDistrict={trackedBooking.customerDistrict}
                onBookingTrackingUpdated={(updated) => {
                  setBookings((prev) =>
                    prev.map((item) =>
                      item.id === trackedBooking.id
                        ? {
                            ...item,
                            ...updated,
                            liveTracking: updated.liveTracking || item.liveTracking,
                          }
                        : item
                    )
                  );
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
