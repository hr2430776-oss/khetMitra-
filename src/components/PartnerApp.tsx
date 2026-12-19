import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  PartnerOwner,
  PartnerMachineListing,
  PartnerOperator,
  Booking,
  BookingTrackingPhase,
  ServiceDefinition,
} from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { LanguageToggle } from './LanguageToggle.tsx';
import { MachineryVisual } from './MachineryVisual.tsx';
import { CameraCaptureModal } from './CameraCaptureModal.tsx';
import { useLiveLocationBroadcaster } from '../utils/liveLocationSender.ts';
import {
  BILLING_UNITS,
  BillingUnitKey,
  getBillingUnitShortLabel,
} from '../utils/billingUnits.ts';
import { useFirebaseSync } from '../context/FirebaseContext.tsx';
import { CloudSyncBanner } from './CloudSyncBanner.tsx';
import { saveOperatorProfileForLogin } from '../utils/savedAccounts.ts';
import {
  Tractor,
  Plus,
  Trash2,
  Edit3,
  Power,
  Users,
  CalendarCheck,
  History,
  RefreshCw,
  LogOut,
  X,
  CheckCircle2,
  XCircle,
  KeyRound,
  Mail,
  Phone,
  MapPin,
  Wrench,
  Home,
  ChevronDown,
  ChevronUp,
  Camera,
  ImagePlus,
  Radio,
  Navigation,
  LocateFixed,
  Clock,
} from 'lucide-react';

async function resizeMachinePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const maxDim = 820;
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
        let output = canvas.toDataURL('image/jpeg', 0.78);
        if (output.length > 900_000) {
          output = canvas.toDataURL('image/jpeg', 0.58);
        }
        resolve(output);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface PartnerAppProps {
  partner: PartnerOwner;
  services: ServiceDefinition[];
  onPartnerUpdate: (partner: PartnerOwner) => void;
  onSwitchHome?: () => void;
  onLogout: () => void;
}

