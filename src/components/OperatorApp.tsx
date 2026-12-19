import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  PartnerOperator,
  PartnerOwner,
  PartnerMachineListing,
  Booking,
  BookingTrackingPhase,
} from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { LanguageToggle } from './LanguageToggle.tsx';
import { MachineryVisual } from './MachineryVisual.tsx';
import { useLiveLocationBroadcaster } from '../utils/liveLocationSender.ts';
import {
  Power,
  CheckCircle2,
  XCircle,
  Tractor,
  Clock,
  History,
  RefreshCw,
  LogOut,
  Home,
  MapPin,
  Phone,
  Play,
  Flag,
  Radio,
  Navigation,
  LocateFixed,
} from 'lucide-react';

interface OperatorAppProps {
  operator: PartnerOperator;
  onOperatorUpdate: (operator: PartnerOperator) => void;
  onSwitchHome?: () => void;
  onLogout: () => void;
}

export const OperatorApp: React.FC<OperatorAppProps> = ({
  operator: initialOperator,
  onOperatorUpdate,
  onSwitchHome,
  onLogout,
}) => {
  const { language } = useLanguage();
  const [activeTab, setActiveTab] = useState<'incoming' | 'active' | 'history'>('incoming');

  const [operator, setOperator] = useState<PartnerOperator>(initialOperator);
  const [partner, setPartner] = useState<PartnerOwner | null>(null);
  const [assignedMachine, setAssignedMachine] = useState<PartnerMachineListing | null>(null);
  const [incomingOrders, setIncomingOrders] = useState<Booking[]>([]);
  const [activeJobs, setActiveJobs] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Inline reject state (no window.prompt)
  const [rejectingBookingId, setRejectingBookingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'accepted' | 'rejected'>('all');

  const onOperatorUpdateRef = useRef(onOperatorUpdate);
  onOperatorUpdateRef.current = onOperatorUpdate;

  const getToken = () => localStorage.getItem('krishnova_operator_token') || '';
  const broadcaster = useLiveLocationBroadcaster(getToken);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchDashboard = useCallback(async () => {
    try {
      const token = getToken();
      if (!token) return;
      const res = await fetch('/api/operator/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOperator(data.operator);
        onOperatorUpdateRef.current(data.operator);
        setPartner(data.partner || null);
        setAssignedMachine(data.assignedMachine || null);
        setIncomingOrders(data.incomingOrders || []);
        setActiveJobs(data.activeJobs || []);
      }
    } catch (err) {
      console.error('Operator dashboard error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleToggleDuty = async () => {
    try {
      const nextOnline = !operator.isOnline;
      const res = await fetch('/api/operator/duty', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ isOnline: nextOnline }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      await fetchDashboard();
      showToast(
        'success',
        nextOnline
          ? language === 'hi'
            ? 'आप अब ऑनलाइन हैं (मशीन खेत के लिए निकली)।'
            : 'You are now ONLINE — taking machine out for orders!'
          : language === 'hi'
          ? 'आप अब ऑफलाइन हैं (मशीन वापस आ गई)।'
          : 'You are now OFFLINE — machine returned.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to toggle duty');
    }
  };

  const handleRespondOrder = async (
    bookingId: string,
    decision: 'accepted' | 'rejected',
    reason?: string
  ) => {
    try {
      const res = await fetch(`/api/operator/orders/${bookingId}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ decision, reason: reason?.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Action failed');

      setRejectingBookingId(null);
      setRejectReason('');
      await fetchDashboard();

      showToast(
        'success',
        decision === 'accepted'
          ? language === 'hi'
            ? 'ऑर्डर स्वीकार किया गया और सक्रिय काम में जोड़ा गया।'
            : 'Order ACCEPTED and moved to Active Jobs.'
          : language === 'hi'
          ? 'ऑर्डर अस्वीकार किया गया और इतिहास में सहेजा गया।'
          : 'Order REJECTED and saved to your history.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Order response failed');
    }
  };

  const handleUpdateJobProgress = async (
    bookingId: string,
    status: 'In-Progress' | 'Completed'
  ) => {
    try {
      const res = await fetch(`/api/operator/orders/${bookingId}/progress`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      if (status === 'In-Progress') {
        await broadcaster.sendPhaseUpdate(bookingId, 'working');
      } else if (status === 'Completed') {
        await broadcaster.sendPhaseUpdate(bookingId, 'completed');
        if (broadcaster.activeBookingId === bookingId) {
          broadcaster.stopGpsWatch();
        }
      }
      await fetchDashboard();
      showToast(
        'success',
        status === 'In-Progress'
          ? language === 'hi'
            ? 'खेत का कार्य शुरू हो गया।'
            : 'Field work marked In-Progress.'
          : language === 'hi'
          ? 'कार्य पूर्ण चिह्नित हो गया।'
          : 'Job marked Completed.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update job');
    }
  };

  const totalDecided = operator.acceptedCount + operator.rejectedCount;
  const acceptanceRate =
    totalDecided > 0 ? Math.round((operator.acceptedCount / totalDecided) * 100) : 0;

  const filteredHistory = (operator.orderHistory || []).filter((item) => {
    if (historyFilter === 'all') return true;
    return item.decision === historyFilter;
  });

  return (
    <div className="min-h-screen bg-[#081018] text-slate-100 pb-20">
      {/* HEADER */}
      <header className="sticky top-0 z-30 glass-dark pt-safe shadow-xl">
        <div className="max-w-5xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-0.5 border border-sky-400/50 flex items-center justify-center shrink-0">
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
                  {operator.name}
                </h1>
                <span className="text-[11px] font-bold text-sky-400 shrink-0">
                  · {language === 'hi' ? 'ऑपरेटर ऐप' : 'Operator'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate font-mono">
                {operator.email} · {partner?.businessName || operator.partnerBusinessName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageToggle theme="dark" className="border-slate-700 bg-slate-900/80" />

            <button
              type="button"
              onClick={fetchDashboard}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {onSwitchHome && (
              <button
                type="button"
                onClick={onSwitchHome}
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span className="hidden md:inline">{language === 'hi' ? 'होम' : 'Home'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="min-h-[38px] px-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{language === 'hi' ? 'लॉगआउट' : 'Logout'}</span>
            </button>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="max-w-5xl mx-auto px-3 sm:px-5 flex gap-1 border-t border-slate-800/80 text-xs overflow-x-auto no-scrollbar">
          {[
            {
              id: 'incoming' as const,
              icon: Clock,
              labelHi: `नए ऑर्डर (${incomingOrders.length})`,
              labelEn: `Incoming Orders (${incomingOrders.length})`,
            },
            {
              id: 'active' as const,
              icon: Tractor,
              labelHi: `सक्रिय कार्य (${activeJobs.length})`,
              labelEn: `Active Jobs (${activeJobs.length})`,
            },
            {
              id: 'history' as const,
              icon: History,
              labelHi: `स्वीकार / अस्वीकार इतिहास (${operator.orderHistory.length})`,
              labelEn: `Accept / Reject History (${operator.orderHistory.length})`,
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
                    ? 'border-sky-400 text-sky-400 bg-slate-800/40'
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

      <main className="max-w-5xl mx-auto px-3 sm:px-5 pt-5 space-y-5">
        {toast && (
          <div
            className={`p-3.5 rounded-2xl text-xs font-bold shadow-lg animate-fade-in ${
              toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* GO ONLINE / GO OFFLINE MASTER DUTY CONTROL */}
        <section
          className={`rounded-3xl p-5 sm:p-6 border transition ${
            operator.isOnline
              ? 'bg-gradient-to-br from-emerald-950/90 to-slate-900 border-emerald-500/40'
              : 'neu-dark border-slate-700/70'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              {assignedMachine && (
                <MachineryVisual
                  serviceId={assignedMachine.serviceCategory}
                  title={assignedMachine.machineTitle}
                  imageUrl={assignedMachine.photoDataUrl}
                  alt={assignedMachine.machineTitle}
                  className="w-20 h-16 sm:w-24 sm:h-18 rounded-2xl shrink-0 border border-slate-700/60"
                />
              )}
              <div className="space-y-1 min-w-0">
                <div
                  className={`text-xs font-extrabold uppercase tracking-wider ${
                    operator.isOnline ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {operator.isOnline
                    ? language === 'hi'
                      ? '● ड्यूटी चालू है — ऑनलाइन'
                      : '● ON DUTY — ONLINE'
                    : language === 'hi'
                    ? '○ ड्यूटी बंद है — ऑफलाइन'
                    : '○ OFF DUTY — OFFLINE'}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-white">
                  {operator.isOnline
                    ? language === 'hi'
                      ? 'मशीन बाहर काम पर है'
                      : 'Machine is Out on Duty'
                    : language === 'hi'
                    ? 'मशीन बाहर ले जाते समय Go Online दबाएं'
                    : 'Tap Go Online when taking the machine out'}
                </h2>
                <p className="text-xs text-slate-300">
                  {assignedMachine
                    ? `${assignedMachine.machineTitle}${
                        assignedMachine.regNumber ? ` · ${assignedMachine.regNumber}` : ''
                      } · ₹${assignedMachine.baseRatePerUnit}/${assignedMachine.unit}`
                    : operator.assignedMachineTitle
                    ? `${operator.assignedMachineTitle}${
                        operator.assignedRegNumber ? ` (${operator.assignedRegNumber})` : ''
                      }`
                    : partner?.businessName}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleDuty}
              className={`min-h-[54px] px-6 py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2.5 transition cursor-pointer shrink-0 shadow-xl ${
                operator.isOnline
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              }`}
            >
              <Power className="w-5 h-5" />
              <span>
                {operator.isOnline
                  ? language === 'hi'
                    ? 'वापस आने पर Go Offline दबाएं'
                    : 'Tap Go Offline (Coming Back)'
                  : language === 'hi'
                  ? 'मशीन बाहर निकालें · Go Online'
                  : 'Go Online (Taking Machine Out)'}
              </span>
            </button>
          </div>
        </section>

        {/* STATS STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="neu-dark p-4 rounded-2xl">
            <span className="text-[11px] uppercase font-bold text-slate-400 block">
              {language === 'hi' ? 'स्वीकृत ऑर्डर' : 'Accepted Orders'}
            </span>
            <div className="text-2xl font-black text-emerald-400 mt-1">
              {operator.acceptedCount}
            </div>
          </div>
          <div className="neu-dark p-4 rounded-2xl">
            <span className="text-[11px] uppercase font-bold text-slate-400 block">
              {language === 'hi' ? 'अस्वीकृत ऑर्डर' : 'Rejected Orders'}
            </span>
            <div className="text-2xl font-black text-rose-400 mt-1">{operator.rejectedCount}</div>
          </div>
          <div className="neu-dark p-4 rounded-2xl">
            <span className="text-[11px] uppercase font-bold text-slate-400 block">
              {language === 'hi' ? 'स्वीकार दर' : 'Acceptance Rate'}
            </span>
            <div className="text-2xl font-black text-amber-300 mt-1">{acceptanceRate}%</div>
          </div>
          <div className="neu-dark p-4 rounded-2xl">
            <span className="text-[11px] uppercase font-bold text-slate-400 block">
              {language === 'hi' ? 'सक्रिय कार्य' : 'Active Jobs'}
            </span>
            <div className="text-2xl font-black text-sky-400 mt-1">{activeJobs.length}</div>
          </div>
        </div>

        {loading && (
          <div className="neu-dark rounded-3xl p-10 text-center text-sm text-slate-400">
            {language === 'hi' ? 'ऑपरेटर डेटा लोड हो रहा है...' : 'Loading Operator workspace...'}
          </div>
        )}

        {/* TAB 1: INCOMING ORDERS (ACCEPT OR REJECT) */}
        {!loading && activeTab === 'incoming' && (
          <div className="space-y-3">
            {!operator.isOnline && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                {language === 'hi'
                  ? 'नोट: खुले किसान ऑर्डर देखने के लिए ऊपर "Go Online" बटन दबाएं। मालिक द्वारा सीधे भेजे गए ऑर्डर नीचे दिखेंगे।'
                  : 'Note: Tap "Go Online" above when taking your machine out to receive open incoming orders. Orders assigned directly by your owner also appear below.'}
              </div>
            )}

            {incomingOrders.length === 0 ? (
              <div className="neu-dark rounded-3xl p-10 text-center space-y-2">
                <Clock className="w-10 h-10 mx-auto text-slate-500" />
                <p className="text-sm font-bold text-slate-300">
                  {language === 'hi'
                    ? 'अभी कोई नया ऑर्डर प्रतीक्षा में नहीं है।'
                    : 'No incoming orders waiting right now.'}
                </p>
              </div>
            ) : (
              incomingOrders.map((b) => (
                <div key={b.id} className="neu-dark rounded-3xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-mono font-bold text-sky-400">
                        {b.id} · {b.scheduledDate} · {b.scheduledSlot}
                      </div>
                      <h3 className="text-lg font-extrabold text-white">
                        {b.serviceType} ({b.acresOrHours} {b.unit})
                      </h3>
                      <div className="text-xs text-slate-300 flex flex-wrap items-center gap-3">
                        <span className="font-bold text-white">{b.customerName}</span>
                        <span className="flex items-center gap-1 font-mono text-slate-300">
                          <Phone className="w-3.5 h-3.5 text-slate-400" /> +91 {b.customerMobile}
                        </span>
                        <span className="flex items-center gap-1 text-slate-300">
                          <MapPin className="w-3.5 h-3.5 text-emerald-400" /> {b.customerVillage},{' '}
                          {b.customerDistrict}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        {language === 'hi' ? 'खेत पता:' : 'Field Address:'} {b.fieldAddress}
                      </p>
                      {b.specialInstructions && (
                        <p className="text-xs text-amber-300/90 pt-1">
                          {language === 'hi' ? 'नोट:' : 'Instructions:'} {b.specialInstructions}
                        </p>
                      )}
                    </div>

                    <div className="sm:text-right tabular-nums shrink-0">
                      <span className="text-[11px] text-slate-400 block">
                        {language === 'hi' ? 'अनुमानित राशि' : 'Order Payout'}
                      </span>
                      <span className="text-2xl font-black text-emerald-400">
                        ₹{b.finalEstimatedAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {rejectingBookingId === b.id ? (
                    <div className="p-4 rounded-2xl neu-dark-inset space-y-3 border border-rose-500/30">
                      <div className="text-xs font-bold text-rose-300">
                        {language === 'hi'
                          ? 'अस्वीकार करने का कारण चुनें या लिखें:'
                          : 'Select or enter reason for rejecting:'}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {[
                          language === 'hi' ? 'मशीन दूसरे खेत पर व्यस्त है' : 'Busy on another farm',
                          language === 'hi' ? 'दूरी बहुत अधिक है' : 'Distance too far',
                          language === 'hi' ? 'मशीन में तकनीकी समस्या' : 'Machine maintenance issue',
                        ].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRejectReason(preset)}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder={
                          language === 'hi' ? 'कारण लिखें (वैकल्पिक)...' : 'Enter reason (optional)...'
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-base sm:text-xs text-white"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRespondOrder(b.id, 'rejected', rejectReason)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer"
                        >
                          {language === 'hi' ? 'अस्वीकार पक्का करें' : 'Confirm Reject'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingBookingId(null);
                            setRejectReason('');
                          }}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer"
                        >
                          {language === 'hi' ? 'वापस' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingBookingId(b.id);
                          setRejectReason('');
                        }}
                        className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{language === 'hi' ? 'अस्वीकार करें' : 'Reject Order'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRespondOrder(b.id, 'accepted')}
                        className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-500/20"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{language === 'hi' ? 'ऑर्डर स्वीकार करें' : 'Accept Order'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: ACTIVE JOBS */}
        {!loading && activeTab === 'active' && (
          <div className="space-y-3">
            {activeJobs.length === 0 ? (
              <div className="neu-dark rounded-3xl p-10 text-center text-slate-400 text-sm">
                {language === 'hi'
                  ? 'अभी कोई सक्रिय कार्य नहीं है। ऑर्डर स्वीकार करने पर यहाँ दिखेगा।'
                  : 'No active jobs yet. Accepted orders appear here.'}
              </div>
            ) : (
              activeJobs.map((b) => {
                const isBroadcastingThis =
                  broadcaster.sharingGps && broadcaster.activeBookingId === b.id;
                const currentPhase: BookingTrackingPhase =
                  b.liveTracking?.phase ||
                  (b.status === 'In-Progress' ? 'working' : 'dispatched');

                return (
                  <div key={b.id} className="neu-dark rounded-3xl p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold text-emerald-400">
                          <span>
                            {b.id} · {b.status}
                          </span>
                          {isBroadcastingThis && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-sans font-extrabold text-rose-300 bg-rose-500/15 border border-rose-500/35 px-2 py-0.5 rounded-md">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping" />
                              {language === 'hi' ? 'लाइव GPS चालू' : 'LIVE GPS ON'}
                            </span>
                          )}
                        </div>
                        <h4 className="text-base font-extrabold text-white mt-0.5">
                          {b.serviceType} ({b.acresOrHours} {b.unit})
                        </h4>
                        <p className="text-xs text-slate-300 mt-0.5">
                          {b.customerName} · +91 {b.customerMobile} · {b.customerVillage},{' '}
                          {b.customerDistrict}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">{b.fieldAddress}</p>
                      </div>
                      <div className="text-lg font-black text-amber-300 tabular-nums">
                        ₹{b.finalEstimatedAmount.toLocaleString('en-IN')}
                      </div>
                    </div>

                    {/* Live GPS & Transit Tracking Controls */}
                    {b.status !== 'Completed' && b.status !== 'Verified' && (
                      <div className="p-3.5 rounded-2xl neu-dark-inset space-y-2.5 border border-sky-500/20">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-slate-300 flex items-center gap-1.5">
                            <Navigation className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            <span>
                              {language === 'hi' ? 'किसान लाइव ट्रैकिंग:' : 'Live Farmer Tracking:'}{' '}
                              <strong className="text-sky-300 uppercase">
                                {currentPhase.replace('_', ' ')}
                              </strong>
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (isBroadcastingThis) {
                                broadcaster.stopGpsWatch();
                                showToast(
                                  'success',
                                  language === 'hi' ? 'लाइव GPS बंद किया गया।' : 'Live GPS stopped.'
                                );
                              } else {
                                broadcaster.startLiveGps(
                                  b.id,
                                  b.status === 'In-Progress' ? 'working' : 'en_route'
                                );
                                showToast(
                                  'success',
                                  language === 'hi'
                                    ? 'किसान को आपका लाइव GPS लोकेशन भेजा जा रहा है।'
                                    : 'Sharing live GPS location with farmer!'
                                );
                              }
                            }}
                            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                              isBroadcastingThis
                                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                                : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                            }`}
                          >
                            {isBroadcastingThis ? (
                              <>
                                <Radio className="w-3.5 h-3.5 animate-pulse" />
                                <span>
                                  {language === 'hi' ? 'GPS शेयर रोकें' : 'Stop Live GPS'}
                                </span>
                              </>
                            ) : (
                              <>
                                <LocateFixed className="w-3.5 h-3.5" />
                                <span>
                                  {language === 'hi' ? 'लाइव GPS शेयर करें' : 'Share Live GPS'}
                                </span>
                              </>
                            )}
                          </button>
                        </div>

                        {broadcaster.activeBookingId === b.id && broadcaster.lastCoords && (
                          <div className="text-[11px] font-mono text-emerald-300">
                            GPS: {broadcaster.lastCoords.lat.toFixed(5)},{' '}
                            {broadcaster.lastCoords.lng.toFixed(5)} ·{' '}
                            {broadcaster.lastSentAt
                              ? new Date(broadcaster.lastSentAt).toLocaleTimeString()
                              : ''}
                          </div>
                        )}

                        {broadcaster.activeBookingId === b.id && broadcaster.error && (
                          <div className="text-[11px] text-rose-300">{broadcaster.error}</div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {(
                            [
                              { id: 'dispatched', en: 'Dispatched', hi: 'रवाना' },
                              { id: 'en_route', en: 'En Route', hi: 'रास्ते में' },
                              { id: 'arrived', en: 'At Field', hi: 'खेत पर पहुँचे' },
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
                                      : `Tracking stage updated: ${st.en}`
                                  );
                                }
                              }}
                              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition border ${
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

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                      {b.status === 'Confirmed' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateJobProgress(b.id, 'In-Progress')}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-4 h-4" />
                          <span>{language === 'hi' ? 'काम शुरू करें' : 'Start Field Work'}</span>
                        </button>
                      )}

                      {b.status === 'In-Progress' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateJobProgress(b.id, 'Completed')}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Flag className="w-4 h-4" />
                          <span>
                            {language === 'hi' ? 'काम पूरा चिह्नित करें' : 'Mark Work Completed'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: ACCEPT / REJECT ORDER HISTORY */}
        {!loading && activeTab === 'history' && (
          <div className="space-y-4">
            <div className="neu-dark p-4 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-300 tabular-nums">
                <span className="font-bold text-white text-sm block">
                  {language === 'hi' ? 'स्वीकार / अस्वीकार रिकॉर्ड' : 'Your Accept / Reject Record'}
                </span>
                <span>
                  {language === 'hi' ? 'कुल स्वीकार:' : 'Accepted:'}{' '}
                  <strong className="text-emerald-400">{operator.acceptedCount}</strong> ·{' '}
                  {language === 'hi' ? 'कुल अस्वीकार:' : 'Rejected:'}{' '}
                  <strong className="text-rose-400">{operator.rejectedCount}</strong> ·{' '}
                  {language === 'hi' ? 'कुल निर्णय:' : 'Total:'} <strong>{totalDecided}</strong>
                </span>
              </div>

              <div className="flex gap-1.5 text-xs">
                {(['all', 'accepted', 'rejected'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setHistoryFilter(f)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-bold capitalize cursor-pointer ${
                      historyFilter === f
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="neu-dark rounded-3xl p-10 text-center text-slate-400 text-sm">
                {language === 'hi'
                  ? 'अभी तक कोई स्वीकार या अस्वीकार इतिहास नहीं है।'
                  : 'No accepted or rejected orders recorded yet.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredHistory.map((item) => (
                  <div
                    key={item.id}
                    className="neu-dark rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 font-bold">
                        {item.decision === 'accepted' ? (
                          <span className="text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" />
                            {language === 'hi' ? 'स्वीकृत (Accepted)' : 'Accepted'}
                          </span>
                        ) : (
                          <span className="text-rose-400 flex items-center gap-1">
                            <XCircle className="w-4 h-4" />
                            {language === 'hi' ? 'अस्वीकृत (Rejected)' : 'Rejected'}
                          </span>
                        )}
                        <span className="font-mono text-slate-400">{item.bookingId}</span>
                      </div>
                      <div className="text-sm font-extrabold text-white">
                        {item.serviceType} ({item.acresOrHours} {item.unit})
                      </div>
                      <p className="text-slate-300">
                        {item.customerName} · {item.customerVillage} · {item.scheduledDate} (
                        {item.scheduledSlot})
                      </p>
                      {item.reason && (
                        <p className="text-rose-300">
                          {language === 'hi' ? 'अस्वीकार कारण:' : 'Reason:'} {item.reason}
                        </p>
                      )}
                    </div>

                    <div className="sm:text-right tabular-nums shrink-0">
                      <div className="text-base font-black text-amber-300">
                        ₹{item.amount.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(item.decidedAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
