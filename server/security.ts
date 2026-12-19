import { Request, Response, NextFunction } from 'express';
import { Booking } from '../src/types.ts';

export interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateLimitEntry>();

// Periodically prune expired rate limit windows to prevent unbounded memory growth
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateBuckets.entries()) {
    if (entry.resetAt <= now) {
      rateBuckets.delete(key);
    }
  }
}, 5 * 60 * 1000).unref?.();

export function createRateLimiter(opts: {
  name: string;
  windowMs: number;
  maxRequests: number;
  keyFn?: (req: Request) => string;
  message?: string;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'unknown';
    const extraKey = opts.keyFn ? opts.keyFn(req) : '';
    const bucketKey = `${opts.name}:${ip}:${extraKey}`.slice(0, 180);
    const now = Date.now();

    const current = rateBuckets.get(bucketKey);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(bucketKey, { count: 1, resetAt: now + opts.windowMs });
      return next();
    }

    current.count += 1;
    if (current.count > opts.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        retryAfterSeconds,
        message:
          opts.message ||
          `Too many requests. Please wait ${retryAfterSeconds}s and try again.`,
      });
    }

    return next();
  };
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), geolocation=(self), microphone=()'
  );
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

export function isValidLatitude(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= -90 && val <= 90;
}

export function isValidLongitude(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= -180 && val <= 180;
}

export function isSafeImageUrl(val: unknown, maxLen = 2_000_000): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  if (trimmed.startsWith('data:image/')) {
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface SessionLike {
  role: 'customer' | 'admin' | 'partner' | 'operator' | 'buyer';
  customerId?: string;
  partnerId?: string;
  operatorId?: string;
  buyerId?: string;
}

export function canAccessBooking(session: SessionLike | null | undefined, booking: Booking): boolean {
  if (!session) return false;
  if (session.role === 'admin') return true;
  if (session.role === 'customer' && session.customerId && booking.customerId === session.customerId) {
    return true;
  }
  if (session.role === 'operator' && session.operatorId && booking.assignedOperatorId === session.operatorId) {
    return true;
  }
  if (session.role === 'partner' && session.partnerId && booking.partnerId === session.partnerId) {
    return true;
  }
  return false;
}
