import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  Customer,
  Booking,
  TierConfig,
  GiftCatalogItem,
  MembershipTier,
  BookingVerification,
  AssignedOperator,
  BusinessStats,
  EquipmentItem,
  EquipmentServiceRecord,
  ServiceDefinition,
  CouponDefinition,
  PartnerOwner,
  PartnerMachineListing,
  PartnerOperator,
  PartnerVerificationStatus,
  OperatorOrderDecision,
  CropListing,
  CropBuyer,
  CropPurchaseInquiry,
  CropSaleChannel,
  CropVerificationStatus,
  BookingLiveTracking,
  BookingTrackingPhase,
  SupportContact,
} from '../src/types.ts';
import {
  INITIAL_CUSTOMERS,
  INITIAL_BOOKINGS,
  INITIAL_TIERS,
  INITIAL_GIFTS_CATALOG,
  INITIAL_COUPONS,
  INITIAL_EQUIPMENT,
  INITIAL_SERVICES,
} from '../src/data/initialData.ts';

interface AdminCredentials {
  email: string;
  password?: string; // Legacy plaintext field migrated to passwordHash on load
  passwordHash?: string;
  name: string;
}

const DEFAULT_ADMIN_NAME = 'KrishNova Admin';

interface OtpRecord {
  otp: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

interface VerifiedRegistrationRecord {
  mobile: string;
  verificationToken: string;
  expiresAt: number;
}

interface SessionRecord {
  token: string;
  role: 'customer' | 'admin' | 'partner' | 'operator' | 'buyer';
  customerId?: string;
  partnerId?: string;
  operatorId?: string;
  buyerId?: string;
  email?: string;
  createdAt: number;
  expiresAt: number;
}

interface StoredCustomer extends Customer {
  passwordHash?: string;
}

interface StoredPartner extends PartnerOwner {
  passwordHash: string;
}

interface StoredOperator extends PartnerOperator {
  passwordHash: string;
}

interface StoredCropBuyer extends CropBuyer {
  passwordHash: string;
}

interface DatabaseSchema {
  customers: StoredCustomer[];
  bookings: Booking[];
  tiers: TierConfig[];
  gifts: GiftCatalogItem[];
  coupons: CouponDefinition[];
  equipment: EquipmentItem[];
  services: ServiceDefinition[];
  partners: StoredPartner[];
  partnerMachines: PartnerMachineListing[];
  operators: StoredOperator[];
  cropListings: CropListing[];
  cropBuyers: StoredCropBuyer[];
  cropInquiries: CropPurchaseInquiry[];
  otps: Record<string, OtpRecord>;
  verifiedRegistrations: Record<string, VerifiedRegistrationRecord>;
  sessions: Record<string, SessionRecord>;
  adminCredentials?: AdminCredentials;
  supportContact?: SupportContact;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hexKey, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function sanitizeCustomer(cust: StoredCustomer): Customer {
  const { passwordHash, ...safe } = cust;
  return {
    ...safe,
    hasPassword: Boolean(passwordHash),
    cardAccessRevoked: Boolean(cust.cardAccessRevoked),
  };
}

function sanitizePartner(p: StoredPartner): PartnerOwner {
  const { passwordHash: _ignore, ...safe } = p;
  return safe;
}

function sanitizeOperator(op: StoredOperator): PartnerOperator {
  const { passwordHash: _ignore, ...safe } = op;
  return safe;
}

function sanitizeBuyer(b: StoredCropBuyer): CropBuyer {
  const { passwordHash: _ignore, ...safe } = b;
  return safe;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'krishnova-db.json');
const BACKUP_FILE = path.join(BACKUP_DIR, 'krishnova-db.backup.json');
let lastBackupAt = 0;

const DEFAULT_SUPPORT_CONTACT: SupportContact = {
  name: 'Harshraj',
  nameHindi: 'हर्षराज',
  mobile: '9321886560',
  whatsappNumber: '919321886560',
  email: 'hr2430776@gmail.com',
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getEnvAdminCredentials(): { email: string; password: string; name: string } | null {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  if (!email || !password) return null;
  return { email, password, name: DEFAULT_ADMIN_NAME };
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function createInitialDb(): DatabaseSchema {
  return {
    customers: INITIAL_CUSTOMERS,
    bookings: INITIAL_BOOKINGS,
    tiers: INITIAL_TIERS,
    gifts: INITIAL_GIFTS_CATALOG,
    coupons: INITIAL_COUPONS,
    equipment: INITIAL_EQUIPMENT,
    services: INITIAL_SERVICES,
    partners: [],
    partnerMachines: [],
    operators: [],
    cropListings: [],
    cropBuyers: [],
    cropInquiries: [],
    otps: {},
    verifiedRegistrations: {},
    sessions: {},
    adminCredentials: undefined,
  };
}

function loadDatabase(): DatabaseSchema {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initialDb = createInitialDb();
    saveDatabase(initialDb);
    return initialDb;
  }

  try {
    const content = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(content);
    const existingServices: ServiceDefinition[] =
      Array.isArray(parsed.services) && parsed.services.length > 0 ? parsed.services : INITIAL_SERVICES;
    const legacySeedDrill = existingServices.some((s) => s.id === 'Seed Drill');
    const missingDiscHarrow = !existingServices.some((s) => s.id === 'Tractor Disc Harrow');
    const needsKathaCatalogUpgrade = legacySeedDrill || missingDiscHarrow;
    let resolvedServices = existingServices;
    if (needsKathaCatalogUpgrade) {
      const coreIds = new Set(INITIAL_SERVICES.map((s) => s.id));
      const customServices = existingServices.filter(
        (s) => !coreIds.has(s.id) && s.id !== 'Seed Drill'
      );
      resolvedServices = [...INITIAL_SERVICES, ...customServices];
    }

    // Automatically migrate any legacy plaintext admin password to salted scrypt hash
    let adminCreds: AdminCredentials | undefined = parsed.adminCredentials;
    let migratedAdminPassword = false;
    if (adminCreds && typeof adminCreds.password === 'string' && adminCreds.password.length > 0) {
      adminCreds = {
        email: String(adminCreds.email || '').trim().toLowerCase(),
        name: adminCreds.name || DEFAULT_ADMIN_NAME,
        passwordHash: hashPassword(adminCreds.password),
      };
      migratedAdminPassword = true;
    }

    const dbObj: DatabaseSchema = {
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      tiers: Array.isArray(parsed.tiers) && parsed.tiers.length > 0 ? parsed.tiers : INITIAL_TIERS,
      gifts: Array.isArray(parsed.gifts) ? parsed.gifts : INITIAL_GIFTS_CATALOG,
      coupons: Array.isArray(parsed.coupons) ? parsed.coupons : INITIAL_COUPONS,
      equipment: Array.isArray(parsed.equipment) ? parsed.equipment : [],
      services: resolvedServices,
      partners: Array.isArray(parsed.partners) ? parsed.partners : [],
      partnerMachines: Array.isArray(parsed.partnerMachines) ? parsed.partnerMachines : [],
      operators: Array.isArray(parsed.operators) ? parsed.operators : [],
      cropListings: Array.isArray(parsed.cropListings) ? parsed.cropListings : [],
      cropBuyers: Array.isArray(parsed.cropBuyers) ? parsed.cropBuyers : [],
      cropInquiries: Array.isArray(parsed.cropInquiries) ? parsed.cropInquiries : [],
      otps: parsed.otps || {},
      verifiedRegistrations: parsed.verifiedRegistrations || {},
      sessions: parsed.sessions || {},
      adminCredentials: adminCreds,
      supportContact: parsed.supportContact || undefined,
    };
    if (needsKathaCatalogUpgrade || migratedAdminPassword) {
      saveDatabase(dbObj);
    }
    return dbObj;
  } catch (err) {
    console.error('Failed to parse db file, attempting backup recovery:', err);
    if (fs.existsSync(BACKUP_FILE)) {
      try {
        const backupRaw = fs.readFileSync(BACKUP_FILE, 'utf-8');
        const recovered = JSON.parse(backupRaw) as DatabaseSchema;
        saveDatabase(recovered);
        return recovered;
      } catch (backupErr) {
        console.error('Backup recovery failed:', backupErr);
      }
    }
    const initialDb = createInitialDb();
    saveDatabase(initialDb);
    return initialDb;
  }
}

function saveDatabase(data: DatabaseSchema): void {
  ensureDataDir();
  const payload = JSON.stringify(data, null, 2);
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, payload, 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);

  const now = Date.now();
  if (now - lastBackupAt > 5 * 60 * 1000) {
    try {
      if (!fs.existsSync(BACKUP_DIR)) {
        fs.mkdirSync(BACKUP_DIR, { recursive: true });
      }
      const backupTmp = `${BACKUP_FILE}.tmp`;
      fs.writeFileSync(backupTmp, payload, 'utf-8');
      fs.renameSync(backupTmp, BACKUP_FILE);
      lastBackupAt = now;
    } catch {
      // Non-fatal backup write failure
    }
  }
}

export function generateMembershipId(tier: MembershipTier, mobile: string): string {
  const prefixMap: Record<MembershipTier, string> = {
    Bronze: 'BRZ',
    Silver: 'SLV',
    Gold: 'GLD',
    Platinum: 'PLT',
  };
  const suffix = mobile.length >= 4 ? mobile.slice(-4) : Math.floor(1000 + Math.random() * 9000).toString();
  return `KM-${prefixMap[tier]}-${suffix}`;
}

export const db = {
  // --- OTP & AUTH ---
  getOtpCooldownRemaining(mobile: string): number {
    const data = loadDatabase();
    const record = data.otps[mobile];
    if (!record || !record.lastSentAt) return 0;
    const elapsedMs = Date.now() - record.lastSentAt;
    const cooldownMs = 30 * 1000;
    return elapsedMs < cooldownMs ? Math.ceil((cooldownMs - elapsedMs) / 1000) : 0;
  },

  createOtp(mobile: string): string {
    const data = loadDatabase();
    const otp = crypto.randomInt(100000, 1000000).toString();
    const now = Date.now();
    const expiresAt = now + 5 * 60 * 1000; // 5 mins
    data.otps[mobile] = { otp, expiresAt, lastSentAt: now, attempts: 0 };
    saveDatabase(data);
    return otp;
  },

  verifyOtp(
    mobile: string,
    enteredOtp: string
  ): { valid: boolean; reason?: 'expired' | 'not_found' | 'locked' | 'mismatch'; remainingAttempts?: number } {
    const data = loadDatabase();
    const stored = data.otps[mobile];
    if (!stored) return { valid: false, reason: 'not_found' };

    if (Date.now() > stored.expiresAt) {
      delete data.otps[mobile];
      saveDatabase(data);
      return { valid: false, reason: 'expired' };
    }

    const attempts = stored.attempts || 0;
    if (attempts >= 5) {
      delete data.otps[mobile];
      saveDatabase(data);
      return { valid: false, reason: 'locked' };
    }

    const cleanEntered = enteredOtp.replace(/\D/g, '').trim();
    const isValid = timingSafeStringEqual(stored.otp.trim(), cleanEntered);
    if (isValid) {
      delete data.otps[mobile];
      saveDatabase(data);
      return { valid: true };
    }

    stored.attempts = attempts + 1;
    const remaining = 5 - stored.attempts;
    if (remaining <= 0) {
      delete data.otps[mobile];
      saveDatabase(data);
      return { valid: false, reason: 'locked', remainingAttempts: 0 };
    }

    data.otps[mobile] = stored;
    saveDatabase(data);
    return { valid: false, reason: 'mismatch', remainingAttempts: remaining };
  },

  createVerificationToken(mobile: string): string {
    const data = loadDatabase();
    const verificationToken = crypto.randomBytes(24).toString('hex');
    data.verifiedRegistrations[mobile] = {
      mobile,
      verificationToken,
      expiresAt: Date.now() + 15 * 60 * 1000, // 15 mins to finish registration form
    };
    saveDatabase(data);
    return verificationToken;
  },

  consumeVerificationToken(mobile: string, verificationToken: string): boolean {
    const data = loadDatabase();
    const rec = data.verifiedRegistrations[mobile];
    if (!rec) return false;
    if (Date.now() > rec.expiresAt) {
      delete data.verifiedRegistrations[mobile];
      saveDatabase(data);
      return false;
    }
    if (rec.verificationToken !== verificationToken) return false;
    delete data.verifiedRegistrations[mobile];
    saveDatabase(data);
    return true;
  },

  createSession(params: {
    role: 'customer' | 'admin' | 'partner' | 'operator' | 'buyer';
    customerId?: string;
    partnerId?: string;
    operatorId?: string;
    buyerId?: string;
    email?: string;
  }): string {
    const data = loadDatabase();
    const now = Date.now();
    // Prune expired sessions
    Object.keys(data.sessions).forEach((tok) => {
      if (data.sessions[tok].expiresAt <= now) {
        delete data.sessions[tok];
      }
    });

    const token = crypto.randomBytes(32).toString('hex');
    const ttlMs = params.role === 'admin' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    data.sessions[token] = {
      token,
      role: params.role,
      customerId: params.customerId,
      partnerId: params.partnerId,
      operatorId: params.operatorId,
      buyerId: params.buyerId,
      email: params.email,
      createdAt: now,
      expiresAt: now + ttlMs,
    };
    saveDatabase(data);
    return token;
  },

  getSession(token: string): SessionRecord | null {
    if (!token) return null;
    const data = loadDatabase();
    const session = data.sessions[token];
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      delete data.sessions[token];
      saveDatabase(data);
      return null;
    }
    return session;
  },

