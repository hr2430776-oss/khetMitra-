# Security Summary

KrishNova has been audited across authentication, database access rules, API protection, admin controls, farmer/buyer personal data privacy, role-based access control, live GPS tracking, booking integrity, payments, input validation, backups, and production deployment readiness.

All high-priority code-level exposures in the Express API, WebSocket live tracking server, local database storage layer, and frontend callers have been patched without removing existing features or breaking workflows. A bilingual (Hindi + English) **Privacy Policy & Terms and Conditions** center has also been added to the landing footer.

### Key Protections Implemented
- **Admin & Account Security**: Removed the hardcoded default admin password from source code, added timing-safe SHA-256 + `crypto.timingSafeEqual` comparisons for passwords and OTPs, added automatic startup migration of legacy plaintext admin passwords in `data/krishnova-db.json` to salted `scrypt` hashes, and added a one-time setup flow (`GET /api/auth/admin-setup-status`, `POST /api/auth/admin-setup`) alongside `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables.
- **Role-Based Access Control (RBAC) & Data Privacy**: Locked down `/api/admin/account`, `/api/admin/change-password`, `/api/customers`, `/api/customers/:id`, `/api/customers/lookup/:code`, `/api/bookings`, `/api/bookings/:id/status`, `/api/bookings/:id/verify`, `/api/bookings/:id/tracking`, `/api/tiers/:id`, `/api/gifts`, `/api/customers/:customerId/redeem-gift`, `/api/stats`, and `/api/maintenance/*` with Bearer token verification and strict ownership/role checks. Frontend components (`App.tsx`, `AdminDashboard.tsx`, `CustomerApp.tsx`, `BookServiceModal.tsx`, `MachineryLiveTrackingMap.tsx`, `liveLocationSender.ts`) now send the active session token on every protected call, and the admin change-password dialog loads the email dynamically instead of hardcoding it.
- **Booking & Rate Abuse Protection**: Added sliding-window rate limiters for authentication, OTP, and booking endpoints (`server/security.ts`). Server-side booking creation now validates unit quantities (`> 0 && <= 1000`), bounds `customRate` between `0.5x` and `10x` of the catalog rate, enforces `cardAccessRevoked` on single bookings, and validates finite non-negative verification totals.
- **Live Tracking WebSocket Security**: Added payload limits (`16 KB`), authenticated `subscribe` and `location:update` checks using `canAccessBooking`, and strict latitude/longitude/telemetry bounds validation in `server/trackingWs.ts` and `POST /api/bookings/:id/tracking`.
- **OTP & HTTP Hardening**: Suppressed plaintext OTP codes from `/api/auth/send-otp` responses when `NODE_ENV=production`, disabled `x-powered-by`, configured `trust proxy`, tightened JSON body limit to `3mb`, and added response security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, and conditional `Strict-Transport-Security`).
- **Atomic Persistence & Rolling Backup**: Database writes in `server/db.ts` now write to a temporary file and atomically rename into place, maintaining a throttled backup at `data/backups/krishnova-db.backup.json` with automatic fallback recovery if the primary JSON file fails to parse.
- **Dependency Patch**: Upgraded `vite` from `8.3.5` to `8.3.8` to address the critical network-exposed dev server advisory.
- **Legal Transparency**: Added `src/components/LegalModal.tsx` (Hindi + English Privacy Policy & Terms and Conditions) linked from the landing page footer.

### Items Requiring Action Before Public Launch
- Configure `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`, and live SMS credentials (`FAST2SMS_API_KEY` or Twilio) in deployment secrets.
- Migrate persistent farmer, booking, and marketplace records from local `data/krishnova-db.json` to Firestore or a managed relational database with automated off-host backups.
- Transition client session tokens from `localStorage` to `HttpOnly; Secure; SameSite=None` cookies (or short-lived in-memory tokens) before large-scale rollout.
- Implement server-side payment order creation, HMAC webhook signature verification, and idempotency keys before enabling live online payments (UPI/Razorpay/Stripe).
- Restrict Google Maps browser API keys by HTTP referrer and review transitive dependency advisories (`cross-spawn` inside `vite-plugin-pwa`, `ws` inside `@google/genai`).

---

## PoC Verification

### 1. Unauthenticated Admin Password Reset & PII Exposure
- **Before fix**: Sending `POST /api/admin/change-password` or `GET /api/customers` / `GET /api/bookings` / `GET /api/stats` without an `Authorization` header succeeded, exposing all farmer records and allowing account takeover.
- **Fix applied**: Enforced Bearer session extraction and `session.role === 'admin'` (or strict owner scoping for customer/partner/operator routes) in `server/routes.ts`.
- **Verification**: Calling those endpoints without a valid Bearer token now returns `401 Unauthorized`; calling admin-only routes with a customer token returns `403 Forbidden` / `401`. Legitimate UI requests succeed because `AdminDashboard.tsx`, `CustomerApp.tsx`, `App.tsx`, and `BookServiceModal.tsx` now attach `Authorization: Bearer <token>`.

### 2. Cross-Account Equipment Creation & Tier Self-Promotion
- **Before fix**: An authenticated farmer could send an arbitrary `customerId` to `POST /api/maintenance/equipment` or send `tier: 'Platinum'` to `PUT /api/customers/:id`, and could submit out-of-bounds `customRate` values on bookings.
- **Fix applied**: `POST /api/maintenance/equipment` derives `effectiveCustomerId` from `session.customerId` whenever `session.role === 'customer'`. `PUT /api/customers/:id` uses a strict field allowlist that reserves `tier` updates for `admin`. Booking endpoints bound `customRate` to `[0.5x, 10x]` of the standard catalog rate and reject quantities `> 1000`.
- **Verification**: Crafted requests with another user's `customerId` are scoped strictly to the caller's own account; non-admin `tier` fields are ignored; out-of-range rates fall back to the catalog rate.

### 3. Unauthenticated Live GPS Tracking Hijack
- **Before fix**: Any client could connect to `/ws/tracking`, subscribe to an arbitrary `bookingId`, read farm coordinates, or push forged `location:update` messages without authentication.
- **Fix applied**: `server/trackingWs.ts` now validates `maxPayload` (`16 KB`), requires an authenticated session token matching `canAccessBooking(session, booking)` for both `subscribe` and `location:update`, and enforces valid latitude/longitude bounds. Both `MachineryLiveTrackingMap.tsx` and `src/utils/liveLocationSender.ts` pass the active role token on REST and WebSocket connections.
- **Verification**: Unauthenticated WebSocket `subscribe` / `location:update` frames or out-of-bounds coordinates are rejected instead of leaking or broadcasting location state.

### 4. Plaintext Admin Credential Storage
- **Before fix**: `server/db.ts` contained a hardcoded fallback admin password and `data/krishnova-db.json` stored `adminCredentials.password` in plaintext.
- **Fix applied**: Deleted the hardcoded password fallback, added `scrypt` salted password hashing with `timingSafeEqual` verification, and added automatic startup migration in `loadDatabase()` that replaces any legacy plaintext `password` property with `passwordHash`.
- **Verification**: On dev server restart, `data/krishnova-db.json` automatically converts `adminCredentials` to contain `passwordHash` with the plaintext `password` field removed.

### 5. Plaintext OTP Leakage & Automated Abuse
- **Before fix**: `/api/auth/send-otp` returned the raw OTP code in JSON regardless of environment, and auth/OTP/booking routes lacked rate limiting.
- **Fix applied**: Suppressed the OTP field in responses when `NODE_ENV === 'production'` and applied sliding-window rate limiters (`authRateLimiter`, `otpRateLimiter`, `bookingRateLimiter`) across auth, OTP, registration, password reset, and booking routes.
- **Verification**: In production mode, OTP codes are omitted from HTTP responses; repeated requests past threshold receive HTTP `429`.
