import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { db } from './db.ts';
import { canAccessBooking, isValidLatitude, isValidLongitude } from './security.ts';
import { Booking, BookingTrackingPhase } from '../src/types.ts';

interface TrackingClient extends WebSocket {
  subscribedBookingId?: string;
  isAlive?: boolean;
}

let wss: WebSocketServer | null = null;
const roomSubscribers = new Map<string, Set<TrackingClient>>();

function joinRoom(client: TrackingClient, bookingId: string) {
  if (client.subscribedBookingId && client.subscribedBookingId !== bookingId) {
    leaveRoom(client, client.subscribedBookingId);
  }
  client.subscribedBookingId = bookingId;
  let set = roomSubscribers.get(bookingId);
  if (!set) {
    set = new Set();
    roomSubscribers.set(bookingId, set);
  }
  set.add(client);
}

function leaveRoom(client: TrackingClient, bookingId?: string) {
  const target = bookingId || client.subscribedBookingId;
  if (!target) return;
  const set = roomSubscribers.get(target);
  if (set) {
    set.delete(client);
    if (set.size === 0) {
      roomSubscribers.delete(target);
    }
  }
  if (client.subscribedBookingId === target) {
    client.subscribedBookingId = undefined;
  }
}

export function broadcastBookingTracking(booking: Booking) {
  const subscribers = roomSubscribers.get(booking.id);
  if (!subscribers || subscribers.size === 0) return;

  const payload = JSON.stringify({
    type: 'tracking:state',
    bookingId: booking.id,
    status: booking.status,
    assignedOperator: booking.assignedOperator,
    fieldLat: booking.fieldLat,
    fieldLng: booking.fieldLng,
    liveTracking: booking.liveTracking || null,
    updatedAt: booking.updatedAt,
  });

  for (const client of subscribers) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

export function attachTrackingWebSocketServer(httpServer: HttpServer) {
  if (wss) return wss;

  wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/tracking',
    maxPayload: 16 * 1024,
  });

  wss.on('connection', (ws: TrackingClient) => {
    ws.isAlive = true;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'subscribe' && typeof msg.bookingId === 'string') {
          const token = typeof msg.token === 'string' ? msg.token : '';
          const session = db.getSession(token);
          if (!session) {
            ws.send(JSON.stringify({ type: 'tracking:error', message: 'Authentication required to view live tracking' }));
            return;
          }
          const booking = db.getBookingById(msg.bookingId);
          if (!booking) {
            ws.send(JSON.stringify({ type: 'tracking:error', message: 'Booking not found' }));
            return;
          }
          if (!canAccessBooking(session, booking)) {
            ws.send(JSON.stringify({ type: 'tracking:error', message: 'Not authorized for this booking' }));
            return;
          }
          joinRoom(ws, booking.id);
          ws.send(
            JSON.stringify({
              type: 'tracking:state',
              bookingId: booking.id,
              status: booking.status,
              assignedOperator: booking.assignedOperator,
              fieldLat: booking.fieldLat,
              fieldLng: booking.fieldLng,
              liveTracking: booking.liveTracking || null,
              updatedAt: booking.updatedAt,
            })
          );
          return;
        }

        if (msg.type === 'unsubscribe') {
          leaveRoom(ws, typeof msg.bookingId === 'string' ? msg.bookingId : undefined);
          return;
        }

        if (msg.type === 'location:update' && typeof msg.bookingId === 'string') {
          const token = typeof msg.token === 'string' ? msg.token : '';
          const session = db.getSession(token);
          if (
            !session ||
            (session.role !== 'operator' && session.role !== 'partner' && session.role !== 'admin')
          ) {
            ws.send(
              JSON.stringify({
                type: 'tracking:error',
                message: 'Operator, Partner, or Admin authentication required to share live location',
              })
            );
            return;
          }

          const targetBooking = db.getBookingById(msg.bookingId);
          if (!targetBooking || !canAccessBooking(session, targetBooking)) {
            ws.send(
              JSON.stringify({
                type: 'tracking:error',
                message: 'Not authorized to update location for this booking',
              })
            );
            return;
          }

          const validLat = isValidLatitude(msg.lat) ? msg.lat : undefined;
          const validLng = isValidLongitude(msg.lng) ? msg.lng : undefined;

          let actorName = 'KrishNova Fleet';
          const actorRole: 'operator' | 'partner' | 'admin' = session.role;
          if (session.role === 'operator' && session.operatorId) {
            const op = db.getOperatorById(session.operatorId);
            if (op) actorName = op.name;
          } else if (session.role === 'partner' && session.partnerId) {
            const partner = db.getPartnerById(session.partnerId);
            if (partner) actorName = partner.fullName;
          } else if (session.role === 'admin') {
            actorName = db.getAdminInfo().name;
          }

          const updated = db.updateBookingLiveTracking(msg.bookingId, {
            trackingActive: typeof msg.trackingActive === 'boolean' ? msg.trackingActive : true,
            phase: msg.phase as BookingTrackingPhase | undefined,
            operatorLat: validLat,
            operatorLng: validLng,
            heading: typeof msg.heading === 'number' && Number.isFinite(msg.heading) ? msg.heading : undefined,
            speedKmh: typeof msg.speedKmh === 'number' && Number.isFinite(msg.speedKmh) ? msg.speedKmh : undefined,
            accuracyMeters:
              typeof msg.accuracyMeters === 'number' && Number.isFinite(msg.accuracyMeters)
                ? msg.accuracyMeters
                : undefined,
            etaMinutes:
              typeof msg.etaMinutes === 'number' && Number.isFinite(msg.etaMinutes) ? msg.etaMinutes : undefined,
            distanceKm:
              typeof msg.distanceKm === 'number' && Number.isFinite(msg.distanceKm) ? msg.distanceKm : undefined,
            sharedByName: actorName,
            sharedByRole: actorRole,
          });

          if (updated) {
            broadcastBookingTracking(updated);
          }
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      leaveRoom(ws);
    });
  });

  const heartbeatInterval = setInterval(() => {
    if (!wss) return;
    wss.clients.forEach((client) => {
      const tracked = client as TrackingClient;
      if (tracked.isAlive === false) {
        leaveRoom(tracked);
        tracked.terminate();
        return;
      }
      tracked.isAlive = false;
      tracked.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  return wss;
}