  deleteSession(token: string): void {
    if (!token) return;
    const data = loadDatabase();
    if (data.sessions[token]) {
      delete data.sessions[token];
      saveDatabase(data);
    }
  },

  getActiveOtpsForAdmin(): Array<{ mobile: string; otp: string; expiresAt: number }> {
    const data = loadDatabase();
    const now = Date.now();
    const active: Array<{ mobile: string; otp: string; expiresAt: number }> = [];
    let pruned = false;

    Object.entries(data.otps).forEach(([mobile, rec]) => {
      if (rec.expiresAt > now) {
        active.push({ mobile, otp: rec.otp, expiresAt: rec.expiresAt });
      } else {
        delete data.otps[mobile];
        pruned = true;
      }
    });

    if (pruned) {
      saveDatabase(data);
    }
    return active.sort((a, b) => b.expiresAt - a.expiresAt);
  },

  // --- CUSTOMERS ---
  getAllCustomers(): Customer[] {
    const data = loadDatabase();
    return data.customers.map(sanitizeCustomer);
  },

  getCustomerById(id: string): Customer | undefined {
    const data = loadDatabase();
    const found = data.customers.find((c) => c.id === id);
    return found ? sanitizeCustomer(found) : undefined;
  },

  getCustomerByMobile(mobile: string): Customer | undefined {
    const data = loadDatabase();
    const found = data.customers.find(
      (c) => c.mobile.replace(/\D/g, '') === mobile.replace(/\D/g, '')
    );
    return found ? sanitizeCustomer(found) : undefined;
  },

  getCustomerByMembershipId(memId: string): Customer | undefined {
    const data = loadDatabase();
    const cleanId = memId.trim().toUpperCase();
    const found = data.customers.find((c) => c.membershipId.toUpperCase() === cleanId);
    return found ? sanitizeCustomer(found) : undefined;
  },

  verifyCustomerPassword(mobile: string, password: string): Customer | null {
    const data = loadDatabase();
    const cleanMobile = mobile.replace(/\D/g, '');
    const found = data.customers.find((c) => c.mobile.replace(/\D/g, '') === cleanMobile);
    if (!found || !found.passwordHash) return null;
    if (!verifyPasswordHash(password, found.passwordHash)) return null;
    return sanitizeCustomer(found);
  },

  updateCustomerPassword(customerId: string, newPassword: string): boolean {
    const data = loadDatabase();
    const idx = data.customers.findIndex((c) => c.id === customerId);
    if (idx === -1) return false;
    data.customers[idx].passwordHash = hashPassword(newPassword);
    data.customers[idx].updatedAt = new Date().toISOString();
    saveDatabase(data);
    return true;
  },

