import { useState, useRef, useEffect, useCallback } from 'react';
import { BookingTrackingPhase } from '../types.ts';

interface BroadcastState {
  activeBookingId: string | null;
  phase: BookingTrackingPhase;
  sharingGps: boolean;
  lastSentAt: string | null;
  lastCoords: { lat: number; lng: number } | null;
  error: string | null;
}

export function useLiveLocationBroadcaster(getAuthToken: () => string) {
  const [state, setState] = useState<BroadcastState>({
    activeBookingId: null,
    phase: 'en_route',
    sharingGps: false,
    lastSentAt: null,
    lastCoords: null,
    error: null,
  });

  const watchIdRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const getTokenRef = useRef(getAuthToken);
  getTokenRef.current = getAuthToken;

  const closeSocket = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (
      typeof navigator !== 'undefined' &&
      navigator.geolocation &&
      watchIdRef.current !== null
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    closeSocket();
    setState((prev) => ({
      ...prev,
      sharingGps: false,
    }));
  }, [closeSocket]);

  useEffect(() => {
    return () => {
      if (
        typeof navigator !== 'undefined' &&
        navigator.geolocation &&
        watchIdRef.current !== null
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const pushTrackingUpdate = useCallback(
    async (
      bookingId: string,
      payload: {
        trackingActive?: boolean;
        phase?: BookingTrackingPhase;
        lat?: number;
        lng?: number;
        speedKmh?: number;
        heading?: number;
        accuracyMeters?: number;
      }
    ): Promise<boolean> => {
      const token = getTokenRef.current();
      if (!token) return false;

      // Send over open WebSocket if connected for low-latency broadcast
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(
            JSON.stringify({
              type: 'location:update',
              bookingId,
              token,
              ...payload,
            })
          );
          return true;
        } catch {
          // Fall through to REST POST
        }
      }

      try {
        const res = await fetch(`/api/bookings/${bookingId}/tracking`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    []
  );

  const ensureSocket = useCallback((bookingId: string) => {
    if (typeof window === 'undefined') return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    try {
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/tracking`);
      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'subscribe',
            bookingId,
            token: getTokenRef.current(),
          })
        );
      };
      wsRef.current = ws;
    } catch {
      wsRef.current = null;
    }
  }, []);

  const startLiveGps = useCallback(
    (bookingId: string, phase: BookingTrackingPhase = 'en_route') => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setState((prev) => ({
          ...prev,
          error: 'GPS geolocation is not available on this device/browser.',
        }));
        return;
      }

      stopGpsWatch();
      ensureSocket(bookingId);

      setState((prev) => ({
        ...prev,
        activeBookingId: bookingId,
        phase,
        sharingGps: true,
        error: null,
      }));

      const handlePos = async (pos: GeolocationPosition) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const speedKmh =
          typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
            ? Math.round(pos.coords.speed * 3.6)
            : undefined;
        const heading =
          typeof pos.coords.heading === 'number' && !isNaN(pos.coords.heading)
            ? Math.round(pos.coords.heading)
            : undefined;
        const accuracyMeters =
          typeof pos.coords.accuracy === 'number' ? Math.round(pos.coords.accuracy) : undefined;

        await pushTrackingUpdate(bookingId, {
          trackingActive: true,
          phase,
          lat,
          lng,
          speedKmh,
          heading,
          accuracyMeters,
        });

        setState((prev) => ({
          ...prev,
          activeBookingId: bookingId,
          phase,
          sharingGps: true,
          lastCoords: { lat, lng },
          lastSentAt: new Date().toISOString(),
          error: null,
        }));
      };

      const handleErr = (err: GeolocationPositionError) => {
        setState((prev) => ({
          ...prev,
          sharingGps: false,
          error: err.message || 'Unable to read GPS location',
        }));
      };

      watchIdRef.current = navigator.geolocation.watchPosition(handlePos, handleErr, {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      });
    },
    [ensureSocket, pushTrackingUpdate, stopGpsWatch]
  );

  const sendPhaseUpdate = useCallback(
    async (bookingId: string, phase: BookingTrackingPhase) => {
      ensureSocket(bookingId);
      const ok = await pushTrackingUpdate(bookingId, {
        trackingActive: phase !== 'completed' && phase !== 'idle',
        phase,
      });
      if (ok) {
        setState((prev) => ({
          ...prev,
          activeBookingId: bookingId,
          phase,
          lastSentAt: new Date().toISOString(),
          error: null,
        }));
      }
      return ok;
    },
    [ensureSocket, pushTrackingUpdate]
  );

  return {
    ...state,
    startLiveGps,
    stopGpsWatch,
    sendPhaseUpdate,
  };
}
