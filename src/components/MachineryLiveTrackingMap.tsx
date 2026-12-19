import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Booking, BookingLiveTracking, BookingTrackingPhase, AssignedOperator } from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  Tractor,
  MapPin,
  Navigation,
  Phone,
  Clock,
  Gauge,
  Radio,
  Layers,
  CheckCircle2,
  Truck,
  LocateFixed,
  RefreshCw,
  Wifi,
  WifiOff,
  Compass,
} from 'lucide-react';

interface MachineryLiveTrackingMapProps {
  booking: Booking;
  apiKey?: string;
  farmerVillage: string;
  farmerDistrict: string;
  onBookingTrackingUpdated?: (updated: Partial<Booking>) => void;
}

const DISTRICT_COORDINATES: Record<string, { lat: number; lng: number }> = {
  meerut: { lat: 28.9845, lng: 77.7064 },
  chhatarpur: { lat: 24.851, lng: 79.9288 },
  ludhiana: { lat: 30.901, lng: 75.8573 },
  hoshangabad: { lat: 22.7562, lng: 78.3562 },
  vidisha: { lat: 23.5251, lng: 77.8081 },
  bhopal: { lat: 23.2599, lng: 77.4126 },
  patna: { lat: 25.5941, lng: 85.1376 },
  gaya: { lat: 24.7914, lng: 85.0002 },
  muzaffarpur: { lat: 26.1197, lng: 85.391 },
  darbhanga: { lat: 26.1542, lng: 85.8918 },
  nalanda: { lat: 25.1367, lng: 85.4437 },
  vaishali: { lat: 25.6858, lng: 85.2146 },
  begusarai: { lat: 25.4182, lng: 86.1272 },
  purnia: { lat: 25.7771, lng: 87.4753 },
  bhagalpur: { lat: 25.2425, lng: 86.9842 },
};