  registerCustomer(params: {
    fullName: string;
    mobile: string;
    village: string;
    fullAddress: string;
    district: string;
    state: string;
    password?: string;
    profilePhotoDataUrl?: string;
  }): Customer {
    const data = loadDatabase();
    const existing = data.customers.find(
      (c) => c.mobile.replace(/\D/g, '') === params.mobile.replace(/\D/g, '')
    );
    if (existing) {
      return sanitizeCustomer(existing);
    }

    const tier: MembershipTier = 'Bronze';
    const membershipId = generateMembershipId(tier, params.mobile);
    const cleanPhoto =
      typeof params.profilePhotoDataUrl === 'string' &&
      (params.profilePhotoDataUrl.startsWith('data:image/') ||
        params.profilePhotoDataUrl.startsWith('https://'))
        ? params.profilePhotoDataUrl.trim()
        : undefined;
    const newCustomer: StoredCustomer = {
      id: `cust_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      fullName: params.fullName.trim(),
      mobile: params.mobile.replace(/\D/g, ''),
      village: params.village.trim(),
      fullAddress: params.fullAddress.trim(),
      district: params.district.trim(),
      state: params.state.trim(),
      membershipId,
      tier,
      completedServicesCount: 0,
      totalAmountSpent: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      unlockedGifts: [],
      profilePhotoDataUrl: cleanPhoto,
      tierHistory: [
        {
          fromTier: 'Bronze',
          toTier: 'Bronze',
          date: new Date().toISOString(),
          reason: 'Initial enrollment into KrishNova loyalty club',
        },
      ],
      ...(params.password ? { passwordHash: hashPassword(params.password) } : {}),
    };

    data.customers.unshift(newCustomer);
    saveDatabase(data);
    return sanitizeCustomer(newCustomer);
  },

  updateCustomer(id: string, updates: Partial<Customer>): Customer | null {
    const data = loadDatabase();
    const idx = data.customers.findIndex((c) => c.id === id);
    if (idx === -1) return null;

    const existing = data.customers[idx];
    const {
      hasPassword: _ignoreHasPwd,
      cardAccessRevoked: _ignoreRevoked,
      cardRevokedReason: _ignoreReason,
      cardRevokedAt: _ignoreRevokedAt,
      completedServicesCount: _ignoreCount,
      totalAmountSpent: _ignoreSpent,
      ...safeUpdates
    } = updates;
    const updated: StoredCustomer = {
      ...existing,
      ...safeUpdates,
      updatedAt: new Date().toISOString(),
    };

    // If tier was manually changed by admin, update membershipId accordingly
    if (updates.tier && updates.tier !== existing.tier) {
      updated.membershipId = generateMembershipId(updates.tier, updated.mobile);
      updated.tierHistory.unshift({
        fromTier: existing.tier,
        toTier: updates.tier,
        date: new Date().toISOString(),
        reason: 'Manual adjustment by authorized Admin',
      });
    }

    data.customers[idx] = updated;
    saveDatabase(data);
    return sanitizeCustomer(updated);
  },

  setCustomerCardAccess(id: string, revoked: boolean, reason?: string): Customer | null {
    const data = loadDatabase();
    const idx = data.customers.findIndex((c) => c.id === id);
    if (idx === -1) return null;

    const existing = data.customers[idx];
    const nowIso = new Date().toISOString();
    const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 200) : '';

    const updated: StoredCustomer = {
      ...existing,
      cardAccessRevoked: revoked,
      cardRevokedReason: revoked
        ? cleanReason || 'Digital membership card access removed by KrishNova Admin'
        : undefined,
      cardRevokedAt: revoked ? nowIso : undefined,
      updatedAt: nowIso,
      tierHistory: [
        {
          fromTier: existing.tier,
          toTier: existing.tier,
          date: nowIso,
          reason: revoked
            ? `Digital card access removed by Admin${cleanReason ? ` (${cleanReason})` : ''}`
            : 'Digital card access restored by Admin',
        },
        ...(existing.tierHistory || []),
      ],
    };

    data.customers[idx] = updated;
    saveDatabase(data);
    return sanitizeCustomer(updated);
  },

  // --- BOOKINGS ---
  getAllBookings(): Booking[] {
    const data = loadDatabase();
    return data.bookings.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  getBookingsForCustomer(customerId: string): Booking[] {
    const data = loadDatabase();
    return data.bookings
      .filter((b) => b.customerId === customerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  getBookingById(id: string): Booking | undefined {
    const data = loadDatabase();
    return data.bookings.find((b) => b.id === id);
  },

  createBooking(params: Omit<Booking, 'id' | 'createdAt' | 'updatedAt' | 'status'>): Booking {
    const data = loadDatabase();
    let bookingId = `BK-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    while (data.bookings.some((b) => b.id === bookingId)) {
      bookingId = `BK-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    }
    const newBooking: Booking = {
      ...params,
      id: bookingId,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    data.bookings.unshift(newBooking);
    saveDatabase(data);
    return newBooking;
  },

  updateBookingStatus(
    id: string,
    status: Booking['status'],
    assignedOperator?: AssignedOperator
  ): Booking | null {
    const data = loadDatabase();
    const booking = data.bookings.find((b) => b.id === id);
    if (!booking) return null;

    const now = new Date().toISOString();
    booking.status = status;
    booking.updatedAt = now;
    if (assignedOperator) {
      booking.assignedOperator = assignedOperator;
    }

    const existingTrack: BookingLiveTracking = booking.liveTracking || {
      trackingActive: false,
      phase: 'idle',
      locationHistory: [],
    };
    let nextPhase: BookingTrackingPhase = existingTrack.phase;
    let nextActive = existingTrack.trackingActive;
    if (status === 'Confirmed' && (nextPhase === 'idle' || !nextPhase)) {
      nextPhase = 'dispatched';
    } else if (status === 'In-Progress') {
      nextPhase = 'working';
      nextActive = true;
    } else if (status === 'Completed' || status === 'Verified') {
      nextPhase = 'completed';
      nextActive = false;
    } else if (status === 'Cancelled') {
      nextActive = false;
    }

    booking.liveTracking = {
      ...existingTrack,
      trackingActive: nextActive,
      phase: nextPhase,
      lastUpdatedAt: now,
    };

    saveDatabase(data);
    return booking;
  },

  updateBookingLiveTracking(
    bookingId: string,
    update: {
      trackingActive?: boolean;
      phase?: BookingTrackingPhase;
      operatorLat?: number;
      operatorLng?: number;
      fieldLat?: number;
      fieldLng?: number;
      heading?: number;
      speedKmh?: number;
      accuracyMeters?: number;
      etaMinutes?: number;
      distanceKm?: number;
      sharedByName?: string;
      sharedByRole?: 'operator' | 'partner' | 'admin';
    }
  ): Booking | null {
    const data = loadDatabase();
    const booking = data.bookings.find((b) => b.id === bookingId);
    if (!booking) return null;

    const now = new Date().toISOString();
    const prev: BookingLiveTracking = booking.liveTracking || {
      trackingActive: false,
      phase: 'idle',
      locationHistory: [],
    };

    if (
      typeof update.fieldLat === 'number' &&
      Number.isFinite(update.fieldLat) &&
      typeof update.fieldLng === 'number' &&
      Number.isFinite(update.fieldLng)
    ) {
      booking.fieldLat = update.fieldLat;
      booking.fieldLng = update.fieldLng;
    }

    const hasCoords =
      typeof update.operatorLat === 'number' &&
      Number.isFinite(update.operatorLat) &&
      typeof update.operatorLng === 'number' &&
      Number.isFinite(update.operatorLng);

    const history = Array.isArray(prev.locationHistory) ? [...prev.locationHistory] : [];
    if (hasCoords) {
      const last = history[history.length - 1];
      const movedEnough =
        !last ||
        Math.abs(last.lat - update.operatorLat!) > 0.00005 ||
        Math.abs(last.lng - update.operatorLng!) > 0.00005;
      if (movedEnough) {
        history.push({
          lat: update.operatorLat!,
          lng: update.operatorLng!,
          timestamp: now,
        });
        if (history.length > 60) {
          history.splice(0, history.length - 60);
        }
      }
    }

    let resolvedPhase: BookingTrackingPhase = update.phase || prev.phase || 'idle';
    if (!update.phase && hasCoords && (resolvedPhase === 'idle' || resolvedPhase === 'dispatched')) {
      resolvedPhase = booking.status === 'In-Progress' ? 'working' : 'en_route';
    }

    booking.liveTracking = {
      ...prev,
      trackingActive:
        typeof update.trackingActive === 'boolean'
          ? update.trackingActive
          : hasCoords
          ? true
          : prev.trackingActive,
      phase: resolvedPhase,
      operatorLat: hasCoords ? update.operatorLat : prev.operatorLat,
      operatorLng: hasCoords ? update.operatorLng : prev.operatorLng,
      heading: typeof update.heading === 'number' && Number.isFinite(update.heading) ? update.heading : prev.heading,
      speedKmh: typeof update.speedKmh === 'number' && Number.isFinite(update.speedKmh) ? Math.max(0, Math.round(update.speedKmh)) : prev.speedKmh,
      accuracyMeters: typeof update.accuracyMeters === 'number' && Number.isFinite(update.accuracyMeters) ? Math.round(update.accuracyMeters) : prev.accuracyMeters,
      etaMinutes: typeof update.etaMinutes === 'number' && Number.isFinite(update.etaMinutes) ? Math.max(1, Math.round(update.etaMinutes)) : prev.etaMinutes,
      distanceKm: typeof update.distanceKm === 'number' && Number.isFinite(update.distanceKm) ? Number(update.distanceKm.toFixed(2)) : prev.distanceKm,
      sharedByName: update.sharedByName || prev.sharedByName,
      sharedByRole: update.sharedByRole || prev.sharedByRole,
      lastUpdatedAt: now,
      locationHistory: history,
    };

    booking.updatedAt = now;
    saveDatabase(data);
    return booking;
  },

  // --- AUTOMATED MEMBERSHIP UPGRADE ENGINE ---
  verifyBookingAndEvaluateTier(
    bookingId: string,
    verification: {
      verifiedBy: string;
      actualWorkUnits: number;
      actualAmountCharged: number;
      technicianNotes: string;
      fuelUsedLiters?: number;
    }
  ): {
    booking: Booking;
    customer: Customer;
    upgraded: boolean;
    oldTier?: MembershipTier;
    newTier?: MembershipTier;
    unlockedReward?: string;
  } | null {
    const data = loadDatabase();
    const booking = data.bookings.find((b) => b.id === bookingId);
    if (!booking) return null;

    const receiptNo = `RCP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const fullVerification: BookingVerification = {
      verifiedAt: new Date().toISOString(),
      verifiedBy: verification.verifiedBy || 'Admin Inspector',
      actualWorkUnits: verification.actualWorkUnits || booking.acresOrHours,
      actualAmountCharged: verification.actualAmountCharged || booking.finalEstimatedAmount,
      technicianNotes: verification.technicianNotes || 'Verified service completed successfully on field.',
      receiptNo,
      fuelUsedLiters: verification.fuelUsedLiters,
    };

    booking.status = 'Verified';
    booking.verification = fullVerification;
    booking.updatedAt = new Date().toISOString();
    booking.liveTracking = {
      ...(booking.liveTracking || { trackingActive: false, phase: 'completed', locationHistory: [] }),
      trackingActive: false,
      phase: 'completed',
      lastUpdatedAt: booking.updatedAt,
    };

    const customer = data.customers.find((c) => c.id === booking.customerId);
    if (!customer) {
      saveDatabase(data);
      return { booking, customer: null as unknown as Customer, upgraded: false };
    }

    // Recompute customer metrics across all verified bookings
    const verifiedBookings = data.bookings.filter(
      (b) => b.customerId === customer.id && b.status === 'Verified'
    );
    const completedServicesCount = verifiedBookings.length;
    const totalAmountSpent = verifiedBookings.reduce(
      (acc, b) => acc + (b.verification?.actualAmountCharged || b.finalEstimatedAmount || 0),
      0
    );

    customer.completedServicesCount = completedServicesCount;
    customer.totalAmountSpent = totalAmountSpent;

    // Evaluate tier criteria
    const oldTier = customer.tier;
    const tierOrder: MembershipTier[] = ['Bronze', 'Silver', 'Gold', 'Platinum'];
    const tierConfigMap = new Map(data.tiers.map((t) => [t.id, t]));

    let targetTier: MembershipTier = 'Bronze';
    // Check in descending tier order
    const platinumConfig = tierConfigMap.get('Platinum');
    const goldConfig = tierConfigMap.get('Gold');
    const silverConfig = tierConfigMap.get('Silver');

    if (
      platinumConfig &&
      (completedServicesCount >= platinumConfig.minBookings || totalAmountSpent >= platinumConfig.minSpend)
    ) {
      targetTier = 'Platinum';
    } else if (
      goldConfig &&
      (completedServicesCount >= goldConfig.minBookings || totalAmountSpent >= goldConfig.minSpend)
    ) {
      targetTier = 'Gold';
    } else if (
      silverConfig &&
      (completedServicesCount >= silverConfig.minBookings || totalAmountSpent >= silverConfig.minSpend)
    ) {
      targetTier = 'Silver';
    } else {
      targetTier = 'Bronze';
    }

    const oldTierRank = tierOrder.indexOf(oldTier);
    const newTierRank = tierOrder.indexOf(targetTier);

    let upgraded = false;
    let unlockedReward: string | undefined = undefined;

    if (newTierRank > oldTierRank) {
      upgraded = true;
      customer.tier = targetTier;
      customer.membershipId = generateMembershipId(targetTier, customer.mobile);

      const targetConfig = tierConfigMap.get(targetTier);
      const perkSummary = targetConfig ? targetConfig.giftReward : 'New Tier Benefits';

      customer.tierHistory.unshift({
        fromTier: oldTier,
        toTier: targetTier,
        date: new Date().toISOString(),
        reason: `Automated loyalty upgrade: Reached ${completedServicesCount} verified bookings and ₹${totalAmountSpent.toLocaleString('en-IN')} spend.`,
        verifiedBookingId: booking.id,
      });

      // Direct member benefits applied (no auto-generated discount coupon codes needed)
      unlockedReward = perkSummary;
    }

    customer.updatedAt = new Date().toISOString();
    saveDatabase(data);

    return {
      booking,
      customer,
      upgraded,
      oldTier: upgraded ? oldTier : undefined,
      newTier: upgraded ? targetTier : undefined,
      unlockedReward,
    };
  },

  // --- TIERS CONFIG ---
  getAllTiers(): TierConfig[] {
    const data = loadDatabase();
    return data.tiers;
  },

  updateTierConfig(tierId: MembershipTier, updates: Partial<TierConfig>): TierConfig | null {
    const data = loadDatabase();
    const idx = data.tiers.findIndex((t) => t.id === tierId);
    if (idx === -1) return null;

    data.tiers[idx] = { ...data.tiers[idx], ...updates };
    saveDatabase(data);
    return data.tiers[idx];
  },

  // --- GIFTS CATALOG ---
  getAllGifts(): GiftCatalogItem[] {
    const data = loadDatabase();
    return data.gifts;
  },

  createGift(gift: Omit<GiftCatalogItem, 'id'>): GiftCatalogItem {
    const data = loadDatabase();
    const newGift: GiftCatalogItem = {
      ...gift,
      id: `gift_${Date.now()}`,
    };
    data.gifts.unshift(newGift);
    saveDatabase(data);
    return newGift;
  },

  deleteGift(giftId: string): GiftCatalogItem | null {
    const data = loadDatabase();
    const index = data.gifts.findIndex((g) => g.id === giftId);
    if (index === -1) return null;
    const [removed] = data.gifts.splice(index, 1);
    saveDatabase(data);
    return removed;
  },

  redeemCustomerGift(customerId: string, unlockedGiftId: string): boolean {
    const data = loadDatabase();
    const customer = data.customers.find((c) => c.id === customerId);
    if (!customer || customer.cardAccessRevoked) return false;

    const gift = customer.unlockedGifts.find((g) => g.id === unlockedGiftId);
    if (!gift || gift.status === 'redeemed') return false;

    gift.status = 'redeemed';
    gift.dateRedeemed = new Date().toISOString();
    customer.updatedAt = new Date().toISOString();

    saveDatabase(data);
    return true;
  },

  // --- COUPONS & SEASONAL OFFERS ---
  getAllCoupons(includeInactive = false): CouponDefinition[] {
    const data = loadDatabase();
    const list = Array.isArray(data.coupons) ? data.coupons : INITIAL_COUPONS;
    if (includeInactive) return list;
    const todayStr = new Date().toISOString().split('T')[0];
    return list.filter((c) => c.active && (!c.validUntil || c.validUntil >= todayStr));
  },

  addCoupon(params: Omit<CouponDefinition, 'id'>): CouponDefinition {
    const data = loadDatabase();
    if (!Array.isArray(data.coupons)) data.coupons = [...INITIAL_COUPONS];
    const normalizedCode = params.code.trim().toUpperCase().replace(/\s+/g, '');
    const existingIdx = data.coupons.findIndex((c) => c.code.toUpperCase() === normalizedCode);

    const newCoupon: CouponDefinition = {
      ...params,
      id: existingIdx !== -1 ? data.coupons[existingIdx].id : `cpn_${Date.now()}`,
      code: normalizedCode,
    };

    if (existingIdx !== -1) {
      data.coupons[existingIdx] = newCoupon;
    } else {
      data.coupons.unshift(newCoupon);
    }
    saveDatabase(data);
    return newCoupon;
  },

  toggleCoupon(id: string): CouponDefinition | null {
    const data = loadDatabase();
    if (!Array.isArray(data.coupons)) data.coupons = [...INITIAL_COUPONS];
    const idx = data.coupons.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    data.coupons[idx].active = !data.coupons[idx].active;
    saveDatabase(data);
    return data.coupons[idx];
  },

  validateCoupon(params: {
    code: string;
    customerId?: string;
    amountAfterTier: number;
  }): {
    valid: boolean;
    message: string;
    messageHindi: string;
    coupon?: {
      code: string;
      title: string;
      titleHindi: string;
      discountAmount: number;
      isSeasonal: boolean;
      seasonLabel?: string;
      seasonLabelHindi?: string;
      source: 'seasonal' | 'gift';
      giftId?: string;
    };
  } {
    const cleanCode = (params.code || '').trim().toUpperCase();
    if (!cleanCode) {
      return {
        valid: false,
        message: 'Please enter a coupon or seasonal offer code.',
        messageHindi: 'कृपया कूपन या मौसमी ऑफर कोड दर्ज करें।',
      };
    }

    const amountAfterTier = Math.max(0, Math.round(Number(params.amountAfterTier) || 0));
    const data = loadDatabase();
    const coupons = Array.isArray(data.coupons) ? data.coupons : INITIAL_COUPONS;
    const matchedCoupon = coupons.find((c) => c.code.toUpperCase() === cleanCode);

    if (matchedCoupon) {
      if (!matchedCoupon.active) {
        return {
          valid: false,
          message: `Coupon "${cleanCode}" is currently inactive.`,
          messageHindi: `कूपन "${cleanCode}" अभी सक्रिय नहीं है।`,
        };
      }

      const todayStr = new Date().toISOString().split('T')[0];
      if (matchedCoupon.validUntil && matchedCoupon.validUntil < todayStr) {
        return {
          valid: false,
          message: `Seasonal coupon "${cleanCode}" expired on ${matchedCoupon.validUntil}.`,
          messageHindi: `मौसमी कूपन "${cleanCode}" की समय-सीमा समाप्त हो चुकी है।`,
        };
      }

      if (matchedCoupon.minOrderAmount && amountAfterTier < matchedCoupon.minOrderAmount) {
        return {
          valid: false,
          message: `Minimum order of ₹${matchedCoupon.minOrderAmount.toLocaleString('en-IN')} required to apply ${cleanCode}.`,
          messageHindi: `${cleanCode} लागू करने के लिए कम से कम ₹${matchedCoupon.minOrderAmount.toLocaleString('en-IN')} की बुकिंग आवश्यक है।`,
        };
      }

      let discountAmount =
        matchedCoupon.discountType === 'percent'
          ? Math.round((amountAfterTier * matchedCoupon.discountValue) / 100)
          : Math.round(matchedCoupon.discountValue);

      if (matchedCoupon.maxDiscount && matchedCoupon.maxDiscount > 0) {
        discountAmount = Math.min(discountAmount, matchedCoupon.maxDiscount);
      }
      discountAmount = Math.max(0, Math.min(discountAmount, amountAfterTier));

      return {
        valid: true,
        message: `${matchedCoupon.code} applied! Saved ₹${discountAmount.toLocaleString('en-IN')}.`,
        messageHindi: `${matchedCoupon.code} लागू हुआ! ₹${discountAmount.toLocaleString('en-IN')} की बचत।`,
        coupon: {
          code: matchedCoupon.code,
          title: matchedCoupon.title,
          titleHindi: matchedCoupon.titleHindi,
          discountAmount,
          isSeasonal: matchedCoupon.isSeasonal,
          seasonLabel: matchedCoupon.seasonLabel,
          seasonLabelHindi: matchedCoupon.seasonLabelHindi,
          source: 'seasonal',
        },
      };
    }

    // Also support farmer's unlocked loyalty reward coupon codes (when card access is active)
    if (params.customerId) {
      const customer = data.customers.find((c) => c.id === params.customerId);
      if (customer?.cardAccessRevoked) {
        return {
          valid: false,
          message: 'Digital card access is currently suspended by Admin.',
          messageHindi: 'एडमिन द्वारा आपका डिजिटल कार्ड एक्सेस अभी बंद किया गया है।',
        };
      }
      const gift = customer?.unlockedGifts.find(
        (g) => g.status === 'available' && g.code.toUpperCase() === cleanCode
      );
      if (gift) {
        const discountAmount = Math.max(0, Math.min(Math.round(gift.worth), amountAfterTier));
        return {
          valid: true,
          message: `Member reward coupon "${gift.code}" applied! Saved ₹${discountAmount.toLocaleString('en-IN')}.`,
          messageHindi: `सदस्य पुरस्कार कूपन "${gift.code}" लागू! ₹${discountAmount.toLocaleString('en-IN')} की बचत।`,
          coupon: {
            code: gift.code,
            title: gift.title,
            titleHindi: gift.titleHindi,
            discountAmount,
            isSeasonal: false,
            source: 'gift',
            giftId: gift.id,
          },
        };
      }
    }

    return {
      valid: false,
      message: `Invalid coupon code "${cleanCode}". Try a valid seasonal or promo code.`,
      messageHindi: `अमान्य कूपन कोड "${cleanCode}"। कृपया सही मौसमी या ऑफर कोड दर्ज करें।`,
    };
  },

  // --- STATS ---
  getStats(): BusinessStats {
    const data = loadDatabase();
    const totalCustomers = data.customers.length;
    const totalBookings = data.bookings.length;
    const verifiedBookings = data.bookings.filter((b) => b.status === 'Verified').length;
    const inProgressBookings = data.bookings.filter(
      (b) => b.status === 'In-Progress' || b.status === 'Confirmed'
    ).length;

    const totalVerifiedRevenue = data.bookings
      .filter((b) => b.status === 'Verified')
      .reduce(
        (sum, b) => sum + (b.verification?.actualAmountCharged || b.finalEstimatedAmount || 0),
        0
      );

    const tierDistribution: Record<MembershipTier, number> = {
      Bronze: 0,
      Silver: 0,
      Gold: 0,
      Platinum: 0,
    };

    data.customers.forEach((c) => {
      if (tierDistribution[c.tier] !== undefined) {
        tierDistribution[c.tier]++;
      }
    });

    const recentUpgradesCount = data.customers.reduce(
      (count, c) => count + (c.tierHistory ? c.tierHistory.length : 0),
      0
    );

    return {
      totalCustomers,
      totalBookings,
      verifiedBookings,
      inProgressBookings,
      totalVerifiedRevenue,
      tierDistribution,
      recentUpgradesCount,
    };
  },

  // --- EQUIPMENT & MAINTENANCE SCHEDULE METHODS ---
  getAllEquipment(customerId?: string, ownerType?: 'farmer' | 'fleet'): EquipmentItem[] {
    const data = loadDatabase();
    let list = data.equipment || [];
    if (ownerType) {
      list = list.filter((e) => e.ownerType === ownerType);
    }
    if (customerId) {
      // Include both customer's own machinery AND fleet machinery (or filter by customer)
      list = list.filter((e) => e.customerId === customerId || e.ownerType === 'fleet');
    }
    return list;
  },

  getEquipmentById(id: string): EquipmentItem | null {
    const data = loadDatabase();
    return data.equipment?.find((e) => e.id === id) || null;
  },

  addEquipment(itemData: Omit<EquipmentItem, 'id' | 'status'> & { id?: string }): EquipmentItem {
    const data = loadDatabase();
    if (!data.equipment) data.equipment = [];

    const hours = Number(itemData.currentHours) || 0;
    const dueHours = Number(itemData.nextServiceDueHours) || (hours + 250);

    let status: 'Healthy' | 'Due Soon' | 'Overdue' = 'Healthy';
    if (hours >= dueHours) {
      status = 'Overdue';
    } else if (dueHours - hours <= 25) {
      status = 'Due Soon';
    }

    const newEquipment: EquipmentItem = {
      ...itemData,
      id: itemData.id || `eq_cust_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      currentHours: hours,
      nextServiceDueHours: dueHours,
      status,
      serviceHistory: itemData.serviceHistory || [],
      upcomingMilestones: itemData.upcomingMilestones || [
        {
          id: `ms_${dueHours}`,
          hours: dueHours,
          title: `${dueHours}-Hour Periodic Engine & Implement Check`,
          titleHindi: `${dueHours} घंटे आवधिक इंजन व औजार जांच`,
          description: 'Standard periodic preventive service check-up based on tractor / implement operating meter.',
          descriptionHindi: 'ऑपरेटिंग मीटर के आधार पर नियमित निवारक सर्विस व फिल्टर जांच।',
          urgency: status === 'Overdue' ? 'critical' : status === 'Due Soon' ? 'high' : 'medium',
          checklist: [
            { task: 'Engine oil & filter replacement', taskHindi: 'इंजन ऑयल व फिल्टर रिप्लेसमेंट' },
            { task: 'Diesel sedimenter & fuel filter flush', taskHindi: 'डीजल फिल्टर व कचरा छन्नी सफाई' },
            { task: 'Air cleaner cyclone dust cup inspection', taskHindi: 'एयर क्लीनर व डस्ट कप सफाई' },
            { task: 'High-wear chassis grease points lubrication', taskHindi: 'चेसिस व जोड़ों पर ग्रीसिंग' },
          ],
        },
      ],
    };

    data.equipment.unshift(newEquipment);
    saveDatabase(data);
    return newEquipment;
  },

  updateEquipmentHours(id: string, currentHours: number): EquipmentItem | null {
    const data = loadDatabase();
    if (!data.equipment) return null;

    const idx = data.equipment.findIndex((e) => e.id === id);
    if (idx === -1) return null;

    const eq = data.equipment[idx];
    const hours = Number(currentHours);
    eq.currentHours = hours;

    // Recalculate status
    if (hours >= eq.nextServiceDueHours) {
      eq.status = 'Overdue';
    } else if (eq.nextServiceDueHours - hours <= 25) {
      eq.status = 'Due Soon';
    } else {
      eq.status = 'Healthy';
    }

    data.equipment[idx] = eq;
    saveDatabase(data);
    return eq;
  },

  recordEquipmentService(
    id: string,
    serviceData: {
      date: string;
      hoursAtService: number;
      serviceType: string;
      serviceTypeHindi?: string;
      cost?: number;
      notes: string;
      technicianName?: string;
    }
  ): EquipmentItem | null {
    const data = loadDatabase();
    if (!data.equipment) return null;

    const idx = data.equipment.findIndex((e) => e.id === id);
    if (idx === -1) return null;

    const eq = data.equipment[idx];
    const hoursAtService = Number(serviceData.hoursAtService) || eq.currentHours;

    const newRecord: EquipmentServiceRecord = {
      id: `sh_${Date.now()}`,
      date: serviceData.date || new Date().toISOString().split('T')[0],
      hoursAtService,
      serviceType: serviceData.serviceType,
      serviceTypeHindi: serviceData.serviceTypeHindi,
      cost: serviceData.cost,
      notes: serviceData.notes,
      technicianName: serviceData.technicianName || 'KrishNova Certified Field Technician',
      invoiceOrJobCardNo: `JC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    };

    if (!eq.serviceHistory) eq.serviceHistory = [];
    eq.serviceHistory.unshift(newRecord);

    eq.lastServiceDate = newRecord.date;
    eq.lastServiceHours = hoursAtService;
    eq.currentHours = Math.max(eq.currentHours, hoursAtService);

    // Advance next milestone by standard 250 hours or 500 hours
    const interval = eq.category === 'Tractor' ? 250 : 200;
    eq.nextServiceDueHours = hoursAtService + interval;
    eq.nextMilestoneTitle = `${eq.nextServiceDueHours}-Hour Scheduled Preventive Maintenance`;
    eq.nextMilestoneTitleHindi = `${eq.nextServiceDueHours}-घंटे आवधिक निवारक सर्विस`;

    // Recalculate status
    if (eq.currentHours >= eq.nextServiceDueHours) {
      eq.status = 'Overdue';
    } else if (eq.nextServiceDueHours - eq.currentHours <= 25) {
      eq.status = 'Due Soon';
    } else {
      eq.status = 'Healthy';
    }

    data.equipment[idx] = eq;
    saveDatabase(data);
    return eq;
  },

  // --- SERVICES & CUSTOM PRICING ---
  getAllServices(): ServiceDefinition[] {
    const data = loadDatabase();
    return data.services;
  },

  getServiceById(id: string): ServiceDefinition | undefined {
    const data = loadDatabase();
    return data.services.find((s) => s.id === id);
  },

  addService(params: {
    id?: string;
    title: string;
    titleHindi: string;
    description: string;
    descriptionHindi: string;
    unit: string;
    unitHindi: string;
    ratePerUnit: number;
    iconName?: string;
    imageUrl?: string;
    minUnits?: number;
    featuredEquipments?: string[];
  }): ServiceDefinition {
    const data = loadDatabase();
    const serviceId = params.id || params.title.trim();
    const newService: ServiceDefinition = {
      id: serviceId,
      title: params.title.trim(),
      titleHindi: params.titleHindi.trim(),
      description: params.description.trim(),
      descriptionHindi: params.descriptionHindi.trim(),
      unit: params.unit.trim(),
      unitHindi: params.unitHindi.trim(),
      ratePerUnit: Number(params.ratePerUnit) || 1000,
      isCustomPrice: true,
      iconName: params.iconName || 'Tractor',
      ...(params.imageUrl ? { imageUrl: params.imageUrl } : {}),
      minUnits: params.minUnits || 1,
      featuredEquipments: params.featuredEquipments || ['Custom Tractor Implements'],
    };

    const existingIdx = data.services.findIndex((s) => s.id === serviceId);
    if (existingIdx !== -1) {
      data.services[existingIdx] = newService;
    } else {
      data.services.unshift(newService);
    }

    saveDatabase(data);
    return newService;
  },

  updateServicePrice(id: string, newRate: number): ServiceDefinition | null {
    const data = loadDatabase();
    const srv = data.services.find((s) => s.id === id);
    if (!srv) return null;

    srv.ratePerUnit = Number(newRate);
    srv.isCustomPrice = true;
    saveDatabase(data);
    return srv;
  },

  // --- ADMIN AUTH & HASHED CHANGEABLE PASSWORD ---
  isAdminConfigured(): boolean {
    if (getEnvAdminCredentials()) return true;
    const data = loadDatabase();
    return Boolean(data.adminCredentials?.email && data.adminCredentials?.passwordHash);
  },

  setupInitialAdmin(email: string, password: string): { success: boolean; message: string; admin?: { email: string; name: string } } {
    if (getEnvAdminCredentials()) {
      return { success: false, message: 'Admin credentials are managed by environment configuration.' };
    }
    const data = loadDatabase();
    if (data.adminCredentials?.passwordHash) {
      return { success: false, message: 'Admin account is already initialized.' };
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '').trim();
    if (!cleanEmail.includes('@') || cleanPassword.length < 6) {
      return { success: false, message: 'Valid admin email and password (min 6 chars) are required.' };
    }
    data.adminCredentials = {
      email: cleanEmail,
      name: DEFAULT_ADMIN_NAME,
      passwordHash: hashPassword(cleanPassword),
    };
    saveDatabase(data);
    return {
      success: true,
      message: 'Initial admin account configured successfully.',
      admin: { email: cleanEmail, name: DEFAULT_ADMIN_NAME },
    };
  },

  getAdminInfo(): { email: string; name: string } {
    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      return { email: envCreds.email, name: envCreds.name };
    }
    const data = loadDatabase();
    const creds = data.adminCredentials;
    return {
      email: creds?.email || '',
      name: creds?.name || DEFAULT_ADMIN_NAME,
    };
  },

  verifyAdminCredentials(email: string, password: string): { email: string; name: string } | null {
    const cleanEmail = (email || '').trim().toLowerCase();
    const rawPassword = typeof password === 'string' ? password : '';
    if (!cleanEmail || !rawPassword) return null;

    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      if (
        timingSafeStringEqual(cleanEmail, envCreds.email) &&
        timingSafeStringEqual(rawPassword, envCreds.password)
      ) {
        return { email: envCreds.email, name: envCreds.name };
      }
      return null;
    }

    const data = loadDatabase();
    const creds = data.adminCredentials;
    if (!creds || !creds.email || !creds.passwordHash) return null;
    if (
      timingSafeStringEqual(cleanEmail, creds.email.toLowerCase()) &&
      verifyPasswordHash(rawPassword, creds.passwordHash)
    ) {
      return { email: creds.email, name: creds.name || DEFAULT_ADMIN_NAME };
    }
    return null;
  },