export const PartnerApp: React.FC<PartnerAppProps> = ({
  partner: initialPartner,
  services,
  onPartnerUpdate,
  onSwitchHome,
  onLogout,
}) => {
  const { language } = useLanguage();
  const { syncFleetToCloud } = useFirebaseSync();
  const [activeTab, setActiveTab] = useState<'machines' | 'orders' | 'operators'>('machines');

  const [partner, setPartner] = useState<PartnerOwner>(initialPartner);
  const [machines, setMachines] = useState<PartnerMachineListing[]>([]);
  const [operators, setOperators] = useState<PartnerOperator[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Machine Builder Modal State
  const [isMachineModalOpen, setIsMachineModalOpen] = useState(false);
  const [editingMachineId, setEditingMachineId] = useState<string | null>(null);
  const [machineTitle, setMachineTitle] = useState('');
  const [serviceCategory, setServiceCategory] = useState(services[0]?.id || 'Tractor Plowing');
  const [brandModel, setBrandModel] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [fuelType, setFuelType] = useState<'Diesel' | 'Electric' | 'Hybrid' | 'Tractor PTO'>('Diesel');
  const [fuelIncluded, setFuelIncluded] = useState(true);
  const [operatorIncluded, setOperatorIncluded] = useState(true);
  const [unit, setUnit] = useState<BillingUnitKey | string>('acres');
  const [baseRatePerUnit, setBaseRatePerUnit] = useState<number>(1200);
  const [minOrderUnits, setMinOrderUnits] = useState<number>(1);
  const [serviceRadiusKm, setServiceRadiusKm] = useState<number>(15);
  const [description, setDescription] = useState('');
  const [machinePhotoDataUrl, setMachinePhotoDataUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isCameraCaptureOpen, setIsCameraCaptureOpen] = useState(false);
  const [locationLabel, setLocationLabel] = useState('');
  const [machineLat, setMachineLat] = useState('');
  const [machineLng, setMachineLng] = useState('');
  const [capturingModalGps, setCapturingModalGps] = useState(false);
  const [sharingLocationMachineId, setSharingLocationMachineId] = useState<string | null>(null);
  const [publishOnlineNow, setPublishOnlineNow] = useState(true);
  const [machineFormError, setMachineFormError] = useState<string | null>(null);
  const [savingMachine, setSavingMachine] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const onPartnerUpdateRef = useRef(onPartnerUpdate);
  onPartnerUpdateRef.current = onPartnerUpdate;

  // Operator Creation State
  const [isAddOperatorOpen, setIsAddOperatorOpen] = useState(false);
  const [opName, setOpName] = useState('');
  const [opEmail, setOpEmail] = useState('');
  const [opPhone, setOpPhone] = useState('');
  const [opPassword, setOpPassword] = useState('');
  const [opMachineId, setOpMachineId] = useState('');
  const [creatingOp, setCreatingOp] = useState(false);
  const [lastCreatedCredentials, setLastCreatedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);
  const [expandedOpHistoryId, setExpandedOpHistoryId] = useState<string | null>(null);

  // Booking Operator Dispatch map
  const [selectedOperatorForBooking, setSelectedOperatorForBooking] = useState<Record<string, string>>({});

  const getToken = () => localStorage.getItem('krishnova_partner_token') || '';
  const broadcaster = useLiveLocationBroadcaster(getToken);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchDashboard = useCallback(async () => {
    try {
      const token = getToken();
      if (!token) return;
      const res = await fetch('/api/partner/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPartner(data.partner);
        onPartnerUpdateRef.current(data.partner);
        setMachines(data.machines || []);
        setOperators(data.operators || []);
        setBookings(data.bookings || []);
      }
    } catch (err) {
      console.error('Partner dashboard error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleToggleMasterDuty = async () => {
    try {
      const nextOnline = !partner.isOnline;
      const res = await fetch('/api/partner/duty', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ isOnline: nextOnline }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      setPartner(data.partner);
      onPartnerUpdate(data.partner);
      if (data.machines) setMachines(data.machines);
      syncFleetToCloud().catch(() => {});
      showToast(
        'success',
        nextOnline
          ? language === 'hi'
            ? 'आपकी फ्लीट अब ऑनलाइन (ड्यूटी पर) है।'
            : 'Fleet is now ONLINE (taking machines out).'
          : language === 'hi'
          ? 'फ्लीट अब ऑफलाइन कर दी गई है।'
          : 'Fleet is now OFFLINE (machines returned).'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update duty status');
    }
  };

  const handleToggleMachineDuty = async (machineId: string, nextOnline: boolean) => {
    try {
      const res = await fetch(`/api/partner/machines/${machineId}/duty`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ isOnline: nextOnline }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      if (data.machine) {
        setMachines((prev) => prev.map((m) => (m.id === machineId ? data.machine : m)));
      }
      if (data.partner) {
        setPartner(data.partner);
        onPartnerUpdate(data.partner);
      }
      syncFleetToCloud().catch(() => {});
      showToast(
        'success',
        nextOnline
          ? language === 'hi'
            ? `${data.machine.machineTitle} अब ऑनलाइन है।`
            : `${data.machine.machineTitle} is now ONLINE.`
          : language === 'hi'
          ? `${data.machine.machineTitle} ऑफलाइन कर दी गई।`
          : `${data.machine.machineTitle} is now OFFLINE.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to toggle machine duty');
    }
  };

  const defaultPartnerArea = [partner.village, partner.district].filter(Boolean).join(', ');

  const openAddMachineModal = () => {
    setEditingMachineId(null);
    setMachineTitle('');
    setServiceCategory(services[0]?.id || 'Tractor Plowing');
    setBrandModel('');
    setRegNumber('');
    setFuelType('Diesel');
    setFuelIncluded(true);
    setOperatorIncluded(true);
    setUnit('acres');
    setBaseRatePerUnit(1200);
    setMinOrderUnits(1);
    setServiceRadiusKm(15);
    setDescription('');
    setMachinePhotoDataUrl('');
    setLocationLabel(defaultPartnerArea);
    setMachineLat('');
    setMachineLng('');
    setPublishOnlineNow(true);
    setMachineFormError(null);
    setIsMachineModalOpen(true);
  };

  const openEditMachineModal = (m: PartnerMachineListing) => {
    setEditingMachineId(m.id);
    setMachineTitle(m.machineTitle);
    setServiceCategory(m.serviceCategory);
    setBrandModel(m.brandModel);
    setRegNumber(m.regNumber);
    setFuelType(m.fuelType);
    setFuelIncluded(m.fuelIncluded);
    setOperatorIncluded(m.operatorIncluded);
    setUnit((m.unit as BillingUnitKey) || 'acres');
    setBaseRatePerUnit(m.baseRatePerUnit);
    setMinOrderUnits(m.minOrderUnits);
    setServiceRadiusKm(m.serviceRadiusKm);
    setDescription(m.description);
    setMachinePhotoDataUrl(m.photoDataUrl || '');
    setLocationLabel(m.locationLabel || defaultPartnerArea);
    setMachineLat(typeof m.machineLat === 'number' ? String(m.machineLat) : '');
    setMachineLng(typeof m.machineLng === 'number' ? String(m.machineLng) : '');
    setPublishOnlineNow(Boolean(m.isOnline));
    setMachineFormError(null);
    setIsMachineModalOpen(true);
  };

  const handleCaptureModalGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMachineFormError(
        language === 'hi'
          ? 'इस डिवाइस पर GPS लोकेशन उपलब्ध नहीं है।'
          : 'GPS geolocation is not supported on this device/browser.'
      );
      return;
    }
    setCapturingModalGps(true);
    setMachineFormError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMachineLat(pos.coords.latitude.toFixed(6));
        setMachineLng(pos.coords.longitude.toFixed(6));
        if (!locationLabel.trim() && defaultPartnerArea) {
          setLocationLabel(defaultPartnerArea);
        }
        setCapturingModalGps(false);
        showToast(
          'success',
          language === 'hi'
            ? 'मशीन की GPS लोकेशन कैप्चर हो गई!'
            : 'Machine GPS location captured!'
        );
      },
      (err) => {
        setCapturingModalGps(false);
        setMachineFormError(
          language === 'hi'
            ? `GPS लोकेशन नहीं मिल सकी: ${err.message}`
            : `Could not read GPS location: ${err.message}`
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleQuickShareMachineLocation = (m: PartnerMachineListing) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast(
        'error',
        language === 'hi'
          ? 'इस डिवाइस पर GPS लोकेशन उपलब्ध नहीं है।'
          : 'GPS geolocation is not supported on this device/browser.'
      );
      return;
    }
    const token = getToken();
    if (!token) {
      showToast(
        'error',
        language === 'hi' ? 'कृपया पुनः लॉगिन करें।' : 'Please sign in again.'
      );
      return;
    }
    setSharingLocationMachineId(m.id);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          const res = await fetch(`/api/partner/machines/${m.id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              machineLat: lat,
              machineLng: lng,
              locationLabel: m.locationLabel || defaultPartnerArea,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) {
            throw new Error(data.message || 'Failed to update location');
          }
          if (data.machine) {
            setMachines((prev) => prev.map((item) => (item.id === m.id ? data.machine : item)));
          }
          syncFleetToCloud().catch(() => {});
          showToast(
            'success',
            language === 'hi'
              ? `${m.machineTitle} की लोकेशन शेयर हो गई!`
              : `Geographical location shared for ${m.machineTitle}!`
          );
        } catch (err) {
          showToast(
            'error',
            err instanceof Error ? err.message : 'Failed to share location'
          );
        } finally {
          setSharingLocationMachineId(null);
        }
      },
      (err) => {
        setSharingLocationMachineId(null);
        showToast(
          'error',
          language === 'hi'
            ? `GPS लोकेशन नहीं मिल सकी: ${err.message}`
            : `Unable to fetch GPS: ${err.message}`
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const processMachinePhotoFile = async (file: File) => {
    setMachineFormError(null);
    if (!file.type.startsWith('image/')) {
      const msg = language === 'hi' ? 'कृपया एक मान्य फोटो (JPG/PNG) चुनें।' : 'Please select a valid image file.';
      setMachineFormError(msg);
      showToast('error', msg);
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      const msg = language === 'hi' ? 'फोटो 12MB से कम होना चाहिए।' : 'Photo file size must be under 12 MB.';
      setMachineFormError(msg);
      showToast('error', msg);
      return;
    }
    setUploadingPhoto(true);
    try {
      const compressed = await resizeMachinePhoto(file);
      setMachinePhotoDataUrl(compressed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process machine photo';
      setMachineFormError(msg);
      showToast('error', msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleMachinePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processMachinePhotoFile(file);
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    setMachineFormError(null);

    if (uploadingPhoto) {
      setMachineFormError(
        language === 'hi'
          ? 'कृपया फोटो प्रोसेस पूरा होने की प्रतीक्षा करें।'
          : 'Please wait for the machine photo to finish processing.'
      );
      return;
    }

    if (!machineTitle.trim()) {
      setMachineFormError(
        language === 'hi' ? 'कृपया मशीन का नाम / शीर्षक लिखें।' : 'Please enter a machine title.'
      );
      return;
    }

    const numericRate = Number(baseRatePerUnit);
    if (!numericRate || isNaN(numericRate) || numericRate <= 0) {
      setMachineFormError(
        language === 'hi'
          ? 'कृपया ₹0 से अधिक की वैध बुकिंग दर दर्ज करें।'
          : 'Please enter a valid booking rate greater than ₹0.'
      );
      return;
    }

    const hasLatText = machineLat.trim().length > 0;
    const hasLngText = machineLng.trim().length > 0;
    if (hasLatText !== hasLngText) {
      setMachineFormError(
        language === 'hi'
          ? 'कृपया अक्षांश (Latitude) और देशांतर (Longitude) दोनों दर्ज करें या खाली छोड़ें।'
          : 'Please provide both Latitude and Longitude coordinates, or clear both.'
      );
      return;
    }

    let parsedLat: number | null = null;
    let parsedLng: number | null = null;
    if (hasLatText && hasLngText) {
      const latNum = Number(machineLat);
      const lngNum = Number(machineLng);
      if (
        !Number.isFinite(latNum) ||
        !Number.isFinite(lngNum) ||
        latNum < -90 ||
        latNum > 90 ||
        lngNum < -180 ||
        lngNum > 180
      ) {
        setMachineFormError(
          language === 'hi'
            ? 'कृपया वैध अक्षांश (-90 से 90) और देशांतर (-180 से 180) दर्ज करें।'
            : 'Please enter valid coordinates (Lat -90..90, Lng -180..180).'
        );
        return;
      }
      parsedLat = Number(latNum.toFixed(6));
      parsedLng = Number(lngNum.toFixed(6));
    }

    const token = getToken();
    if (!token) {
      setMachineFormError(
        language === 'hi'
          ? 'आपका लॉगिन सत्र समाप्त हो गया है। कृपया पुनः पार्टनर लॉगिन करें।'
          : 'Your Partner login session has expired. Please sign out and sign in again.'
      );
      return;
    }

    setSavingMachine(true);
    try {
      const payload = {
        machineTitle: machineTitle.trim(),
        serviceCategory: serviceCategory || services[0]?.id || 'Tractor Plowing',
        brandModel: brandModel.trim() || machineTitle.trim(),
        regNumber: regNumber.trim().toUpperCase(),
        fuelType,
        fuelIncluded,
        operatorIncluded,
        unit,
        baseRatePerUnit: numericRate,
        minOrderUnits: Math.max(1, Number(minOrderUnits) || 1),
        serviceRadiusKm: Math.max(1, Number(serviceRadiusKm) || 15),
        description: description.trim(),
        photoDataUrl: machinePhotoDataUrl || '',
        locationLabel: locationLabel.trim(),
        machineLat: parsedLat,
        machineLng: parsedLng,
        isOnline: publishOnlineNow,
      };

      const url = editingMachineId
        ? `/api/partner/machines/${editingMachineId}`
        : '/api/partner/machines';
      const method = editingMachineId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let data: {
        success?: boolean;
        message?: string;
        machine?: PartnerMachineListing;
        priceResetForReview?: boolean;
      } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        // Non-JSON response (e.g., payload too large or gateway error)
      }

      if (!res.ok || !data.success) {
        if (res.status === 401) {
          throw new Error(
            language === 'hi'
              ? 'लॉगिन सत्र समाप्त हो गया है। कृपया लॉगआउट करके पुनः लॉगिन करें।'
              : 'Session expired. Please log out and sign in again as a verified Partner.'
          );
        }
        if (res.status === 413) {
          throw new Error(
            language === 'hi'
              ? 'अपलोड की गई फोटो बहुत बड़ी है। कृपया छोटी फोटो चुनें।'
              : 'Uploaded photo is too large. Please choose a smaller photo.'
          );
        }
        throw new Error(data.message || `Failed to publish machine (HTTP ${res.status})`);
      }

      setIsMachineModalOpen(false);
      await fetchDashboard();
      syncFleetToCloud().catch(() => {});
      showToast(
        'success',
        editingMachineId
          ? data.priceResetForReview
            ? language === 'hi'
              ? 'दरें अपडेट हुईं और एडमिन मूल्य सत्यापन के लिए भेजी गईं।'
              : 'Price updated and sent to Admin for verification before going live.'
            : language === 'hi'
            ? 'मशीन विवरण अपडेट हुए।'
            : 'Machine details updated.'
          : language === 'hi'
          ? 'मशीन प्रकाशित हुई और मूल्य सत्यापन के लिए एडमिन को भेजी गई।'
          : 'Machine published and sent to Admin for price verification!'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error publishing machine';
      setMachineFormError(msg);
      showToast('error', msg);
    } finally {
      setSavingMachine(false);
    }
  };

  const handleDeleteMachine = async (machineId: string) => {
    try {
      const res = await fetch(`/api/partner/machines/${machineId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      setConfirmDeleteId(null);
      await fetchDashboard();
      syncFleetToCloud().catch(() => {});
      showToast('success', language === 'hi' ? 'मशीन हटाई गई।' : 'Machine listing removed.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleCreateOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingOp(true);
    try {
      const res = await fetch('/api/partner/operators', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          name: opName.trim(),
          email: opEmail.trim(),
          phone: opPhone.trim(),
          password: opPassword,
          assignedMachineId: opMachineId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to create operator');

      if (data.operator) {
        saveOperatorProfileForLogin(data.operator);
      }
      setLastCreatedCredentials({
        name: opName.trim(),
        email: opEmail.trim().toLowerCase(),
        password: opPassword,
      });
      setOpName('');
      setOpEmail('');
      setOpPhone('');
      setOpPassword('');
      setOpMachineId('');
      setIsAddOperatorOpen(false);
      await fetchDashboard();
      syncFleetToCloud().catch(() => {});
      showToast(
        'success',
        language === 'hi'
          ? 'ऑपरेटर लॉगिन तैयार है। Gmail व पासवर्ड ऑपरेटर को साझा करें।'
          : 'Operator created! Share the Gmail ID & password with your operator.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error creating operator');
    } finally {
      setCreatingOp(false);
    }
  };

  const handleToggleOperatorActive = async (operatorId: string) => {
    try {
      const res = await fetch(`/api/partner/operators/${operatorId}/toggle`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (data.success) {
        await fetchDashboard();
        syncFleetToCloud().catch(() => {});
      }
    } catch {
      showToast('error', 'Failed to update operator status');
    }
  };

  const handleAssignBooking = async (bookingId: string) => {
    const operatorId = selectedOperatorForBooking[bookingId] || operators.find((o) => o.active)?.id;
    if (!operatorId) {
      showToast('error', language === 'hi' ? 'पहले एक ऑपरेटर जोड़ें/चुनें' : 'Add or select an active operator first');
      return;
    }
    try {
      const res = await fetch(`/api/partner/bookings/${bookingId}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ operatorId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      await fetchDashboard();
      showToast(
        'success',
        language === 'hi' ? 'ऑर्डर ऑपरेटर को भेजा गया।' : 'Order dispatched to operator.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Assignment failed');
    }
  };

  const onlineMachinesCount = machines.filter((m) => m.isOnline).length;
  const totalAccepted = operators.reduce((s, o) => s + o.acceptedCount, 0);
  const totalRejected = operators.reduce((s, o) => s + o.rejectedCount, 0);

  return (
    <div className="min-h-screen bg-[#081018] text-slate-100 pb-20">
      {/* SINGLE UNIFIED GLASS HEADER */}
      <header className="sticky top-0 z-30 glass-dark pt-safe shadow-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-0.5 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <img
                src="/src/assets/images/krishnova_logo_1797645069839.jpg"
                alt="KrishNova Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-sm sm:text-base text-white truncate">
                  {partner.businessName}
                </h1>
                <span className="text-[11px] font-bold text-emerald-400 shrink-0">
                  · {language === 'hi' ? 'सत्यापित पार्टनर' : 'Verified Partner'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {partner.fullName} · {partner.village}, {partner.district}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Master Go Online / Go Offline Button */}
            <button
              type="button"
              onClick={handleToggleMasterDuty}
              className={`min-h-[40px] px-3 sm:px-4 rounded-xl font-black text-xs flex items-center gap-1.5 transition cursor-pointer shadow ${
                partner.isOnline
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600'
              }`}
            >
              <Power className="w-4 h-4 shrink-0" />
              <span>
                {partner.isOnline
                  ? language === 'hi'
                    ? 'ऑनलाइन (ऑफ करें)'
                    : 'Online · Tap to Go Offline'
                  : language === 'hi'
                  ? 'ऑफलाइन (ऑन करें)'
                  : 'Offline · Go Online'}
              </span>
            </button>

            <LanguageToggle theme="dark" className="border-slate-700 bg-slate-900/80" />

            <button
              type="button"
              onClick={fetchDashboard}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {onSwitchHome && (
              <button
                type="button"
                onClick={onSwitchHome}
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                title="Home"
              >
                <Home className="w-4 h-4" />
                <span className="hidden md:inline">{language === 'hi' ? 'होम' : 'Home'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="min-h-[38px] px-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{language === 'hi' ? 'लॉगआउट' : 'Logout'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="max-w-7xl mx-auto px-3 sm:px-5 flex gap-1 border-t border-slate-800/80 text-xs overflow-x-auto no-scrollbar">
          {[
            {
              id: 'machines' as const,
              icon: Tractor,
              labelHi: `मशीनरी व कीमत (${machines.length})`,
              labelEn: `Machines & Pricing (${machines.length})`,
            },
            {
              id: 'orders' as const,
              icon: CalendarCheck,
              labelHi: `बुकिंग व ड्यूटी लॉग (${bookings.length})`,
              labelEn: `Orders & Duty Log (${bookings.length})`,
            },
            {
              id: 'operators' as const,
              icon: Users,
              labelHi: `ऑपरेटर व इतिहास (${operators.length})`,
              labelEn: `Operators & History (${operators.length})`,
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
                    ? 'border-emerald-400 text-emerald-400 bg-slate-800/40'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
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
              toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}

        <CloudSyncBanner onRestored={fetchDashboard} compact />

        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className="neu-dark p-4 rounded-2xl">
            <span className="text-[11px] uppercase font-bold text-slate-400 block">
              {language === 'hi' ? 'मेरी मशीनें' : 'Listed Machines'}
            </span>
            <div className="text-2xl font-black text-white mt-1">
              {machines.length}{' '}
              <span className="text-xs font-bold text-emerald-400">
                · {onlineMachinesCount} {language === 'hi' ? 'ऑनलाइन' : 'Online'}
              </span>
            </div>
          </div>

          <div className="neu-dark p-4 rounded-2xl">
            <span className="text-[11px] uppercase font-bold text-slate-400 block">
              {language === 'hi' ? 'ऑपरेटर टीम' : 'Operators'}
            </span>
            <div className="text-2xl font-black text-white mt-1">
              {operators.length}{' '}
              <span className="text-xs font-bold text-sky-400">
                · {operators.filter((o) => o.isOnline).length}{' '}
                {language === 'hi' ? 'ड्यूटी पर' : 'On Duty'}
              </span>
            </div>
          </div>

          <div className="neu-dark p-4 rounded-2xl">
            <span className="text-[11px] uppercase font-bold text-slate-400 block">
              {language === 'hi' ? 'स्वीकृत / अस्वीकृत ऑर्डर' : 'Operator Order Stats'}
            </span>
            <div className="text-lg font-black mt-1.5 flex items-center gap-3">
              <span className="text-emerald-400">✓ {totalAccepted}</span>
              <span className="text-rose-400">✕ {totalRejected}</span>
            </div>
          </div>

          <div className="neu-dark p-4 rounded-2xl">
            <span className="text-[11px] uppercase font-bold text-slate-400 block">
              {language === 'hi' ? 'ड्यूटी स्थिति' : 'Fleet Duty Status'}
            </span>
            <div
              className={`text-lg font-black mt-1.5 ${
                partner.isOnline ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {partner.isOnline
                ? language === 'hi'
                  ? 'ऑनलाइन (मशीन खेत पर)'
                  : 'ONLINE (Out on Duty)'
                : language === 'hi'
                ? 'ऑफलाइन (वापस यार्ड में)'
                : 'OFFLINE (At Yard)'}
            </div>
          </div>
        </div>

        {loading && (
          <div className="neu-dark rounded-3xl p-10 text-center text-sm text-slate-400">
            {language === 'hi' ? 'डेटा लोड हो रहा है...' : 'Loading Partner workspace...'}
          </div>
        )}

        {/* TAB 1: MACHINES CATALOG */}
        {!loading && activeTab === 'machines' && (
          <div className="space-y-4">
            <div className="neu-dark p-4 sm:p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  {language === 'hi'
                    ? 'मशीन व कीमत कैटलॉग'
                    : 'Machine & Pricing Catalog'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {language === 'hi'
                    ? 'हर मशीन की फोटो, बुकिंग दर और भौगोलिक लोकेशन (GPS) जोड़ें। बाहर निकलते समय Go Online दबाएं।'
                    : 'Add your machine photo, booking rate, and geographical location. Toggle Go Online when taking a machine out.'}
                </p>
              </div>
              <button
                type="button"
                onClick={openAddMachineModal}
                className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer shrink-0 shadow-lg shadow-emerald-500/20"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {language === 'hi' ? '+ नई मशीन व लोकेशन जोड़ें' : '+ Add Machine & Location'}
                </span>
              </button>
            </div>

            {machines.length === 0 ? (
              <div className="neu-dark rounded-3xl p-10 text-center space-y-3">
                <Tractor className="w-12 h-12 mx-auto text-slate-500" />
                <p className="text-sm font-bold text-slate-300">
                  {language === 'hi'
                    ? 'अभी कोई मशीन नहीं जोड़ी गई है।'
                    : 'No machines added yet.'}
                </p>
                <button
                  type="button"
                  onClick={openAddMachineModal}
                  className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
                >
                  {language === 'hi' ? 'अपनी पहली मशीन जोड़ें' : 'Add Your First Machine'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {machines.map((m) => (
                  <div
                    key={m.id}
                    className="neu-dark rounded-3xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <MachineryVisual
                            serviceId={m.serviceCategory}
                            title={m.machineTitle}
                            imageUrl={m.photoDataUrl}
                            alt={m.machineTitle}
                            className="w-24 h-20 rounded-2xl shrink-0 border border-slate-700/70"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-emerald-400">
                              {m.serviceCategory}
                              {m.regNumber ? ` · ${m.regNumber}` : ''}
                            </div>
                            <h3 className="text-base sm:text-lg font-extrabold text-white mt-0.5 truncate">
                              {m.machineTitle}
                            </h3>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {m.brandModel} · {m.fuelType} ·{' '}
                              {m.fuelIncluded
                                ? language === 'hi'
                                  ? 'डीजल शामिल'
                                  : 'Fuel Incl.'
                                : language === 'hi'
                                ? 'डीजल अलग'
                                : 'Fuel Extra'}{' '}
                              ·{' '}
                              {m.operatorIncluded
                                ? language === 'hi'
                                  ? 'ऑपरेटर शामिल'
                                  : 'Operator Incl.'
                                : language === 'hi'
                                ? 'ऑपरेटर अलग'
                                : 'Machine Only'}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-xl font-black text-amber-400">
                            ₹{m.baseRatePerUnit.toLocaleString('en-IN')}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            / {getBillingUnitShortLabel(m.unit, language)} · {language === 'hi' ? 'न्यूनतम' : 'min'} {m.minOrderUnits}
                          </div>
                          {m.priceVerificationStatus === 'pending' && (
                            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-300">
                              <Clock className="w-3 h-3" />
                              <span>
                                {language === 'hi' ? 'मूल्य सत्यापन बाकी' : 'Price Pending'}
                              </span>
                            </div>
                          )}
                          {m.priceVerificationStatus === 'rejected' && (
                            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-[10px] font-bold text-rose-300">
                              <XCircle className="w-3 h-3" />
                              <span>
                                {language === 'hi' ? 'मूल्य अस्वीकृत' : 'Price Rejected'}
                              </span>
                            </div>
                          )}
                          {m.priceVerificationStatus === 'verified' && (
                            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-300">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>
                                {language === 'hi' ? 'मूल्य सत्यापित' : 'Price Verified'}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {m.priceVerificationStatus === 'pending' && (
                        <div className="px-3 py-2 rounded-2xl bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200 flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                          <span>
                            {language === 'hi'
                              ? 'यह मशीन और इसका मूल्य एडमिन सत्यापन के लिए भेजा गया है। स्वीकृति के बाद यह किसानों को दिखाई देगी।'
                              : 'Sent to Admin for price verification. It will appear to farmers once approved.'}
                          </span>
                        </div>
                      )}

                      {m.priceVerificationStatus === 'rejected' && (
                        <div className="px-3 py-2 rounded-2xl bg-rose-500/10 border border-rose-400/30 text-[11px] text-rose-200 flex items-center gap-2">
                          <XCircle className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                          <span>
                            {language === 'hi'
                              ? `एडमिन ने यह मूल्य अस्वीकार किया${m.priceVerificationNote ? `: ${m.priceVerificationNote}` : '।' } कृपया Edit दबाकर नया मूल्य भेजें।`
                              : `Admin rejected this price${m.priceVerificationNote ? `: ${m.priceVerificationNote}` : '.'} Edit the price to resubmit.`}
                          </span>
                        </div>
                      )}

                      {m.description && (
                        <p className="text-xs text-slate-300 leading-relaxed">{m.description}</p>
                      )}

                      {/* Geographical Location Box */}
                      <div className="p-3 rounded-2xl neu-dark-inset border border-slate-700/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-start gap-2 min-w-0">
                          <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-200 truncate">
                              {m.locationLabel ||
                                defaultPartnerArea ||
                                (language === 'hi' ? 'लोकेशन सेट नहीं है' : 'Location not set')}
                            </div>
                            {typeof m.machineLat === 'number' && typeof m.machineLng === 'number' ? (
                              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-emerald-300 tabular-nums">
                                <span>
                                  {m.machineLat.toFixed(5)}, {m.machineLng.toFixed(5)}
                                </span>
                                <a
                                  href={`https://www.google.com/maps?q=${m.machineLat},${m.machineLng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline font-bold text-amber-300 hover:text-amber-200"
                                >
                                  {language === 'hi' ? 'मैप देखें' : 'View on Map'}
                                </a>
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {language === 'hi'
                                  ? 'GPS पिन अभी शेयर नहीं किया गया'
                                  : 'GPS coordinates not shared yet'}
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleQuickShareMachineLocation(m)}
                          disabled={sharingLocationMachineId === m.id}
                          className="min-h-[34px] px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 shrink-0"
                        >
                          <LocateFixed className="w-3.5 h-3.5" />
                          <span>
                            {sharingLocationMachineId === m.id
                              ? language === 'hi'
                                ? 'लोकेशन ले रहा है...'
                                : 'Sharing...'
                              : typeof m.machineLat === 'number'
                              ? language === 'hi'
                                ? 'GPS अपडेट करें'
                                : 'Update GPS'
                              : language === 'hi'
                              ? 'GPS लोकेशन शेयर करें'
                              : 'Share GPS'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      {/* Per-Machine Go Online / Go Offline */}
                      <button
                        type="button"
                        onClick={() => handleToggleMachineDuty(m.id, !m.isOnline)}
                        className={`min-h-[42px] px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition cursor-pointer ${
                          m.isOnline
                            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        <Power className="w-4 h-4" />
                        <span>
                          {m.isOnline
                            ? language === 'hi'
                              ? 'ऑनलाइन — वापस आने पर ऑफ करें'
                              : 'Online · Tap Go Offline on Return'
                            : language === 'hi'
                            ? 'बाहर ले जाते समय Go Online दबाएं'
                            : 'Go Online (Taking Machine Out)'}
                        </span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditMachineModal(m)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{language === 'hi' ? 'संपादित' : 'Edit'}</span>
                        </button>

                        {confirmDeleteId === m.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteMachine(m.id)}
                              className="min-h-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                            >
                              {language === 'hi' ? 'हटाएं' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] px-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                            >
                              {language === 'hi' ? 'रद्द' : 'No'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(m.id)}
                            className="min-h-[40px] min-w-[40px] rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 flex items-center justify-center cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ORDERS & DUTY LOG */}
        {!loading && activeTab === 'orders' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              <div className="neu-dark p-4 rounded-3xl">
                <h3 className="text-base font-extrabold text-white">
                  {language === 'hi'
                    ? 'बुकिंग ऑर्डर और ऑपरेटर डिस्पैच'
                    : 'Incoming Orders & Operator Dispatch'}
                </h3>
                <p className="text-xs text-slate-400">
                  {language === 'hi'
                    ? 'सीधे अपने किसी ऑपरेटर को ऑर्डर भेजें या उनके लाइव स्वीकार/अस्वीकार स्टेटस देखें।'
                    : 'Assign bookings directly to one of your operators or let online operators accept.'}
                </p>
              </div>

              {bookings.length === 0 ? (
                <div className="neu-dark rounded-3xl p-10 text-center text-slate-400 text-sm">
                  {language === 'hi' ? 'अभी कोई बुकिंग नहीं आई है।' : 'No matching bookings available yet.'}
                </div>
              ) : (
                bookings.map((b) => {
                  const isBroadcastingThis =
                    broadcaster.sharingGps && broadcaster.activeBookingId === b.id;
                  const currentPhase: BookingTrackingPhase =
                    b.liveTracking?.phase ||
                    (b.status === 'In-Progress'
                      ? 'working'
                      : b.status === 'Confirmed'
                      ? 'dispatched'
                      : b.status === 'Completed' || b.status === 'Verified'
                      ? 'completed'
                      : 'idle');
                  const isActiveOrder =
                    b.status !== 'Completed' && b.status !== 'Verified' && b.status !== 'Cancelled';

                  return (
                    <div key={b.id} className="neu-dark rounded-3xl p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold text-amber-400">
                            <span>
                              {b.id} · {b.status}
                            </span>
                            {b.liveTracking?.trackingActive && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-sans font-bold text-sky-300 bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 rounded-md">
                                <Radio className="w-3 h-3" />
                                {currentPhase.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                          <h4 className="font-extrabold text-base text-white mt-0.5">
                            {b.serviceType} ({b.acresOrHours} {b.unit})
                          </h4>
                          <p className="text-xs text-slate-300 mt-1">
                            {b.customerName} · +91 {b.customerMobile} · {b.customerVillage},{' '}
                            {b.customerDistrict}
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                            {b.scheduledDate} · {b.scheduledSlot}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="text-lg font-black text-emerald-400">
                            ₹{b.finalEstimatedAmount.toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>

                      {b.assignedOperator ? (
                        <div className="p-2.5 rounded-xl neu-dark-inset text-xs text-emerald-300">
                          {language === 'hi' ? 'आवंटित ऑपरेटर:' : 'Assigned:'} {b.assignedOperator.name}{' '}
                          ({b.assignedOperatorEmail || b.assignedOperator.phone})
                          {b.assignedOperator.regNumber ? ` · ${b.assignedOperator.regNumber}` : ''}
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-800">
                          <select
                            value={selectedOperatorForBooking[b.id] || ''}
                            onChange={(e) =>
                              setSelectedOperatorForBooking((prev) => ({
                                ...prev,
                                [b.id]: e.target.value,
                              }))
                            }
                            className="flex-1 px-3 py-2.5 rounded-xl neu-dark-inset text-base sm:text-xs text-white"
                          >
                            <option value="">
                              {language === 'hi' ? '-- ऑपरेटर चुनें --' : '-- Select Operator --'}
                            </option>
                            {operators
                              .filter((o) => o.active)
                              .map((op) => (
                                <option key={op.id} value={op.id}>
                                  {op.name} ({op.email}) {op.isOnline ? '[Online]' : '[Offline]'}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleAssignBooking(b.id)}
                            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer shrink-0"
                          >
                            {language === 'hi' ? 'ऑपरेटर को भेजें' : 'Dispatch to Operator'}
                          </button>
                        </div>
                      )}

                      {isActiveOrder && (
                        <div className="p-3 rounded-2xl neu-dark-inset space-y-2 border border-sky-500/20">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                              <Navigation className="w-3.5 h-3.5 text-sky-400" />
                              {language === 'hi'
                                ? 'मशीन लाइव लोकेशन शेयरिंग:'
                                : 'Fleet Live GPS Sharing:'}
                            </span>

                            <button
                              type="button"
                              onClick={() => {
                                if (isBroadcastingThis) {
                                  broadcaster.stopGpsWatch();
                                  showToast(
                                    'success',
                                    language === 'hi' ? 'GPS शेयरिंग रोकी गई।' : 'Fleet GPS stopped.'
                                  );
                                } else {
                                  broadcaster.startLiveGps(
                                    b.id,
                                    b.status === 'In-Progress' ? 'working' : 'en_route'
                                  );
                                  showToast(
                                    'success',
                                    language === 'hi'
                                      ? 'किसान को लाइव लोकेशन भेजा जा रहा है।'
                                      : 'Streaming fleet GPS to farmer!'
                                  );
                                }
                              }}
                              className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                                isBroadcastingThis
                                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                                  : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                              }`}
                            >
                              {isBroadcastingThis ? (
                                <>
                                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                                  <span>
                                    {language === 'hi' ? 'GPS रोकें' : 'Stop Fleet GPS'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <LocateFixed className="w-3.5 h-3.5" />
                                  <span>
                                    {language === 'hi' ? 'फ्लीट GPS शेयर करें' : 'Share Fleet GPS'}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>

                          {broadcaster.activeBookingId === b.id && broadcaster.lastCoords && (
                            <div className="text-[11px] font-mono text-emerald-300">
                              GPS: {broadcaster.lastCoords.lat.toFixed(5)},{' '}
                              {broadcaster.lastCoords.lng.toFixed(5)}
                            </div>
                          )}

                          {broadcaster.activeBookingId === b.id && broadcaster.error && (
                            <div className="text-[11px] text-rose-300">{broadcaster.error}</div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                { id: 'dispatched', en: 'Dispatched', hi: 'रवाना' },
                                { id: 'en_route', en: 'En Route', hi: 'रास्ते में' },
                                { id: 'arrived', en: 'Arrived', hi: 'पहुँचे' },
                                { id: 'working', en: 'Working', hi: 'काम जारी' },
                              ] as const
                            ).map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={async () => {
                                  const ok = await broadcaster.sendPhaseUpdate(b.id, st.id);
                                  if (ok) {
                                    await fetchDashboard();
                                    showToast(
                                      'success',
                                      language === 'hi'
                                        ? `स्टेटस अपडेट: ${st.hi}`
                                        : `Tracking phase: ${st.en}`
                                    );
                                  }
                                }}
                                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                                  currentPhase === st.id
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                                }`}
                              >
                                {language === 'hi' ? st.hi : st.en}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Duty Online / Offline History Log */}
            <div className="lg:col-span-5 space-y-3">
              <div className="neu-dark p-4 rounded-3xl flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                    <History className="w-4 h-4 text-emerald-400" />
                    <span>{language === 'hi' ? 'ऑनलाइन / ऑफलाइन लॉग' : 'Go Online / Offline Log'}</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    {language === 'hi'
                      ? 'मशीन बाहर जाने व वापस आने का समय रिकॉर्ड'
                      : 'Timestamps recorded whenever owner or operator toggles duty'}
                  </p>
                </div>
              </div>

              <div className="neu-dark rounded-3xl p-4 space-y-2.5 max-h-[540px] overflow-y-auto">
                {!partner.dutyHistory || partner.dutyHistory.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    {language === 'hi'
                      ? 'अभी तक कोई ऑनलाइन/ऑफलाइन गतिविधि दर्ज नहीं है।'
                      : 'No Go Online / Go Offline transitions logged yet.'}
                  </p>
                ) : (
                  partner.dutyHistory.map((ev, idx) => (
                    <div
                      key={`${ev.timestamp}_${idx}`}
                      className="p-3 rounded-2xl neu-dark-inset flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div
                          className={`font-bold ${
                            ev.action === 'online' ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {ev.action === 'online'
                            ? language === 'hi'
                              ? '● ऑनलाइन (मशीन बाहर गई)'
                              : '● Went Online (Machine Out)'
                            : language === 'hi'
                            ? '○ ऑफलाइन (वापस आई)'
                            : '○ Went Offline (Returned)'}
                        </div>
                        <div className="text-slate-300 truncate mt-0.5">
                          {ev.actorName} ({ev.actorRole})
                          {ev.machineTitle ? ` · ${ev.machineTitle}` : ''}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: OPERATORS (GMAIL + PASSWORD) & ACCEPT/REJECT HISTORY */}
        {!loading && activeTab === 'operators' && (
          <div className="space-y-4">
            <div className="neu-dark p-4 sm:p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  {language === 'hi'
                    ? 'ऑपरेटर अकाउंट (Gmail + पासवर्ड) व ऑर्डर इतिहास'
                    : 'Operator Accounts (Gmail + Password) & Order History'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {language === 'hi'
                    ? 'अपने ड्राइवर/ऑपरेटर को Gmail आईडी व पासवर्ड दें ताकि वे ऑपरेटर ऐप से ऑर्डर स्वीकार या अस्वीकार कर सकें।'
                    : 'Create Gmail ID & password logins for your operators and monitor how many orders they accepted or rejected.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsAddOperatorOpen(true)}
                className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {language === 'hi' ? '+ नया ऑपरेटर बनाएं' : '+ Create Operator Login'}
                </span>
              </button>
            </div>

            {lastCreatedCredentials && (
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs space-y-1.5">
                <div className="font-bold text-emerald-300 text-sm">
                  {language === 'hi'
                    ? 'ऑपरेटर लॉगिन तैयार — कृपया इसे अपने ऑपरेटर को दें:'
                    : 'Operator Credentials Created — Share with Operator:'}
                </div>
                <div className="font-mono text-white">
                  Name: {lastCreatedCredentials.name} · Gmail ID: {lastCreatedCredentials.email} · Password:{' '}
                  {lastCreatedCredentials.password}
                </div>
              </div>
            )}

            {operators.length === 0 ? (
              <div className="neu-dark rounded-3xl p-10 text-center space-y-3">
                <Users className="w-12 h-12 mx-auto text-slate-500" />
                <p className="text-sm font-bold text-slate-300">
                  {language === 'hi'
                    ? 'अभी कोई ऑपरेटर नहीं जोड़ा गया है।'
                    : 'No operators created yet.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {operators.map((op) => {
                  const totalDecided = op.acceptedCount + op.rejectedCount;
                  const acceptRate =
                    totalDecided > 0 ? Math.round((op.acceptedCount / totalDecided) * 100) : 0;
                  const isExpanded = expandedOpHistoryId === op.id;

                  return (
                    <div key={op.id} className="neu-dark rounded-3xl p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-extrabold text-white">{op.name}</h3>
                            <span
                              className={`text-xs font-bold ${
                                op.isOnline ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            >
                              · {op.isOnline ? 'Online' : 'Offline'}
                            </span>
                            {!op.active && (
                              <span className="text-xs font-bold text-rose-400">· Disabled</span>
                            )}
                          </div>
                          <div className="text-xs text-slate-300 flex flex-wrap items-center gap-3">
                            <span className="flex items-center gap-1 font-mono text-sky-300">
                              <Mail className="w-3.5 h-3.5" /> {op.email}
                            </span>
                            <span className="flex items-center gap-1 font-mono">
                              <Phone className="w-3.5 h-3.5 text-slate-400" /> {op.phone}
                            </span>
                          </div>
                          {op.assignedMachineTitle && (
                            <p className="text-xs text-slate-400">
                              {language === 'hi' ? 'सौंपी गई मशीन:' : 'Assigned Machine:'}{' '}
                              <span className="text-slate-200 font-semibold">
                                {op.assignedMachineTitle} ({op.assignedRegNumber})
                              </span>
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 tabular-nums">
                          <div className="flex items-center gap-4 text-xs">
                            <div>
                              <span className="text-slate-400 block">
                                {language === 'hi' ? 'स्वीकृत' : 'Accepted'}
                              </span>
                              <span className="text-lg font-black text-emerald-400">
                                {op.acceptedCount}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">
                                {language === 'hi' ? 'अस्वीकृत' : 'Rejected'}
                              </span>
                              <span className="text-lg font-black text-rose-400">
                                {op.rejectedCount}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">
                                {language === 'hi' ? 'स्वीकार दर' : 'Rate'}
                              </span>
                              <span className="text-lg font-black text-amber-300">{acceptRate}%</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOpHistoryId(isExpanded ? null : op.id)
                              }
                              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>
                                {language === 'hi' ? 'ऑर्डर इतिहास' : 'Order History'} (
                                {op.orderHistory.length})
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleOperatorActive(op.id)}
                              className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                                op.active
                                  ? 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                                  : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              }`}
                            >
                              {op.active
                                ? language === 'hi'
                                  ? 'बंद करें'
                                  : 'Disable'
                                : language === 'hi'
                                ? 'सक्रिय करें'
                                : 'Enable'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="pt-3 border-t border-slate-800 space-y-2">
                          <div className="text-xs font-bold text-slate-400 uppercase">
                            {language === 'hi'
                              ? 'स्वीकृत व अस्वीकृत ऑर्डर इतिहास'
                              : 'Accepted & Rejected Order Log'}
                          </div>
                          {op.orderHistory.length === 0 ? (
                            <p className="text-xs text-slate-500 py-2">
                              {language === 'hi'
                                ? 'इस ऑपरेटर ने अभी तक कोई ऑर्डर स्वीकार या अस्वीकार नहीं किया है।'
                                : 'No order decisions recorded yet for this operator.'}
                            </p>
                          ) : (
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                              {op.orderHistory.map((item) => (
                                <div
                                  key={item.id}
                                  className="p-3 rounded-2xl neu-dark-inset flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                  <div>
                                    <div className="flex items-center gap-2 font-bold">
                                      {item.decision === 'accepted' ? (
                                        <span className="text-emerald-400 flex items-center gap-1">
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          {language === 'hi' ? 'स्वीकृत' : 'Accepted'}
                                        </span>
                                      ) : (
                                        <span className="text-rose-400 flex items-center gap-1">
                                          <XCircle className="w-3.5 h-3.5" />
                                          {language === 'hi' ? 'अस्वीकृत' : 'Rejected'}
                                        </span>
                                      )}
                                      <span className="text-slate-300 font-mono">{item.bookingId}</span>
                                      <span className="text-white">{item.serviceType}</span>
                                    </div>
                                    <p className="text-slate-400 mt-0.5">
                                      {item.customerName} · {item.customerVillage} · {item.acresOrHours}{' '}
                                      {item.unit}
                                      {item.reason ? ` · Reason: ${item.reason}` : ''}
                                    </p>
                                  </div>
                                  <div className="text-right tabular-nums shrink-0">
                                    <div className="font-bold text-amber-300">
                                      ₹{item.amount.toLocaleString('en-IN')}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {new Date(item.decidedAt).toLocaleString()}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL: MACHINE & GEOGRAPHICAL LOCATION BUILDER */}
      {isMachineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-2xl glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 text-white max-h-[92dvh] overflow-y-auto animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setIsMachineModalOpen(false)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pr-10">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <Wrench className="w-5 h-5 text-emerald-400" />
                <span>
                  {editingMachineId
                    ? language === 'hi'
                      ? 'मशीन व लोकेशन संपादित करें'
                      : 'Edit Machine & Location'
                    : language === 'hi'
                    ? 'नई मशीन, दर व लोकेशन जोड़ें'
                    : 'Add Machine, Rate & Location'}
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {language === 'hi'
                  ? 'मशीन का विवरण, बुकिंग दर और भौगोलिक लोकेशन (GPS) दर्ज करें।'
                  : 'Enter your machine details, booking rate, and share its geographical location.'}
              </p>
            </div>

            <form onSubmit={handleSaveMachine} noValidate className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'मशीन का नाम / शीर्षक *' : 'Machine Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={machineTitle}
                    onChange={(e) => setMachineTitle(e.target.value)}
                    placeholder="e.g. Swaraj 855 FE + 7ft Rotavator"
                    className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'सेवा श्रेणी *' : 'Service Category *'}
                  </label>
                  <select
                    value={serviceCategory}
                    onChange={(e) => setServiceCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {language === 'hi' ? s.titleHindi || s.title : s.title}
                      </option>
                    ))}
                    <option value="Custom Agri Machine">Custom Agri Machine</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'ब्रांड व मॉडल' : 'Brand & Model'}
                </label>
                <input
                  type="text"
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  placeholder="John Deere 5310"
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'ईंधन प्रकार' : 'Fuel Type'}
                  </label>
                  <select
                    value={fuelType}
                    onChange={(e) =>
                      setFuelType(e.target.value as 'Diesel' | 'Electric' | 'Hybrid' | 'Tractor PTO')
                    }
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  >
                    <option value="Diesel">Diesel</option>
                    <option value="Tractor PTO">Tractor PTO</option>
                    <option value="Electric">Electric</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'बिल इकाई' : 'Billing Unit'}
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  >
                    {BILLING_UNITS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {language === 'hi' ? opt.labelHi : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'न्यूनतम ऑर्डर' : 'Min Order'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={minOrderUnits}
                    onChange={(e) => setMinOrderUnits(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'सेवा क्षेत्र (किमी)' : 'Radius (km)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={serviceRadiusKm}
                    onChange={(e) => setServiceRadiusKm(Number(e.target.value) || 15)}
                    className="w-full px-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fuelIncluded}
                    onChange={(e) => setFuelIncluded(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span>{language === 'hi' ? 'दर में डीजल शामिल है' : 'Diesel / Fuel Included'}</span>
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={operatorIncluded}
                    onChange={(e) => setOperatorIncluded(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span>{language === 'hi' ? 'दर में ऑपरेटर शामिल है' : 'Operator Included'}</span>
                </label>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'मशीन विवरण / नोट्स' : 'Machine Description & Field Notes'}
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Soil suitability, blade width, delivery terms..."
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                />
              </div>

              {/* Machine Photo Upload & Live Preview */}
              <div className="p-3.5 rounded-2xl neu-dark-inset border border-slate-700/70 flex flex-col sm:flex-row sm:items-center gap-3.5">
                <MachineryVisual
                  serviceId={serviceCategory}
                  title={machineTitle || serviceCategory}
                  imageUrl={machinePhotoDataUrl || undefined}
                  alt={machineTitle || 'Machine Preview'}
                  className="w-full sm:w-32 aspect-[4/3] sm:aspect-auto sm:h-24 rounded-xl shrink-0 border border-slate-700"
                />
                <div className="flex-1 space-y-2 min-w-0">
                  <div>
                    <div className="font-bold text-slate-200 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        {language === 'hi'
                          ? 'मशीन की असली फोटो अपलोड करें'
                          : 'Upload Real Machine Photo'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {language === 'hi'
                        ? 'अपनी मशीन, ट्रैक्टर या अटैचमेंट की साफ़ फोटो अपलोड करें ताकि आसानी से पहचान हो सके।'
                        : 'Upload a clear photo of your tractor, harvester, or implement so it is easy to identify.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCameraCaptureOpen(true)}
                      disabled={uploadingPhoto}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {language === 'hi' ? 'कैमरा से फोटो लें' : 'Capture Photo'}
                      </span>
                    </button>

                    <label className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>
                        {uploadingPhoto
                          ? language === 'hi'
                            ? 'प्रोसेस हो रहा है...'
                            : 'Processing...'
                          : machinePhotoDataUrl
                          ? language === 'hi'
                            ? 'फोटो बदलें'
                            : 'Upload Another'
                          : language === 'hi'
                          ? 'गैलरी से चुनें'
                          : 'Upload from Gallery'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleMachinePhotoSelect}
                        className="hidden"
                      />
                    </label>

                    {machinePhotoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setMachinePhotoDataUrl('')}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{language === 'hi' ? 'फोटो हटाएं' : 'Remove'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Geographical Location Sharing */}
              <div className="p-4 rounded-2xl neu-dark-inset space-y-3 border border-slate-700/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm text-emerald-300 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4" />
                      <span>
                        {language === 'hi'
                          ? 'मशीन की भौगोलिक लोकेशन शेयर करें'
                          : 'Share Geographical Location'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {language === 'hi'
                        ? 'अपना गाँव / क्षेत्र लिखें और किसान के लिए GPS लोकेशन शेयर करें'
                        : 'Add base village/area and capture current GPS coordinates so nearby farmers can find this machine'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCaptureModalGps}
                      disabled={capturingModalGps}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                    >
                      <LocateFixed className="w-3.5 h-3.5" />
                      <span>
                        {capturingModalGps
                          ? language === 'hi'
                            ? 'GPS ले रहा है...'
                            : 'Capturing GPS...'
                          : language === 'hi'
                          ? 'मेरी GPS लोकेशन लें'
                          : 'Share Current GPS'}
                      </span>
                    </button>
                    {(machineLat || machineLng) && (
                      <button
                        type="button"
                        onClick={() => {
                          setMachineLat('');
                          setMachineLng('');
                        }}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                      >
                        {language === 'hi' ? 'साफ करें' : 'Clear'}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">
                    {language === 'hi' ? 'गाँव / तहसील / क्षेत्र का नाम' : 'Village / Base Area Label'}
                  </label>
                  <input
                    type="text"
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder={defaultPartnerArea || 'e.g. Sohna Road, Gurugram'}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-900 border border-slate-700 text-base sm:text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">
                      {language === 'hi' ? 'अक्षांश (Latitude)' : 'Latitude'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={machineLat}
                      onChange={(e) => setMachineLat(e.target.value)}
                      placeholder="e.g. 28.459500"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-bold tabular-nums text-base sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">
                      {language === 'hi' ? 'देशांतर (Longitude)' : 'Longitude'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={machineLng}
                      onChange={(e) => setMachineLng(e.target.value)}
                      placeholder="e.g. 77.026600"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-bold tabular-nums text-base sm:text-xs"
                    />
                  </div>
                </div>

                {machineLat.trim() &&
                  machineLng.trim() &&
                  Number.isFinite(Number(machineLat)) &&
                  Number.isFinite(Number(machineLng)) && (
                    <div className="flex items-center justify-between text-[11px] text-emerald-300 pt-1">
                      <span>
                        {language === 'hi'
                          ? 'GPS निर्देशांक तैयार हैं'
                          : 'GPS pin ready to share'}
                      </span>
                      <a
                        href={`https://www.google.com/maps?q=${Number(machineLat)},${Number(machineLng)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-bold text-amber-300 hover:text-amber-200"
                      >
                        {language === 'hi' ? 'Google Maps में जांचें' : 'Preview on Google Maps'}
                      </a>
                    </div>
                  )}
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi'
                    ? `अंतिम बुकिंग दर प्रति ${getBillingUnitShortLabel(unit, 'hi')} (₹) *`
                    : `Booking Rate per ${getBillingUnitShortLabel(unit, 'en')} (₹) *`}
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={baseRatePerUnit || ''}
                  onChange={(e) => setBaseRatePerUnit(Number(e.target.value) || 0)}
                  className="w-full px-4 py-3 rounded-2xl neu-dark-inset text-amber-400 font-black text-lg tabular-nums"
                />
              </div>

              <label className="p-3.5 rounded-2xl neu-dark-inset border border-emerald-500/30 flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishOnlineNow}
                  onChange={(e) => setPublishOnlineNow(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
                <span className="text-xs font-bold text-emerald-300">
                  {language === 'hi'
                    ? 'प्रकाशित करते ही मशीन को किसानों की बुकिंग के लिए ऑनलाइन दिखाएं'
                    : 'Publish ONLINE immediately so farmers can see & book this machine'}
                </span>
              </label>

              {machineFormError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-red-500/20 border border-red-500/50 text-xs font-bold text-red-200"
                >
                  {machineFormError}
                </div>
              )}

              <button
                type="submit"
                disabled={savingMachine || uploadingPhoto}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-sm cursor-pointer"
              >
                {savingMachine
                  ? language === 'hi'
                    ? 'प्रकाशित हो रहा है...'
                    : 'Publishing...'
                  : editingMachineId
                  ? language === 'hi'
                    ? 'मशीन अपडेट सहेजें'
                    : 'Save Machine Changes'
                  : language === 'hi'
                  ? 'मशीन प्रकाशित करें'
                  : 'Publish Machine Listing'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE OPERATOR (GMAIL + PASSWORD) */}
      {isAddOperatorOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4 text-white animate-slide-up-sheet pb-safe">
            <button
              type="button"
              onClick={() => setIsAddOperatorOpen(false)}
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-full bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pr-10">
              <h3 className="text-lg font-extrabold">
                {language === 'hi' ? 'नया ऑपरेटर लॉगिन बनाएं' : 'Create Operator Login'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {language === 'hi'
                  ? 'ऑपरेटर को देने के लिए Gmail आईडी और पासवर्ड सेट करें।'
                  : 'Set a Gmail ID and password for your operator to log into the Operator App.'}
              </p>
            </div>

            <form onSubmit={handleCreateOperator} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'ऑपरेटर का नाम *' : 'Operator Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={opName}
                  onChange={(e) => setOpName(e.target.value)}
                  placeholder={language === 'hi' ? 'पूरा नाम' : 'Full Name'}
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'ऑपरेटर Gmail आईडी *' : 'Operator Gmail ID *'}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={opEmail}
                    onChange={(e) => setOpEmail(e.target.value)}
                    placeholder="driver@gmail.com"
                    className="w-full pl-10 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'मोबाइल नंबर *' : 'Mobile Number *'}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    inputMode="numeric"
                    value={opPhone}
                    onChange={(e) => setOpPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="98XXXXXXXX"
                    className="w-full pl-10 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'लॉगिन पासवर्ड *' : 'Operator Login Password *'}
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={opPassword}
                    onChange={(e) => setOpPassword(e.target.value)}
                    placeholder={language === 'hi' ? 'कम से कम 4 अक्षर' : 'Min 4 characters'}
                    className="w-full pl-10 pr-3 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  {language === 'hi' ? 'सौंपी गई मशीन (वैकल्पिक)' : 'Assign Machine (Optional)'}
                </label>
                <select
                  value={opMachineId}
                  onChange={(e) => setOpMachineId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl neu-dark-inset text-base sm:text-sm text-white"
                >
                  <option value="">
                    {language === 'hi' ? '-- कोई भी उपलब्ध मशीन --' : '-- Any Fleet Machine --'}
                  </option>
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.machineTitle}
                      {m.regNumber ? ` (${m.regNumber})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={creatingOp}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm cursor-pointer"
              >
                {creatingOp
                  ? '...'
                  : language === 'hi'
                  ? 'ऑपरेटर अकाउंट बनाएं'
                  : 'Create Operator Account'}
              </button>
            </form>
          </div>
        </div>
      )}

      <CameraCaptureModal
        isOpen={isCameraCaptureOpen}
        onClose={() => setIsCameraCaptureOpen(false)}
        onCapture={(dataUrl) => {
          setMachineFormError(null);
          setMachinePhotoDataUrl(dataUrl);
        }}
        onNativeFileSelected={(file) => {
          void processMachinePhotoFile(file);
        }}
      />
    </div>
  );
};