function getFallbackFieldCoordinates(village: string, district: string) {
  const dKey = (district || '').toLowerCase().split(/[\s,]+/)[0];
  const base = DISTRICT_COORDINATES[dKey] || { lat: 25.5941, lng: 85.1376 };
  const hash = Array.from(village || 'farm').reduce((acc, c, i) => acc + c.charCodeAt(0) * (i + 1), 0);
  const latOffset = ((hash % 100) - 50) * 0.00025;
  const lngOffset = (((hash * 7) % 100) - 50) * 0.00025;
  return {
    lat: Number((base.lat + latOffset).toFixed(6)),
    lng: Number((base.lng + lngOffset).toFixed(6)),
  };
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function useAdvancedMarkerRef() {
  const [marker, setMarker] = useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const refCallback = useCallback((m: google.maps.marker.AdvancedMarkerElement | null) => {
    setMarker(m);
  }, []);
  return [refCallback, marker] as const;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
}

const LiveRouteLayer: React.FC<{
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number };
  trailPoints: { lat: number; lng: number }[];
  onRouteComputed: (summary: RouteSummary | null) => void;
}> = ({ origin, destination, trailPoints, onRouteComputed }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const mapsLib = useMapsLibrary('maps');

  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const trailPolylineRef = useRef<google.maps.Polyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onRouteComputedRef = useRef(onRouteComputed);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
  });

  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const destLat = destination.lat;
  const destLng = destination.lng;

  // Render operator breadcrumb trail if >= 2 points
  const trailKey = trailPoints.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');
  useEffect(() => {
    if (trailPolylineRef.current) {
      trailPolylineRef.current.setMap(null);
      trailPolylineRef.current = null;
    }
    if (!map || !mapsLib || trailPoints.length < 2) return;

    const trail = new mapsLib.Polyline({
      path: trailPoints,
      geodesic: true,
      strokeColor: '#f59e0b',
      strokeOpacity: 0.75,
      strokeWeight: 3,
      map,
    });
    trailPolylineRef.current = trail;

    return () => {
      if (trailPolylineRef.current) {
        trailPolylineRef.current.setMap(null);
        trailPolylineRef.current = null;
      }
    };
  }, [map, mapsLib, trailKey]);

  // Compute driving route between live operator position and farm field using Route.computeRoutes
  useEffect(() => {
    if (originLat == null || originLng == null) {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteComputedRef.current(null);
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    // Round to ~4 decimals (~11m) to avoid excessive route recalculations on tiny GPS jitter
    const oKey = `${originLat.toFixed(4)},${originLng.toFixed(4)}`;
    const dKey = `${destLat.toFixed(4)},${destLng.toFixed(4)}`;
    const requestKey = `${oKey}->${dKey}:DRIVING`;

    if (lastFetchedKeyRef.current === requestKey) {
      routePolylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onRouteComputedRef.current(null);
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#10b981',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        routePolylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        onRouteComputedRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onRouteComputedRef.current(null);
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429') ||
          msg.includes('Quota')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    return () => {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      if (trailPolylineRef.current) {
        trailPolylineRef.current.setMap(null);
        trailPolylineRef.current = null;
      }
    };
  }, []);

  return null;
};

const CameraAutoFitter: React.FC<{
  fieldCoords: { lat: number; lng: number };
  operatorCoords: { lat: number; lng: number } | null;
}> = ({ fieldCoords, operatorCoords }) => {
  const map = useMap();
  const coreLib = useMapsLibrary('core');

  const fLat = fieldCoords.lat;
  const fLng = fieldCoords.lng;
  const oLat = operatorCoords?.lat ?? null;
  const oLng = operatorCoords?.lng ?? null;

  useEffect(() => {
    if (!map) return;
    if (oLat == null || oLng == null) {
      map.panTo({ lat: fLat, lng: fLng });
      return;
    }
    if (coreLib) {
      const bounds = new coreLib.LatLngBounds();
      bounds.extend({ lat: fLat, lng: fLng });
      bounds.extend({ lat: oLat, lng: oLng });
      map.fitBounds(bounds, 64);
    }
  }, [map, coreLib, fLat, fLng, oLat, oLng]);

  return null;
};

export const MachineryLiveTrackingMap: React.FC<MachineryLiveTrackingMapProps> = ({
  booking,
  apiKey,
  farmerVillage,
  farmerDistrict,
  onBookingTrackingUpdated,
}) => {
  const { language } = useLanguage();
  const activeKey = apiKey || import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';

  const [liveStatus, setLiveStatus] = useState<Booking['status']>(booking.status);
  const [liveOperator, setLiveOperator] = useState<AssignedOperator | undefined>(
    booking.assignedOperator
  );
  const [fieldCoordsOverride, setFieldCoordsOverride] = useState<{ lat: number; lng: number } | null>(
    typeof booking.fieldLat === 'number' && typeof booking.fieldLng === 'number'
      ? { lat: booking.fieldLat, lng: booking.fieldLng }
      : null
  );
  const [liveTracking, setLiveTracking] = useState<BookingLiveTracking | null>(
    booking.liveTracking || null
  );
  const [wsConnected, setWsConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pinningField, setPinningField] = useState(false);
  const [fieldPinFeedback, setFieldPinFeedback] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('hybrid');
  const [activeMarker, setActiveMarker] = useState<'field' | 'machinery' | null>(null);

  const [machineMarkerRef, machineMarker] = useAdvancedMarkerRef();
  const [fieldMarkerRef, fieldMarker] = useAdvancedMarkerRef();

  const onUpdatedRef = useRef(onBookingTrackingUpdated);
  onUpdatedRef.current = onBookingTrackingUpdated;

  // Reset local state when switching booking
  useEffect(() => {
    setLiveStatus(booking.status);
    setLiveOperator(booking.assignedOperator);
    setFieldCoordsOverride(
      typeof booking.fieldLat === 'number' && typeof booking.fieldLng === 'number'
        ? { lat: booking.fieldLat, lng: booking.fieldLng }
        : null
    );
    setLiveTracking(booking.liveTracking || null);
    setRouteSummary(null);
    setActiveMarker(null);
    setFieldPinFeedback(null);
  }, [booking.id]);

  const getTrackingToken = useCallback(() => {
    try {
      return (
        localStorage.getItem('krishnova_admin_token') ||
        localStorage.getItem('krishnova_partner_token') ||
        localStorage.getItem('krishnova_operator_token') ||
        localStorage.getItem('krishnova_customer_token') ||
        ''
      );
    } catch {
      return '';
    }
  }, []);

  // Sync latest tracking state over REST on mount / booking switch
  const fetchTrackingState = useCallback(async () => {
    setSyncing(true);
    try {
      const token = getTrackingToken();
      const res = await fetch(`/api/bookings/${booking.id}/tracking`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        if (data.status) setLiveStatus(data.status);
        if (data.assignedOperator) setLiveOperator(data.assignedOperator);
        if (typeof data.fieldLat === 'number' && typeof data.fieldLng === 'number') {
          setFieldCoordsOverride({ lat: data.fieldLat, lng: data.fieldLng });
        }
        if (data.liveTracking !== undefined) {
          setLiveTracking(data.liveTracking);
        }
      }
    } catch {
      // Offline / network fallback silently preserved
    } finally {
      setSyncing(false);
    }
  }, [booking.id]);

  useEffect(() => {
    fetchTrackingState();
  }, [fetchTrackingState]);

  // Live WebSocket room subscription for real-time GPS updates
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/tracking`;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setWsConnected(false);
        return;
      }

      ws.onopen = () => {
        if (unmounted) {
          ws?.close();
          return;
        }
        setWsConnected(true);
        ws?.send(
          JSON.stringify({
            type: 'subscribe',
            bookingId: booking.id,
            token: getTrackingToken(),
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'tracking:state' && msg.bookingId === booking.id) {
            if (msg.status) setLiveStatus(msg.status);
            if (msg.assignedOperator) setLiveOperator(msg.assignedOperator);
            if (typeof msg.fieldLat === 'number' && typeof msg.fieldLng === 'number') {
              setFieldCoordsOverride({ lat: msg.fieldLat, lng: msg.fieldLng });
            }
            if (msg.liveTracking !== undefined) {
              setLiveTracking(msg.liveTracking);
            }
            onUpdatedRef.current?.({
              id: booking.id,
              status: msg.status,
              assignedOperator: msg.assignedOperator,
              fieldLat: msg.fieldLat,
              fieldLng: msg.fieldLng,
              liveTracking: msg.liveTracking,
            });
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!unmounted) {
          reconnectTimer = setTimeout(connect, 3500);
        }
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'unsubscribe', bookingId: booking.id }));
          }
          ws.close();
        } catch {
          // Ignore
        }
      }
    };
  }, [booking.id]);

  const fieldCoords = useMemo(() => {
    if (fieldCoordsOverride) return fieldCoordsOverride;
    return getFallbackFieldCoordinates(
      booking.customerVillage || farmerVillage,
      booking.customerDistrict || farmerDistrict
    );
  }, [
    fieldCoordsOverride,
    booking.customerVillage,
    booking.customerDistrict,
    farmerVillage,
    farmerDistrict,
  ]);

  const operatorCoords = useMemo(() => {
    if (
      liveTracking &&
      typeof liveTracking.operatorLat === 'number' &&
      typeof liveTracking.operatorLng === 'number'
    ) {
      return {
        lat: liveTracking.operatorLat,
        lng: liveTracking.operatorLng,
      };
    }
    return null;
  }, [liveTracking?.operatorLat, liveTracking?.operatorLng]);

  const hasExactFieldPin = Boolean(fieldCoordsOverride);
  const directDistanceKm = operatorCoords ? haversineKm(operatorCoords, fieldCoords) : null;
  const displayDistanceKm =
    routeSummary && routeSummary.distanceMeters > 0
      ? Number((routeSummary.distanceMeters / 1000).toFixed(2))
      : liveTracking?.distanceKm ?? (directDistanceKm !== null ? Number(directDistanceKm.toFixed(2)) : null);

  const displayEtaMins =
    routeSummary && routeSummary.durationMillis > 0
      ? Math.max(1, Math.round(routeSummary.durationMillis / 60000))
      : liveTracking?.etaMinutes ??
        (displayDistanceKm !== null ? Math.max(1, Math.round((displayDistanceKm / 22) * 60)) : null);

  const currentPhase: BookingTrackingPhase = useMemo(() => {
    if (liveStatus === 'Completed' || liveStatus === 'Verified') return 'completed';
    if (liveTracking?.phase && liveTracking.phase !== 'idle') return liveTracking.phase;
    if (liveStatus === 'In-Progress') return 'working';
    if (liveStatus === 'Confirmed') return 'dispatched';
    return 'idle';
  }, [liveStatus, liveTracking?.phase]);

  const handlePinMyCurrentFieldLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFieldPinFeedback(
        language === 'hi'
          ? 'इस डिवाइस पर GPS उपलब्ध नहीं है।'
          : 'GPS geolocation is not supported on this device.'
      );
      return;
    }
    setPinningField(true);
    setFieldPinFeedback(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        try {
          const token = localStorage.getItem('krishnova_customer_token') || '';
          const res = await fetch(`/api/bookings/${booking.id}/tracking`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ fieldLat: lat, fieldLng: lng }),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            setFieldCoordsOverride({ lat, lng });
            setFieldPinFeedback(
              language === 'hi'
                ? 'आपका सटीक खेत GPS पिन सहेजा गया!'
                : 'Your exact Field GPS pin has been updated!'
            );
          } else {
            setFieldPinFeedback(data.message || 'Unable to update field pin');
          }
        } catch {
          setFieldPinFeedback(
            language === 'hi' ? 'नेटवर्क त्रुटि।' : 'Network error saving field pin.'
          );
        } finally {
          setPinningField(false);
        }
      },
      (err) => {
        setPinningField(false);
        setFieldPinFeedback(
          language === 'hi'
            ? `GPS अनुमति अस्वीकृत: ${err.message}`
            : `Location permission error: ${err.message}`
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const regNumberDisplay =
    liveOperator?.regNumber || (language === 'hi' ? 'आवंटन लंबित' : 'Pending Assignment');

  const phaseLabel = (() => {
    switch (currentPhase) {
      case 'dispatched':
        return language === 'hi' ? 'ऑपरेटर आवंटित' : 'Operator Assigned';
      case 'en_route':
        return language === 'hi' ? 'मशीन रास्ते में है' : 'En Route to Your Farm';
      case 'arrived':
        return language === 'hi' ? 'खेत पर पहुंच गई' : 'Arrived at Field';
      case 'working':
        return language === 'hi' ? 'खेत पर कार्य चालू' : 'Field Work In-Progress';
      case 'completed':
        return language === 'hi' ? 'कार्य पूर्ण' : 'Completed';
      default:
        return language === 'hi' ? 'आवंटन प्रतीक्षारत' : 'Awaiting Dispatch';
    }
  })();

  const timelineSteps: Array<{
    key: BookingTrackingPhase;
    labelEn: string;
    labelHi: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'idle', labelEn: 'Order Placed', labelHi: 'बुकिंग दर्ज', icon: CheckCircle2 },
    { key: 'dispatched', labelEn: 'Dispatched', labelHi: 'आवंटित', icon: Truck },
    { key: 'en_route', labelEn: 'En Route', labelHi: 'रास्ते में', icon: Navigation },
    { key: 'working', labelEn: 'At Field', labelHi: 'खेत पर चालू', icon: Tractor },
    { key: 'completed', labelEn: 'Completed', labelHi: 'पूर्ण', icon: CheckCircle2 },
  ];

  const activeStepIdx = (() => {
    if (currentPhase === 'completed') return 4;
    if (currentPhase === 'working' || currentPhase === 'arrived') return 3;
    if (currentPhase === 'en_route') return 2;
    if (currentPhase === 'dispatched') return 1;
    return 0;
  })();

  return (
    <div className="neu-dark rounded-3xl overflow-hidden text-white">
      {/* Header bar with Live Status */}
      <div className="p-4 sm:p-5 glass-dark border-b border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              liveTracking?.trackingActive && operatorCoords
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-amber-500/15 border-amber-400/35 text-amber-300'
            }`}
          >
            <Tractor className="w-5 h-5" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-extrabold text-sm text-white">
                {language === 'hi' ? 'लाइव मशीनरी ट्रैकिंग' : 'Live Machinery Tracking'}
              </h4>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                  liveTracking?.trackingActive && operatorCoords
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                <Radio
                  className={`w-3 h-3 ${
                    liveTracking?.trackingActive && operatorCoords ? 'animate-pulse text-emerald-400' : ''
                  }`}
                />
                <span>{phaseLabel}</span>
              </span>

              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${
                  wsConnected ? 'bg-sky-500/15 text-sky-300' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {wsConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                <span>{wsConnected ? (language === 'hi' ? 'लाइव लिंक' : 'Live Socket') : 'Sync'}</span>
              </span>
            </div>

            <p className="text-xs text-slate-300 mt-0.5">
              <span className="font-mono text-amber-300">{booking.id}</span> • {booking.serviceType}
              {liveOperator?.equipmentModel ? ` • ${liveOperator.equipmentModel} (${regNumberDisplay})` : ''}
            </p>
          </div>
        </div>

        {/* Live Telemetry Chips & Actions */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {displayEtaMins !== null && (
            <div className="bg-slate-800/80 px-2.5 py-1.5 rounded-xl border border-slate-700 flex items-center gap-1.5 text-amber-300 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {language === 'hi' ? `~${displayEtaMins} मिनट` : `ETA ~${displayEtaMins} mins`}
              </span>
            </div>
          )}

          {displayDistanceKm !== null && (
            <div className="bg-slate-800/80 px-2.5 py-1.5 rounded-xl border border-slate-700 flex items-center gap-1.5 text-emerald-400 font-mono tabular-nums">
              <Navigation className="w-3.5 h-3.5" />
              <span>{displayDistanceKm} km</span>
            </div>
          )}

          <button
            type="button"
            onClick={fetchTrackingState}
            disabled={syncing}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
            title={language === 'hi' ? 'स्थिति ताजा करें' : 'Refresh Live Location'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          </button>

          {liveOperator?.phone && (
            <a
              href={`tel:${liveOperator.phone}`}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 transition text-xs"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? 'कॉल करें' : 'Call Operator'}</span>
            </a>
          )}
        </div>
      </div>

      {/* Live Milestone Timeline */}
      <div className="px-4 py-3 bg-slate-900/90 border-b border-slate-800/80 overflow-x-auto no-scrollbar">
        <div className="flex items-center justify-between min-w-[460px] gap-2">
          {timelineSteps.map((st, idx) => {
            const Icon = st.icon;
            const done = idx < activeStepIdx || currentPhase === 'completed';
            const current = idx === activeStepIdx && currentPhase !== 'completed';
            return (
              <div key={st.key} className="flex-1 flex items-center gap-2">
                <div className="flex flex-col items-center text-center min-w-[68px]">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center border transition ${
                      done
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : current
                        ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-lg shadow-amber-500/25'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] font-bold mt-1 whitespace-nowrap ${
                      done ? 'text-emerald-300' : current ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {language === 'hi' ? st.labelHi : st.labelEn}
                  </span>
                </div>
                {idx < timelineSteps.length - 1 && (
                  <div
                    className={`h-0.5 flex-1 rounded-full ${
                      idx < activeStepIdx ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Waiting for Live Operator GPS banner (never shows fake GPS coordinates!) */}
      {!operatorCoords && (
        <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <Compass className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {liveStatus === 'Pending'
                ? language === 'hi'
                  ? 'ऑर्डर दर्ज हो गया है। जैसे ही ऑपरेटर/मालिक डिस्पैच करके लाइव GPS साझा करेंगे, ट्रैक्टर यहाँ लाइव दिखेगा।'
                  : 'Order placed! Live tractor pin & route will appear automatically as soon as the assigned operator starts sharing live GPS.'
                : language === 'hi'
                ? 'ऑपरेटर आवंटित है — लाइव GPS सिग्नल की प्रतीक्षा है। नीचे आपका खेत पिन दिखाया गया है।'
                : 'Operator assigned — waiting for live GPS signal from the tractor operator. Your target farm field is pinned below.'}
            </span>
          </div>
          <button
            type="button"
            onClick={handlePinMyCurrentFieldLocation}
            disabled={pinningField}
            className="min-h-[34px] px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>
              {pinningField
                ? '...'
                : language === 'hi'
                ? 'मेरा खेत GPS अपडेट करें'
                : 'Update My Field GPS'}
            </span>
          </button>
        </div>
      )}

      {fieldPinFeedback && (
        <div className="px-4 py-2 bg-emerald-500/15 border-b border-emerald-500/30 text-[11px] font-bold text-emerald-200">
          {fieldPinFeedback}
        </div>
      )}

      {/* Map Canvas Area — explicit height required (CF2) */}
      <div className="relative w-full h-[320px] sm:h-[400px] bg-slate-950 overflow-hidden">
        {activeKey ? (
          <APIProvider apiKey={activeKey} language={language === 'hi' ? 'hi' : 'en'} region="IN">
            <GoogleMap
              defaultCenter={operatorCoords || fieldCoords}
              defaultZoom={14}
              mapId={mapId}
              mapTypeId={mapType}
              gestureHandling="greedy"
              disableDefaultUI={false}
              zoomControl={true}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              <CameraAutoFitter fieldCoords={fieldCoords} operatorCoords={operatorCoords} />

              <LiveRouteLayer
                origin={operatorCoords}
                destination={fieldCoords}
                trailPoints={liveTracking?.locationHistory || []}
                onRouteComputed={setRouteSummary}
              />

              {/* Farmer Target Field Pin */}
              <AdvancedMarker
                ref={fieldMarkerRef}
                position={fieldCoords}
                title={language === 'hi' ? 'पंजीकृत खेत' : 'Target Farm Field'}
                onClick={() => setActiveMarker('field')}
              >
                <div className="relative group cursor-pointer">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 border-2 border-white shadow-xl flex items-center justify-center text-white">
                    <MapPin className="w-6 h-6" />
                  </div>
                  <span className="absolute -top-6 left-1/2 -translate-x-1/2 bg-emerald-950 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow whitespace-nowrap pointer-events-none">
                    {hasExactFieldPin
                      ? language === 'hi'
                        ? 'खेत (GPS पिन)'
                        : 'Farm (GPS)'
                      : language === 'hi'
                      ? 'खेत क्षेत्र'
                      : 'Farm Area'}
                  </span>
                </div>
              </AdvancedMarker>

              {/* Live Machine / Tractor Pin (rendered ONLY when real operator GPS is available) */}
              {operatorCoords && (
                <AdvancedMarker
                  ref={machineMarkerRef}
                  position={operatorCoords}
                  title={liveOperator?.equipmentModel || 'Assigned Machine'}
                  onClick={() => setActiveMarker('machinery')}
                >
                  <div className="relative group cursor-pointer">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-300 border-2 border-white shadow-2xl flex items-center justify-center text-slate-950 ring-4 ring-amber-400/35">
                      <Tractor className="w-6 h-6" />
                    </div>
                    <span className="absolute -top-6 left-1/2 -translate-x-1/2 bg-slate-900/95 text-amber-300 text-[10px] font-extrabold px-2 py-0.5 rounded shadow whitespace-nowrap pointer-events-none">
                      {language === 'hi' ? 'लाइव मशीन' : 'Live Machine'}
                    </span>
                  </div>
                </AdvancedMarker>
              )}

              {activeMarker === 'machinery' && operatorCoords && machineMarker && (
                <InfoWindow anchor={machineMarker} onCloseClick={() => setActiveMarker(null)}>
                  <div className="p-2 text-slate-900 text-xs space-y-1 max-w-[220px]">
                    <p className="font-extrabold text-sm text-emerald-800">
                      {liveOperator?.equipmentModel || booking.serviceType}
                    </p>
                    <p className="font-semibold text-slate-700">
                      {liveTracking?.sharedByName ||
                        liveOperator?.name ||
                        (language === 'hi' ? 'आवंटित ऑपरेटर' : 'Assigned Operator')}
                    </p>
                    <p className="text-slate-500 font-mono text-[11px]">{regNumberDisplay}</p>
                    {typeof liveTracking?.speedKmh === 'number' && (
                      <p className="text-emerald-700 font-bold tabular-nums">
                        {liveTracking.speedKmh} km/h
                      </p>
                    )}
                    {liveTracking?.lastUpdatedAt && (
                      <p className="text-[10px] text-slate-500">
                        {language === 'hi' ? 'अंतिम अपडेट:' : 'Updated:'}{' '}
                        {new Date(liveTracking.lastUpdatedAt).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                </InfoWindow>
              )}

              {activeMarker === 'field' && fieldMarker && (
                <InfoWindow anchor={fieldMarker} onCloseClick={() => setActiveMarker(null)}>
                  <div className="p-2 text-slate-900 text-xs space-y-1 max-w-[220px]">
                    <p className="font-extrabold text-sm text-emerald-800">
                      {language === 'hi' ? 'खेत का स्थान' : 'Farm Field Location'}
                    </p>
                    <p className="text-slate-700 font-medium">{booking.fieldAddress}</p>
                    <p className="text-slate-500">
                      {booking.customerVillage}, {booking.customerDistrict}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {fieldCoords.lat.toFixed(5)}, {fieldCoords.lng.toFixed(5)}
                    </p>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </APIProvider>
        ) : (
          <div className="relative w-full h-full bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 p-6 flex flex-col items-center justify-center text-center gap-3">
            <Tractor className="w-10 h-10 text-amber-400" />
            <p className="text-sm font-bold text-white">
              {language === 'hi'
                ? 'Google Maps API कुंजी लोड नहीं हुई है।'
                : 'Google Maps API key is not configured in environment.'}
            </p>
            <p className="text-xs text-slate-400 tabular-nums">
              Field: {fieldCoords.lat.toFixed(4)}, {fieldCoords.lng.toFixed(4)}
              {operatorCoords
                ? ` · Machine: ${operatorCoords.lat.toFixed(4)}, ${operatorCoords.lng.toFixed(4)}`
                : ''}
            </p>
          </div>
        )}

        {activeKey && (
          <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5 glass-dark p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setMapType(mapType === 'hybrid' ? 'roadmap' : 'hybrid')}
              className="min-h-[36px] px-2.5 py-1 rounded-lg hover:bg-slate-800 text-slate-200 font-medium flex items-center gap-1 transition cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {mapType === 'hybrid'
                  ? language === 'hi'
                    ? 'सैटेलाइट दृश्य'
                    : 'Satellite View'
                  : language === 'hi'
                  ? 'रोडमैप दृश्य'
                  : 'Roadmap View'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Telemetry & GPS Action Footer */}
      <div className="p-3.5 bg-slate-950/95 text-xs flex flex-wrap items-center justify-between gap-2 text-slate-300 border-t border-slate-800">
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span className="flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {typeof liveTracking?.speedKmh === 'number'
                ? `${liveTracking.speedKmh} km/h`
                : operatorCoords
                ? language === 'hi'
                  ? 'GPS सक्रिय'
                  : 'GPS Active'
                : language === 'hi'
                ? 'GPS प्रतीक्षारत'
                : 'GPS Standby'}
            </span>
          </span>

          {liveTracking?.lastUpdatedAt && (
            <span className="text-[11px] text-slate-400">
              {language === 'hi' ? 'अंतिम सिग्नल:' : 'Last signal:'}{' '}
              {new Date(liveTracking.lastUpdatedAt).toLocaleTimeString()}
            </span>
          )}

          {operatorCoords && (
            <span className="hidden sm:inline font-mono text-[11px] text-emerald-300">
              {operatorCoords.lat.toFixed(4)}, {operatorCoords.lng.toFixed(4)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePinMyCurrentFieldLocation}
            disabled={pinningField}
            className="min-h-[34px] px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>
              {language === 'hi' ? 'खेत GPS पिन अपडेट' : 'Pin Field GPS'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