  changeAdminPassword(currentPassword: string, newPassword: string): { success: boolean; message: string } {
    if (getEnvAdminCredentials()) {
      return {
        success: false,
        message: 'Admin password is set via server environment variable (ADMIN_PASSWORD). Update it in Settings -> Secrets.',
      };
    }
    const data = loadDatabase();
    const creds = data.adminCredentials;
    if (!creds || !creds.passwordHash) {
      return { success: false, message: 'Admin account is not initialized.' };
    }
    if (!verifyPasswordHash(String(currentPassword || ''), creds.passwordHash)) {
      return { success: false, message: 'Current password is incorrect' };
    }
    if (!newPassword || newPassword.trim().length < 6) {
      return { success: false, message: 'New password must be at least 6 characters' };
    }
    data.adminCredentials = {
      email: creds.email,
      name: creds.name || DEFAULT_ADMIN_NAME,
      passwordHash: hashPassword(newPassword.trim()),
    };
    saveDatabase(data);
    return { success: true, message: 'Admin password updated successfully' };
  },

  // --- PARTNER OWNERS (KRISHNOVA VERIFICATION REQUIRED TO SIGN IN) ---
  getAllPartners(): PartnerOwner[] {
    const data = loadDatabase();
    return (data.partners || []).map(sanitizePartner);
  },

  getPartnerById(id: string): PartnerOwner | undefined {
    const data = loadDatabase();
    const found = (data.partners || []).find((p) => p.id === id);
    return found ? sanitizePartner(found) : undefined;
  },

  registerPartner(params: {
    fullName: string;
    businessName: string;
    email: string;
    mobile: string;
    village: string;
    district: string;
    state: string;
    fleetCountDeclared: number;
    documentProofRef?: string;
    password: string;
  }): { success: boolean; partner?: PartnerOwner; message?: string } {
    const data = loadDatabase();
    if (!Array.isArray(data.partners)) data.partners = [];
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanMobile = params.mobile.replace(/\D/g, '');

    const dup = data.partners.find(
      (p) => p.email.toLowerCase() === cleanEmail || p.mobile === cleanMobile
    );
    if (dup) {
      return {
        success: false,
        message: 'A Partner owner profile with this email or mobile already exists.',
      };
    }

    const newPartner: StoredPartner = {
      id: `prt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      fullName: params.fullName.trim(),
      businessName: params.businessName.trim(),
      email: cleanEmail,
      mobile: cleanMobile,
      village: params.village.trim(),
      district: params.district.trim(),
      state: params.state.trim(),
      fleetCountDeclared: Math.max(1, Number(params.fleetCountDeclared) || 1),
      documentProofRef: (params.documentProofRef || '').trim(),
      verificationStatus: 'pending',
      isOnline: false,
      dutyHistory: [],
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(params.password.trim()),
    };

    data.partners.unshift(newPartner);
    saveDatabase(data);
    return { success: true, partner: sanitizePartner(newPartner) };
  },

  verifyPartnerCredentials(
    email: string,
    password: string
  ):
    | { status: 'not_found' | 'invalid_password' }
    | { status: 'pending' | 'rejected' | 'verified'; partner: PartnerOwner } {
    const data = loadDatabase();
    const cleanEmail = (email || '').trim().toLowerCase();
    const found = (data.partners || []).find((p) => p.email.toLowerCase() === cleanEmail);
    if (!found) return { status: 'not_found' };
    if (!verifyPasswordHash(password, found.passwordHash)) {
      return { status: 'invalid_password' };
    }
    return {
      status: found.verificationStatus,
      partner: sanitizePartner(found),
    };
  },

  setPartnerVerification(
    partnerId: string,
    status: PartnerVerificationStatus,
    note?: string
  ): PartnerOwner | null {
    const data = loadDatabase();
    const idx = (data.partners || []).findIndex((p) => p.id === partnerId);
    if (idx === -1) return null;

    data.partners[idx].verificationStatus = status;
    data.partners[idx].verificationNote = note?.trim() || undefined;
    if (status === 'verified') {
      data.partners[idx].verifiedAt = new Date().toISOString();
    }
    saveDatabase(data);
    return sanitizePartner(data.partners[idx]);
  },

  setPartnerDutyStatus(
    partnerId: string,
    isOnline: boolean,
    actorName: string,
    actorRole: 'partner' | 'operator',
    machineTitle?: string
  ): PartnerOwner | null {
    const data = loadDatabase();
    const idx = (data.partners || []).findIndex((p) => p.id === partnerId);
    if (idx === -1) return null;

    const now = new Date().toISOString();
    data.partners[idx].isOnline = isOnline;
    data.partners[idx].lastDutyChangeAt = now;
    if (!Array.isArray(data.partners[idx].dutyHistory)) {
      data.partners[idx].dutyHistory = [];
    }
    data.partners[idx].dutyHistory.unshift({
      action: isOnline ? 'online' : 'offline',
      actorName,
      actorRole,
      machineTitle,
      timestamp: now,
    });

    // If partner toggles master fleet duty, sync machines if no specific machine named
    if (actorRole === 'partner' && !machineTitle) {
      data.partnerMachines = (data.partnerMachines || []).map((m) =>
        m.partnerId === partnerId ? { ...m, isOnline, updatedAt: now } : m
      );
    }

    saveDatabase(data);
    return sanitizePartner(data.partners[idx]);
  },

  // --- PARTNER CLOUD-KITCHEN STYLE MACHINE LISTINGS ---
  getMachinesByPartner(partnerId: string): PartnerMachineListing[] {
    const data = loadDatabase();
    return (data.partnerMachines || []).filter((m) => m.partnerId === partnerId);
  },

  getAllPartnerMachines(): PartnerMachineListing[] {
    const data = loadDatabase();
    return data.partnerMachines || [];
  },

  getPublicVerifiedPartnerMachines(): PartnerMachineListing[] {
    const data = loadDatabase();
    const verifiedPartnerIds = new Set(
      (data.partners || [])
        .filter((p) => p.verificationStatus === 'verified')
        .map((p) => p.id)
    );
    return (data.partnerMachines || []).filter(
      (m) =>
        m.isOnline &&
        verifiedPartnerIds.has(m.partnerId) &&
        m.priceVerificationStatus !== 'pending' &&
        m.priceVerificationStatus !== 'rejected'
    );
  },

  addPartnerMachine(
    partnerId: string,
    params: Omit<PartnerMachineListing, 'id' | 'partnerId' | 'partnerName' | 'createdAt' | 'updatedAt'>
  ): PartnerMachineListing | null {
    const data = loadDatabase();
    const partnerIdx = (data.partners || []).findIndex((p) => p.id === partnerId);
    if (partnerIdx === -1) return null;
    const partner = data.partners[partnerIdx];
    if (!Array.isArray(data.partnerMachines)) data.partnerMachines = [];

    const now = new Date().toISOString();
    const newMachine: PartnerMachineListing = {
      ...params,
      id: `pm_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      partnerId: partner.id,
      partnerName: partner.businessName,
      priceVerificationStatus: 'pending',
      priceVerificationNote: undefined,
      priceVerifiedAt: undefined,
      createdAt: now,
      updatedAt: now,
    };

    data.partnerMachines.unshift(newMachine);
    if (newMachine.isOnline) {
      data.partners[partnerIdx].isOnline = true;
      data.partners[partnerIdx].lastDutyChangeAt = now;
      if (!Array.isArray(data.partners[partnerIdx].dutyHistory)) {
        data.partners[partnerIdx].dutyHistory = [];
      }
      data.partners[partnerIdx].dutyHistory.unshift({
        action: 'online',
        actorName: partner.fullName,
        actorRole: 'partner',
        machineTitle: newMachine.machineTitle,
        timestamp: now,
      });
    }
    saveDatabase(data);
    return newMachine;
  },

  updatePartnerMachine(
    partnerId: string,
    machineId: string,
    updates: Partial<PartnerMachineListing>
  ): { machine: PartnerMachineListing; priceResetForReview: boolean } | null {
    const data = loadDatabase();
    if (!Array.isArray(data.partnerMachines)) return null;
    const idx = data.partnerMachines.findIndex(
      (m) => m.id === machineId && m.partnerId === partnerId
    );
    if (idx === -1) return null;

    const existing = data.partnerMachines[idx];
    const rateChanged =
      updates.baseRatePerUnit !== undefined &&
      Number(updates.baseRatePerUnit) !== Number(existing.baseRatePerUnit);
    const unitChanged =
      updates.unit !== undefined && updates.unit !== existing.unit;
    const priceResetForReview = rateChanged || unitChanged;

    // Never allow partner updates to self-approve price verification
    const safeUpdates = { ...updates };
    delete safeUpdates.priceVerificationStatus;
    delete safeUpdates.priceVerificationNote;
    delete safeUpdates.priceVerifiedAt;

    data.partnerMachines[idx] = {
      ...existing,
      ...safeUpdates,
      id: machineId,
      partnerId,
      ...(priceResetForReview
        ? {
            priceVerificationStatus: 'pending' as const,
            priceVerificationNote: undefined,
            priceVerifiedAt: undefined,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    saveDatabase(data);
    return { machine: data.partnerMachines[idx], priceResetForReview };
  },

  setPartnerMachinePriceVerification(
    machineId: string,
    status: 'verified' | 'rejected' | 'pending',
    note?: string,
    approvedRate?: number
  ): PartnerMachineListing | null {
    const data = loadDatabase();
    if (!Array.isArray(data.partnerMachines)) return null;
    const idx = data.partnerMachines.findIndex((m) => m.id === machineId);
    if (idx === -1) return null;

    const now = new Date().toISOString();
    const existing = data.partnerMachines[idx];
    data.partnerMachines[idx] = {
      ...existing,
      priceVerificationStatus: status,
      priceVerificationNote: note !== undefined ? note.trim().slice(0, 300) : existing.priceVerificationNote,
      priceVerifiedAt: status === 'pending' ? undefined : now,
      ...(approvedRate !== undefined && Number.isFinite(approvedRate) && approvedRate > 0
        ? { baseRatePerUnit: Math.round(approvedRate) }
        : {}),
      updatedAt: now,
    };
    saveDatabase(data);
    return data.partnerMachines[idx];
  },

  deletePartnerMachine(partnerId: string, machineId: string): boolean {
    const data = loadDatabase();
    if (!Array.isArray(data.partnerMachines)) return false;
    const before = data.partnerMachines.length;
    data.partnerMachines = data.partnerMachines.filter(
      (m) => !(m.id === machineId && m.partnerId === partnerId)
    );
    if (data.partnerMachines.length === before) return false;
    saveDatabase(data);
    return true;
  },

  toggleMachineDuty(
    partnerId: string,
    machineId: string,
    isOnline: boolean,
    actorName: string,
    actorRole: 'partner' | 'operator'
  ): { machine: PartnerMachineListing; partner: PartnerOwner } | null {
    const data = loadDatabase();
    const mIdx = (data.partnerMachines || []).findIndex(
      (m) => m.id === machineId && m.partnerId === partnerId
    );
    const pIdx = (data.partners || []).findIndex((p) => p.id === partnerId);
    if (mIdx === -1 || pIdx === -1) return null;

    const now = new Date().toISOString();
    data.partnerMachines[mIdx].isOnline = isOnline;
    data.partnerMachines[mIdx].updatedAt = now;

    // Partner is considered Online if any machine is online or this machine just went online
    const anyOnline = data.partnerMachines.some(
      (m) => m.partnerId === partnerId && m.isOnline
    );
    data.partners[pIdx].isOnline = anyOnline;
    data.partners[pIdx].lastDutyChangeAt = now;
    if (!Array.isArray(data.partners[pIdx].dutyHistory)) {
      data.partners[pIdx].dutyHistory = [];
    }
    data.partners[pIdx].dutyHistory.unshift({
      action: isOnline ? 'online' : 'offline',
      actorName,
      actorRole,
      machineTitle: data.partnerMachines[mIdx].machineTitle,
      timestamp: now,
    });

    saveDatabase(data);
    return {
      machine: data.partnerMachines[mIdx],
      partner: sanitizePartner(data.partners[pIdx]),
    };
  },

  // --- OPERATORS (CREATED BY PARTNER WITH GMAIL + PASSWORD) ---
  getOperatorsByPartner(partnerId: string): PartnerOperator[] {
    const data = loadDatabase();
    return (data.operators || [])
      .filter((op) => op.partnerId === partnerId)
      .map(sanitizeOperator);
  },

  getOperatorById(id: string): PartnerOperator | undefined {
    const data = loadDatabase();
    const found = (data.operators || []).find((op) => op.id === id);
    return found ? sanitizeOperator(found) : undefined;
  },

  createOperatorAccount(params: {
    partnerId: string;
    name: string;
    email: string;
    phone: string;
    password: string;
    assignedMachineId?: string;
  }): { success: boolean; operator?: PartnerOperator; message?: string } {
    const data = loadDatabase();
    const partner = (data.partners || []).find((p) => p.id === params.partnerId);
    if (!partner) {
      return { success: false, message: 'Partner owner not found' };
    }
    if (!Array.isArray(data.operators)) data.operators = [];

    const cleanEmail = params.email.trim().toLowerCase();
    if (data.operators.some((op) => op.email.toLowerCase() === cleanEmail)) {
      return { success: false, message: 'An operator with this Gmail ID already exists.' };
    }

    const machine = params.assignedMachineId
      ? (data.partnerMachines || []).find(
          (m) => m.id === params.assignedMachineId && m.partnerId === partner.id
        )
      : undefined;

    const newOperator: StoredOperator = {
      id: `op_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      partnerId: partner.id,
      partnerBusinessName: partner.businessName,
      name: params.name.trim(),
      email: cleanEmail,
      phone: params.phone.replace(/\D/g, ''),
      assignedMachineId: machine?.id,
      assignedMachineTitle: machine?.machineTitle,
      assignedRegNumber: machine?.regNumber,
      isOnline: false,
      acceptedCount: 0,
      rejectedCount: 0,
      orderHistory: [],
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(params.password.trim()),
    };

    data.operators.unshift(newOperator);
    saveDatabase(data);
    return { success: true, operator: sanitizeOperator(newOperator) };
  },

  verifyOperatorCredentials(
    email: string,
    password: string
  ):
    | { status: 'not_found' | 'invalid_password' | 'inactive' | 'partner_unverified' }
    | { status: 'ok'; operator: PartnerOperator; partner: PartnerOwner } {
    const data = loadDatabase();
    const cleanEmail = (email || '').trim().toLowerCase();
    const op = (data.operators || []).find((o) => o.email.toLowerCase() === cleanEmail);
    if (!op) return { status: 'not_found' };
    if (!verifyPasswordHash(password, op.passwordHash)) {
      return { status: 'invalid_password' };
    }
    if (!op.active) return { status: 'inactive' };
    const partner = (data.partners || []).find((p) => p.id === op.partnerId);
    if (!partner || partner.verificationStatus !== 'verified') {
      return { status: 'partner_unverified' };
    }
    return {
      status: 'ok',
      operator: sanitizeOperator(op),
      partner: sanitizePartner(partner),
    };
  },

  toggleOperatorActive(partnerId: string, operatorId: string): PartnerOperator | null {
    const data = loadDatabase();
    const idx = (data.operators || []).findIndex(
      (o) => o.id === operatorId && o.partnerId === partnerId
    );
    if (idx === -1) return null;
    data.operators[idx].active = !data.operators[idx].active;
    saveDatabase(data);
    return sanitizeOperator(data.operators[idx]);
  },

  setOperatorDutyStatus(
    operatorId: string,
    isOnline: boolean
  ): { operator: PartnerOperator; partner?: PartnerOwner } | null {
    const data = loadDatabase();
    const oIdx = (data.operators || []).findIndex((o) => o.id === operatorId);
    if (oIdx === -1) return null;

    const now = new Date().toISOString();
    const op = data.operators[oIdx];
    op.isOnline = isOnline;
    op.lastDutyChangeAt = now;

    // Also update assigned machine and partner duty log when operator takes machine out / brings it back
    let updatedPartner: PartnerOwner | undefined;
    const pIdx = (data.partners || []).findIndex((p) => p.id === op.partnerId);
    if (op.assignedMachineId) {
      const mIdx = (data.partnerMachines || []).findIndex((m) => m.id === op.assignedMachineId);
      if (mIdx !== -1) {
        data.partnerMachines[mIdx].isOnline = isOnline;
        data.partnerMachines[mIdx].updatedAt = now;
      }
    }
    if (pIdx !== -1) {
      const partnerMachinesOnline = (data.partnerMachines || []).some(
        (m) => m.partnerId === op.partnerId && m.isOnline
      );
      const anyOpOnline = (data.operators || []).some(
        (o) => o.partnerId === op.partnerId && o.isOnline
      );
      data.partners[pIdx].isOnline = isOnline || partnerMachinesOnline || anyOpOnline;
      data.partners[pIdx].lastDutyChangeAt = now;
      if (!Array.isArray(data.partners[pIdx].dutyHistory)) {
        data.partners[pIdx].dutyHistory = [];
      }
      data.partners[pIdx].dutyHistory.unshift({
        action: isOnline ? 'online' : 'offline',
        actorName: op.name,
        actorRole: 'operator',
        machineTitle: op.assignedMachineTitle,
        timestamp: now,
      });
      updatedPartner = sanitizePartner(data.partners[pIdx]);
    }

    saveDatabase(data);
    return { operator: sanitizeOperator(op), partner: updatedPartner };
  },

  assignBookingToOperator(
    partnerId: string,
    bookingId: string,
    operatorId: string
  ): Booking | null {
    const data = loadDatabase();
    const bIdx = data.bookings.findIndex((b) => b.id === bookingId);
    const op = (data.operators || []).find(
      (o) => o.id === operatorId && o.partnerId === partnerId
    );
    if (bIdx === -1 || !op) return null;

    data.bookings[bIdx].partnerId = partnerId;
    data.bookings[bIdx].assignedOperatorId = op.id;
    data.bookings[bIdx].assignedOperatorEmail = op.email;
    data.bookings[bIdx].updatedAt = new Date().toISOString();
    // Clear previous rejection from this operator if explicitly reassigned by owner
    if (Array.isArray(data.bookings[bIdx].rejectedByOperatorIds)) {
      data.bookings[bIdx].rejectedByOperatorIds = data.bookings[bIdx].rejectedByOperatorIds!.filter(
        (id) => id !== op.id
      );
    }

    saveDatabase(data);
    return data.bookings[bIdx];
  },

  respondToBookingAsOperator(params: {
    operatorId: string;
    bookingId: string;
    decision: 'accepted' | 'rejected';
    reason?: string;
  }): { success: boolean; message: string; booking?: Booking; operator?: PartnerOperator } {
    const data = loadDatabase();
    const oIdx = (data.operators || []).findIndex((o) => o.id === params.operatorId);
    const bIdx = data.bookings.findIndex((b) => b.id === params.bookingId);
    if (oIdx === -1 || bIdx === -1) {
      return { success: false, message: 'Operator or booking not found' };
    }

    const op = data.operators[oIdx];
    const booking = data.bookings[bIdx];

    // Prevent duplicate identical decision on same booking
    if (
      Array.isArray(op.orderHistory) &&
      op.orderHistory.some(
        (h) => h.bookingId === booking.id && h.decision === params.decision
      )
    ) {
      return {
        success: false,
        message: `You have already ${params.decision} this order.`,
      };
    }

    const now = new Date().toISOString();
    const decisionEntry: OperatorOrderDecision = {
      id: `dec_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      bookingId: booking.id,
      customerName: booking.customerName,
      customerVillage: `${booking.customerVillage}, ${booking.customerDistrict}`,
      serviceType: booking.serviceType,
      scheduledDate: booking.scheduledDate,
      scheduledSlot: booking.scheduledSlot,
      acresOrHours: booking.acresOrHours,
      unit: booking.unit,
      amount: booking.finalEstimatedAmount,
      decision: params.decision,
      reason: params.reason?.trim() || undefined,
      decidedAt: now,
    };

    if (!Array.isArray(op.orderHistory)) op.orderHistory = [];
    op.orderHistory.unshift(decisionEntry);

    if (params.decision === 'accepted') {
      op.acceptedCount = (op.acceptedCount || 0) + 1;
      booking.status = 'Confirmed';
      booking.partnerId = op.partnerId;
      booking.assignedOperatorId = op.id;
      booking.assignedOperatorEmail = op.email;
      booking.assignedOperator = {
        name: op.name,
        phone: op.phone,
        equipmentModel: op.assignedMachineTitle || booking.serviceType,
        regNumber: op.assignedRegNumber || 'FLEET-ACTIVE',
      };
      booking.liveTracking = {
        ...(booking.liveTracking || { trackingActive: false, phase: 'dispatched', locationHistory: [] }),
        phase: booking.liveTracking?.phase && booking.liveTracking.phase !== 'idle'
          ? booking.liveTracking.phase
          : 'dispatched',
        sharedByName: op.name,
        sharedByRole: 'operator',
        lastUpdatedAt: now,
      };
    } else {
      op.rejectedCount = (op.rejectedCount || 0) + 1;
      if (!Array.isArray(booking.rejectedByOperatorIds)) {
        booking.rejectedByOperatorIds = [];
      }
      if (!booking.rejectedByOperatorIds.includes(op.id)) {
        booking.rejectedByOperatorIds.push(op.id);
      }
      if (booking.assignedOperatorId === op.id) {
        booking.assignedOperatorId = undefined;
        booking.assignedOperatorEmail = undefined;
      }
    }

    booking.updatedAt = now;
    saveDatabase(data);

    return {
      success: true,
      message:
        params.decision === 'accepted'
          ? `Order ${booking.id} accepted!`
          : `Order ${booking.id} rejected and saved to history.`,
      booking,
      operator: sanitizeOperator(op),
    };
  },

  // =====================================================================
  // FAIR PRICE CROP MARKETPLACE & GOVT MILL SELLING (WITH KRISHNOVA KYC)
  // =====================================================================

  getAllCropListings(filter?: {
    farmerId?: string;
    verifiedOnly?: boolean;
    channel?: string;
  }): CropListing[] {
    const data = loadDatabase();
    let list = data.cropListings || [];
    if (filter?.farmerId) {
      list = list.filter((c) => c.farmerId === filter.farmerId);
    }
    if (filter?.verifiedOnly) {
      list = list.filter((c) => c.verificationStatus === 'verified' && c.status !== 'withdrawn');
    }
    if (filter?.channel && filter.channel !== 'all') {
      list = list.filter((c) => c.saleChannel === filter.channel || c.saleChannel === 'both');
    }
    return list;
  },

  getCropListingById(id: string): CropListing | undefined {
    const data = loadDatabase();
    return (data.cropListings || []).find((c) => c.id === id);
  },

  createCropListing(params: {
    farmerId: string;
    cropName: string;
    variety: string;
    harvestStage: string;
    quantityQuintals: number;
    moisturePercent?: number;
    grade: 'A' | 'B' | 'C';
    askingPricePerQuintal: number;
    govtMspReference?: number;
    saleChannel: CropSaleChannel;
    preferredGovtMillName?: string;
    pickupAddress: string;
    description: string;
    photoDataUrl: string;
  }): CropListing | null {
    const data = loadDatabase();
    const farmer = data.customers.find((c) => c.id === params.farmerId);
    if (!farmer) return null;

    const now = new Date().toISOString();
    const newListing: CropListing = {
      id: `CRP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      farmerId: farmer.id,
      farmerName: farmer.fullName,
      farmerMobile: farmer.mobile,
      village: farmer.village,
      district: farmer.district,
      state: farmer.state,
      cropName: params.cropName.trim(),
      variety: params.variety.trim() || 'Standard Harvest',
      harvestStage: params.harvestStage,
      quantityQuintals: Number(params.quantityQuintals),
      moisturePercent:
        params.moisturePercent !== undefined && !isNaN(Number(params.moisturePercent))
          ? Number(params.moisturePercent)
          : undefined,
      grade: params.grade || 'A',
      askingPricePerQuintal: Number(params.askingPricePerQuintal),
      govtMspReference: params.govtMspReference ? Number(params.govtMspReference) : undefined,
      saleChannel: params.saleChannel || 'both',
      preferredGovtMillName: params.preferredGovtMillName?.trim() || undefined,
      pickupAddress: params.pickupAddress.trim() || farmer.fullAddress,
      description: params.description.trim(),
      photoDataUrl: params.photoDataUrl,
      verificationStatus: 'pending',
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };

    if (!Array.isArray(data.cropListings)) data.cropListings = [];
    data.cropListings.unshift(newListing);
    saveDatabase(data);
    return newListing;
  },

  setCropListingVerification(
    listingId: string,
    status: CropVerificationStatus,
    note?: string
  ): CropListing | null {
    const data = loadDatabase();
    const idx = (data.cropListings || []).findIndex((c) => c.id === listingId);
    if (idx === -1) return null;

    const now = new Date().toISOString();
    data.cropListings[idx].verificationStatus = status;
    data.cropListings[idx].verificationNote = note?.trim() || data.cropListings[idx].verificationNote;
    data.cropListings[idx].verifiedAt = status === 'verified' ? now : undefined;
    data.cropListings[idx].updatedAt = now;
    saveDatabase(data);
    return data.cropListings[idx];
  },

  updateCropListingStatus(
    farmerId: string,
    listingId: string,
    status: 'open' | 'sold' | 'withdrawn'
  ): CropListing | null {
    const data = loadDatabase();
    const idx = (data.cropListings || []).findIndex(
      (c) => c.id === listingId && c.farmerId === farmerId
    );
    if (idx === -1) return null;
    data.cropListings[idx].status = status;
    data.cropListings[idx].updatedAt = new Date().toISOString();
    saveDatabase(data);
    return data.cropListings[idx];
  },

  getAllCropBuyers(): CropBuyer[] {
    const data = loadDatabase();
    return (data.cropBuyers || []).map(sanitizeBuyer);
  },

  getCropBuyerById(buyerId: string): CropBuyer | undefined {
    const data = loadDatabase();
    const found = (data.cropBuyers || []).find((b) => b.id === buyerId);
    return found ? sanitizeBuyer(found) : undefined;
  },

  registerCropBuyer(payload: {
    fullName: string;
    businessName: string;
    buyerType: CropBuyer['buyerType'];
    email: string;
    mobile: string;
    district: string;
    state: string;
    licenseRef?: string;
    password: string;
  }): { success: boolean; buyer?: CropBuyer; message?: string } {
    const data = loadDatabase();
    if (!Array.isArray(data.cropBuyers)) data.cropBuyers = [];

    const cleanEmail = payload.email.trim().toLowerCase();
    const cleanMobile = payload.mobile.replace(/\D/g, '');

    if (
      data.cropBuyers.some(
        (b) => b.email.toLowerCase() === cleanEmail || b.mobile === cleanMobile
      )
    ) {
      return {
        success: false,
        message: 'A Buyer account with this email or mobile number already exists.',
      };
    }

    const newBuyer: StoredCropBuyer = {
      id: `BUY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      fullName: payload.fullName.trim(),
      businessName: payload.businessName.trim(),
      buyerType: payload.buyerType || 'Mandi Trader',
      email: cleanEmail,
      mobile: cleanMobile,
      district: payload.district.trim(),
      state: payload.state.trim() || 'Bihar',
      licenseRef: (payload.licenseRef || '').trim().toUpperCase(),
      verificationStatus: 'pending',
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(payload.password.trim()),
    };

    data.cropBuyers.unshift(newBuyer);
    saveDatabase(data);
    return { success: true, buyer: sanitizeBuyer(newBuyer) };
  },

  verifyBuyerCredentials(
    email: string,
    password: string
  ):
    | { status: 'not_found' | 'invalid_password' }
    | { status: CropVerificationStatus; buyer: CropBuyer } {
    const data = loadDatabase();
    const cleanEmail = (email || '').trim().toLowerCase();
    const buyer = (data.cropBuyers || []).find((b) => b.email.toLowerCase() === cleanEmail);
    if (!buyer) return { status: 'not_found' };
    if (!verifyPasswordHash(password, buyer.passwordHash)) {
      return { status: 'invalid_password' };
    }
    return { status: buyer.verificationStatus, buyer: sanitizeBuyer(buyer) };
  },

  setCropBuyerVerification(
    buyerId: string,
    status: CropVerificationStatus,
    note?: string
  ): CropBuyer | null {
    const data = loadDatabase();
    const idx = (data.cropBuyers || []).findIndex((b) => b.id === buyerId);
    if (idx === -1) return null;

    data.cropBuyers[idx].verificationStatus = status;
    data.cropBuyers[idx].verificationNote = note?.trim() || data.cropBuyers[idx].verificationNote;
    data.cropBuyers[idx].verifiedAt = status === 'verified' ? new Date().toISOString() : undefined;
    saveDatabase(data);
    return sanitizeBuyer(data.cropBuyers[idx]);
  },

  createCropInquiry(params: {
    buyerId: string;
    cropListingId: string;
    channel: 'direct_buyer' | 'govt_mill';
    offeredPricePerQuintal: number;
    quantityQuintals: number;
    pickupDate: string;
    message: string;
  }): { success: boolean; inquiry?: CropPurchaseInquiry; message?: string } {
    const data = loadDatabase();
    const buyer = (data.cropBuyers || []).find((b) => b.id === params.buyerId);
    const crop = (data.cropListings || []).find((c) => c.id === params.cropListingId);
    if (!buyer || buyer.verificationStatus !== 'verified') {
      return { success: false, message: 'Verified buyer account required.' };
    }
    if (!crop || crop.verificationStatus !== 'verified' || crop.status !== 'open') {
      return { success: false, message: 'Verified open crop listing not found.' };
    }

    const qty = Math.min(crop.quantityQuintals, Math.max(1, Number(params.quantityQuintals) || crop.quantityQuintals));
    const price = Number(params.offeredPricePerQuintal) || crop.askingPricePerQuintal;
    const now = new Date().toISOString();

    const inquiry: CropPurchaseInquiry = {
      id: `INQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      cropListingId: crop.id,
      cropName: `${crop.cropName} (${crop.variety})`,
      farmerId: crop.farmerId,
      farmerName: crop.farmerName,
      farmerMobile: crop.farmerMobile,
      buyerId: buyer.id,
      buyerName: buyer.fullName,
      buyerBusinessName: buyer.businessName,
      buyerMobile: buyer.mobile,
      buyerDistrict: buyer.district,
      channel: params.channel || 'direct_buyer',
      offeredPricePerQuintal: price,
      quantityQuintals: qty,
      totalOfferAmount: Math.round(qty * price),
      pickupDate: params.pickupDate,
      message: params.message.trim() || 'Interested in buying your verified crop lot.',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    if (!Array.isArray(data.cropInquiries)) data.cropInquiries = [];
    data.cropInquiries.unshift(inquiry);
    saveDatabase(data);
    return { success: true, inquiry };
  },

  getInquiriesForFarmer(farmerId: string): CropPurchaseInquiry[] {
    const data = loadDatabase();
    return (data.cropInquiries || []).filter((i) => i.farmerId === farmerId);
  },

  getInquiriesForBuyer(buyerId: string): CropPurchaseInquiry[] {
    const data = loadDatabase();
    return (data.cropInquiries || []).filter((i) => i.buyerId === buyerId);
  },

  getAllCropInquiries(): CropPurchaseInquiry[] {
    const data = loadDatabase();
    return data.cropInquiries || [];
  },

  respondToCropInquiry(
    farmerId: string,
    inquiryId: string,
    decision: 'accepted' | 'declined'
  ): { success: boolean; inquiry?: CropPurchaseInquiry; crop?: CropListing; message?: string } {
    const data = loadDatabase();
    const idx = (data.cropInquiries || []).findIndex(
      (i) => i.id === inquiryId && i.farmerId === farmerId
    );
    if (idx === -1) {
      return { success: false, message: 'Purchase inquiry not found' };
    }

    const now = new Date().toISOString();
    data.cropInquiries[idx].status = decision;
    data.cropInquiries[idx].updatedAt = now;

    let updatedCrop: CropListing | undefined;
    if (decision === 'accepted') {
      const cIdx = (data.cropListings || []).findIndex(
        (c) => c.id === data.cropInquiries[idx].cropListingId
      );
      if (cIdx !== -1) {
        data.cropListings[cIdx].status = 'sold';
        data.cropListings[cIdx].soldToBuyerName = data.cropInquiries[idx].buyerBusinessName;
        data.cropListings[cIdx].updatedAt = now;
        updatedCrop = data.cropListings[cIdx];
      }
    }

    saveDatabase(data);
    return { success: true, inquiry: data.cropInquiries[idx], crop: updatedCrop };
  },

  // --- CLOUD SYNC SNAPSHOT EXPORT & RESTORE (PARTNERS, OPERATORS, MACHINES) ---
  exportFleetSnapshot(partnerIdFilter?: string): {
    partners: PartnerOwner[];
    operators: PartnerOperator[];
    partnerMachines: PartnerMachineListing[];
    credentials: Array<{
      id: string;
      entityType: 'partner' | 'operator';
      entityId: string;
      email: string;
      passwordHash: string;
    }>;
  } {
    const data = loadDatabase();
    const rawPartners = (data.partners || []).filter(
      (p) => !partnerIdFilter || p.id === partnerIdFilter
    );
    const partnerIds = new Set(rawPartners.map((p) => p.id));

    const rawOperators = (data.operators || []).filter(
      (o) => !partnerIdFilter || partnerIds.has(o.partnerId)
    );
    const rawMachines = (data.partnerMachines || []).filter(
      (m) => !partnerIdFilter || partnerIds.has(m.partnerId)
    );

    const credentials: Array<{
      id: string;
      entityType: 'partner' | 'operator';
      entityId: string;
      email: string;
      passwordHash: string;
    }> = [];

    for (const p of rawPartners) {
      if (p.passwordHash) {
        credentials.push({
          id: p.id,
          entityType: 'partner',
          entityId: p.id,
          email: p.email,
          passwordHash: p.passwordHash,
        });
      }
    }
    for (const op of rawOperators) {
      if (op.passwordHash) {
        credentials.push({
          id: op.id,
          entityType: 'operator',
          entityId: op.id,
          email: op.email,
          passwordHash: op.passwordHash,
        });
      }
    }

    return {
      partners: rawPartners.map(sanitizePartner),
      operators: rawOperators.map(sanitizeOperator),
      partnerMachines: rawMachines,
      credentials,
    };
  },

  restoreFleetSnapshot(payload: {
    partners?: Array<Partial<PartnerOwner> & { id: string; email: string }>;
    operators?: Array<Partial<PartnerOperator> & { id: string; partnerId: string; email: string }>;
    partnerMachines?: Array<Partial<PartnerMachineListing> & { id: string; partnerId: string }>;
    credentials?: Array<{
      entityType: 'partner' | 'operator';
      entityId: string;
      email?: string;
      passwordHash: string;
    }>;
  }): {
    restoredPartners: number;
    restoredOperators: number;
    restoredMachines: number;
  } {
    const data = loadDatabase();
    if (!Array.isArray(data.partners)) data.partners = [];
    if (!Array.isArray(data.operators)) data.operators = [];
    if (!Array.isArray(data.partnerMachines)) data.partnerMachines = [];

    const credHashMap = new Map<string, string>();
    for (const c of payload.credentials || []) {
      if (
        c &&
        (c.entityType === 'partner' || c.entityType === 'operator') &&
        typeof c.entityId === 'string' &&
        typeof c.passwordHash === 'string' &&
        c.passwordHash.includes(':')
      ) {
        credHashMap.set(`${c.entityType}:${c.entityId}`, c.passwordHash);
      }
    }

    let restoredPartners = 0;
    for (const incomingPartner of payload.partners || []) {
      if (!incomingPartner?.id || !incomingPartner?.email) continue;
      const cleanEmail = String(incomingPartner.email).trim().toLowerCase();
      const restoredHash = credHashMap.get(`partner:${incomingPartner.id}`);
      const existingIdx = data.partners.findIndex(
        (p) => p.id === incomingPartner.id || p.email.toLowerCase() === cleanEmail
      );

      if (existingIdx === -1) {
        const createdPartner: StoredPartner = {
          id: String(incomingPartner.id),
          fullName: String(incomingPartner.fullName || 'Partner Owner'),
          businessName: String(incomingPartner.businessName || 'KrishNova Fleet'),
          email: cleanEmail,
          mobile: String(incomingPartner.mobile || '').replace(/\D/g, ''),
          village: String(incomingPartner.village || ''),
          district: String(incomingPartner.district || ''),
          state: String(incomingPartner.state || 'Bihar'),
          fleetCountDeclared: Math.max(1, Number(incomingPartner.fleetCountDeclared) || 1),
          documentProofRef: String(incomingPartner.documentProofRef || ''),
          verificationStatus:
            incomingPartner.verificationStatus === 'verified' ||
            incomingPartner.verificationStatus === 'rejected'
              ? incomingPartner.verificationStatus
              : 'pending',
          verificationNote: incomingPartner.verificationNote,
          verifiedAt: incomingPartner.verifiedAt,
          isOnline: Boolean(incomingPartner.isOnline),
          dutyHistory: Array.isArray(incomingPartner.dutyHistory)
            ? incomingPartner.dutyHistory
            : [],
          createdAt: String(incomingPartner.createdAt || new Date().toISOString()),
          passwordHash: restoredHash || hashPassword(crypto.randomBytes(12).toString('hex')),
        };
        data.partners.unshift(createdPartner);
        restoredPartners++;
      } else if (restoredHash && !data.partners[existingIdx].passwordHash) {
        data.partners[existingIdx].passwordHash = restoredHash;
      }
    }

    let restoredOperators = 0;
    for (const incomingOp of payload.operators || []) {
      if (!incomingOp?.id || !incomingOp?.partnerId || !incomingOp?.email) continue;
      const cleanEmail = String(incomingOp.email).trim().toLowerCase();
      const restoredHash = credHashMap.get(`operator:${incomingOp.id}`);
      const existingIdx = data.operators.findIndex(
        (o) => o.id === incomingOp.id || o.email.toLowerCase() === cleanEmail
      );

      if (existingIdx === -1) {
        const createdOp: StoredOperator = {
          id: String(incomingOp.id),
          partnerId: String(incomingOp.partnerId),
          partnerBusinessName: String(incomingOp.partnerBusinessName || 'KrishNova Fleet'),
          name: String(incomingOp.name || 'Operator'),
          email: cleanEmail,
          phone: String(incomingOp.phone || '').replace(/\D/g, ''),
          assignedMachineId: incomingOp.assignedMachineId,
          assignedMachineTitle: incomingOp.assignedMachineTitle,
          assignedRegNumber: incomingOp.assignedRegNumber,
          isOnline: Boolean(incomingOp.isOnline),
          acceptedCount: Math.max(0, Number(incomingOp.acceptedCount) || 0),
          rejectedCount: Math.max(0, Number(incomingOp.rejectedCount) || 0),
          orderHistory: Array.isArray(incomingOp.orderHistory) ? incomingOp.orderHistory : [],
          active: incomingOp.active !== undefined ? Boolean(incomingOp.active) : true,
          createdAt: String(incomingOp.createdAt || new Date().toISOString()),
          passwordHash: restoredHash || hashPassword(crypto.randomBytes(12).toString('hex')),
        };
        data.operators.unshift(createdOp);
        restoredOperators++;
      } else if (restoredHash && !data.operators[existingIdx].passwordHash) {
        data.operators[existingIdx].passwordHash = restoredHash;
      }
    }

    let restoredMachines = 0;
    for (const incomingMachine of payload.partnerMachines || []) {
      if (!incomingMachine?.id || !incomingMachine?.partnerId || !incomingMachine?.machineTitle) {
        continue;
      }
      const existingIdx = data.partnerMachines.findIndex((m) => m.id === incomingMachine.id);
      if (existingIdx === -1) {
        const createdMachine: PartnerMachineListing = {
          id: String(incomingMachine.id),
          partnerId: String(incomingMachine.partnerId),
          partnerName: String(incomingMachine.partnerName || 'KrishNova Fleet'),
          machineTitle: String(incomingMachine.machineTitle),
          serviceCategory: String(incomingMachine.serviceCategory || 'Tractor Plowing'),
          brandModel: String(incomingMachine.brandModel || incomingMachine.machineTitle),
          regNumber: String(incomingMachine.regNumber || ''),
          fuelType:
            incomingMachine.fuelType === 'Electric' ||
            incomingMachine.fuelType === 'Hybrid' ||
            incomingMachine.fuelType === 'Tractor PTO'
              ? incomingMachine.fuelType
              : 'Diesel',
          fuelIncluded: Boolean(incomingMachine.fuelIncluded),
          operatorIncluded: Boolean(incomingMachine.operatorIncluded),
          unit: String(incomingMachine.unit || 'katha'),
          baseRatePerUnit: Math.max(1, Number(incomingMachine.baseRatePerUnit) || 100),
          minOrderUnits: Math.max(1, Number(incomingMachine.minOrderUnits) || 1),
          serviceRadiusKm: Math.max(1, Number(incomingMachine.serviceRadiusKm) || 15),
          description: String(incomingMachine.description || ''),
          photoDataUrl: incomingMachine.photoDataUrl,
          locationLabel: incomingMachine.locationLabel,
          machineLat: incomingMachine.machineLat,
          machineLng: incomingMachine.machineLng,
          components: [],
          isOnline: Boolean(incomingMachine.isOnline),
          createdAt: String(incomingMachine.createdAt || new Date().toISOString()),
          updatedAt: String(incomingMachine.updatedAt || new Date().toISOString()),
        };
        data.partnerMachines.unshift(createdMachine);
        restoredMachines++;
      }
    }

    if (restoredPartners > 0 || restoredOperators > 0 || restoredMachines > 0 || credHashMap.size > 0) {
      saveDatabase(data);
    }

    return {
      restoredPartners,
      restoredOperators,
      restoredMachines,
    };
  },

  getSupportContact(): SupportContact {
    const data = loadDatabase();
    return {
      ...DEFAULT_SUPPORT_CONTACT,
      ...(data.supportContact || {}),
    };
  },

  updateSupportContact(updates: Omit<SupportContact, 'updatedAt'>): SupportContact {
    const data = loadDatabase();
    const updated: SupportContact = {
      name: updates.name.trim(),
      nameHindi: updates.nameHindi.trim() || updates.name.trim(),
      mobile: updates.mobile.replace(/\D/g, ''),
      whatsappNumber: updates.whatsappNumber.replace(/\D/g, ''),
      email: updates.email.trim().toLowerCase(),
      updatedAt: new Date().toISOString(),
    };
    data.supportContact = updated;
    saveDatabase(data);
    return updated;
  },
};



