import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { db } from './db.ts';
import { INITIAL_SERVICES, INITIAL_GOVT_MSP_RATES } from '../src/data/initialData.ts';
import { MembershipTier, BookingTrackingPhase } from '../src/types.ts';
import {
  runKisanAssistantTurn,
  runKisanAssistantStreamTurn,
  resetKisanConversation,
} from './aiAssistant.ts';
import { broadcastBookingTracking } from './trackingWs.ts';

export const apiRouter = Router();

// --- SERVICES CATALOG & CUSTOM PRICING ---
apiRouter.get('/services', (_req, res) => {
  const services = db.getAllServices();
  res.json({ success: true, services });
});

apiRouter.get('/partner-machines/public', (_req, res) => {
  const machines = db.getPublicVerifiedPartnerMachines();
  res.json({ success: true, machines });
});

function sanitizeBillingUnit(raw: unknown, fallback = 'acres'): string {
  const cleaned = typeof raw === 'string' ? raw.trim().slice(0, 32) : '';
  return cleaned || fallback;
}

apiRouter.post('/services', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({
      success: false,
      message: 'Only owner/admin can add machinery services.',
    });
  }

  const { title, titleHindi, description, descriptionHindi, unit, unitHindi, ratePerUnit, featuredEquipments, imageUrl } = req.body;
  if (!title || !unit || !ratePerUnit) {
    return res.status(400).json({ success: false, message: 'Title, unit, and ratePerUnit are required' });
  }
  const cleanUnit = sanitizeBillingUnit(unit, 'acres');
  const newService = db.addService({
    title: String(title).trim(),
    titleHindi: String(titleHindi || title).trim(),
    description: description ? String(description).trim() : `Professional ${title} service by KhetMitra fleet`,
    descriptionHindi: descriptionHindi ? String(descriptionHindi).trim() : `${title} कृषि सेवा`,
    unit: cleanUnit,
    unitHindi: unitHindi ? String(unitHindi).trim() : cleanUnit,
    ratePerUnit: Number(ratePerUnit),
    imageUrl: typeof imageUrl === 'string' && imageUrl.startsWith('data:image/') ? imageUrl : undefined,
    featuredEquipments: Array.isArray(featuredEquipments) ? featuredEquipments : ['High-power Tractor & Implements'],
  });
  res.status(201).json({ success: true, service: newService });
});

apiRouter.put('/services/:id/price', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({
      success: false,
      message: 'Only owner/admin can update service rates.',
    });
  }

  const { ratePerUnit } = req.body;
  if (!ratePerUnit || isNaN(Number(ratePerUnit))) {
    return res.status(400).json({ success: false, message: 'Valid ratePerUnit number is required' });
  }
  const updated = db.updateServicePrice(req.params.id, Number(ratePerUnit));
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Service not found' });
  }
  res.json({ success: true, service: updated });
});

// --- REAL SMS GATEWAY DISPATCHER (Fast2SMS or Twilio when configured) ---
async function dispatchRealSmsOtp(cleanMobile: string, otp: string): Promise<'sms' | 'in-app'> {
  const fast2smsKey = process.env.FAST2SMS_API_KEY;
  if (fast2smsKey) {
    try {
      const response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2smsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'otp',
          variables_values: otp,
          numbers: cleanMobile,
        }),
      });
      if (response.ok) return 'sms';
    } catch (err) {
      console.error('Fast2SMS delivery error:', err);
    }
  }

  const twSid = process.env.TWILIO_ACCOUNT_SID;
  const twToken = process.env.TWILIO_AUTH_TOKEN;
  const twFrom = process.env.TWILIO_FROM_NUMBER;
  if (twSid && twToken && twFrom) {
    try {
      const params = new URLSearchParams({
        To: `+91${cleanMobile}`,
        From: twFrom,
        Body: `Your KhetMitra login verification code is ${otp}. Valid for 5 minutes.`,
      });
      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${twSid}:${twToken}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        }
      );
      if (response.ok) return 'sms';
    } catch (err) {
      console.error('Twilio SMS delivery error:', err);
    }
  }

  return 'in-app';
}

function isValidIndianMobile(mobile: string): boolean {
  const digits = mobile.replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(digits)) return false;
  if (/^(\d)\1{9}$/.test(digits)) return false;
  return true;
}

function extractBearerToken(reqHeader?: string): string {
  if (!reqHeader || !reqHeader.startsWith('Bearer ')) return '';
  return reqHeader.slice(7).trim();
}

// --- AUTH: OTP FIRST, THEN REGISTRATION ---
apiRouter.post('/auth/login', (req, res) => {
  const { mobile, password } = req.body;
  if (!mobile || !password) {
    return res.status(400).json({ success: false, message: 'Mobile number and password are required' });
  }

  const cleanMobile = String(mobile).replace(/\D/g, '');
  if (!isValidIndianMobile(cleanMobile)) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a valid 10-digit Indian mobile number starting with 6-9',
    });
  }

  const existing = db.getCustomerByMobile(cleanMobile);
  if (!existing) {
    return res.status(404).json({
      success: false,
      message: 'No farmer account found with this mobile number. Please register first.',
    });
  }

  const verifiedCustomer = db.verifyCustomerPassword(cleanMobile, String(password));
  if (!verifiedCustomer) {
    return res.status(401).json({
      success: false,
      message: existing.hasPassword
        ? 'Incorrect mobile number or password'
        : 'Password not set on this account. Please sign in with OTP or reset your password.',
    });
  }

  const sessionToken = db.createSession({ role: 'customer', customerId: verifiedCustomer.id });
  return res.json({
    success: true,
    customer: verifiedCustomer,
    sessionToken,
  });
});

apiRouter.post('/auth/send-otp', async (req, res) => {
  const { mobile } = req.body;
  if (!mobile || typeof mobile !== 'string') {
    return res.status(400).json({ success: false, message: 'Mobile number is required' });
  }

  const cleanMobile = mobile.replace(/\D/g, '');
  if (!isValidIndianMobile(cleanMobile)) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a genuine 10-digit Indian mobile number starting with 6-9',
    });
  }

  const cooldownRemaining = db.getOtpCooldownRemaining(cleanMobile);
  if (cooldownRemaining > 0) {
    return res.status(429).json({
      success: false,
      retryAfterSeconds: cooldownRemaining,
      message: `Please wait ${cooldownRemaining}s before requesting a new OTP`,
    });
  }

  const otp = db.createOtp(cleanMobile);
  const existingCustomer = db.getCustomerByMobile(cleanMobile);
  const deliveryChannel = await dispatchRealSmsOtp(cleanMobile, otp);

  return res.json({
    success: true,
    deliveryChannel,
    expiresInSeconds: 300,
    message:
      deliveryChannel === 'sms'
        ? `6-digit OTP sent via SMS to +91 ${cleanMobile}`
        : `6-digit OTP generated for +91 ${cleanMobile}`,
    ...(deliveryChannel === 'in-app' ? { otp } : {}),
    isRegistered: !!existingCustomer,
  });
});

apiRouter.post('/auth/verify-otp', (req, res) => {
  const { mobile, otp } = req.body;
  if (!mobile || !otp) {
    return res.status(400).json({ success: false, message: 'Mobile and 6-digit OTP are required' });
  }

  const cleanMobile = String(mobile).replace(/\D/g, '');
  const cleanOtp = String(otp).replace(/\D/g, '');
  if (!isValidIndianMobile(cleanMobile) || !/^\d{6}$/.test(cleanOtp)) {
    return res.status(400).json({ success: false, message: 'Valid mobile number and 6-digit OTP required' });
  }

  const result = db.verifyOtp(cleanMobile, cleanOtp);
  if (!result.valid) {
    const errorMsg =
      result.reason === 'expired'
        ? 'OTP has expired. Please request a new code.'
        : result.reason === 'locked'
        ? 'Too many incorrect attempts. Please request a fresh OTP.'
        : result.reason === 'not_found'
        ? 'No active OTP found for this number. Please request a code.'
        : `Incorrect OTP code. ${result.remainingAttempts ?? 0} attempt(s) remaining.`;
    return res.status(401).json({ success: false, message: errorMsg });
  }

  const customer = db.getCustomerByMobile(cleanMobile);
  if (customer) {
    const sessionToken = db.createSession({ role: 'customer', customerId: customer.id });
    const bookings = db.getAllBookings().filter((b) => b.customerId === customer.id);
    return res.json({
      success: true,
      message: 'OTP verified successfully',
      exists: true,
      customer,
      bookings,
      sessionToken,
    });
  }

  const verificationToken = db.createVerificationToken(cleanMobile);
  return res.json({
    success: true,
    message: 'Mobile verified. Complete your profile to register.',
    exists: false,
    customer: null,
    verificationToken,
  });
});

apiRouter.post('/auth/reset-password', (req, res) => {
  const { mobile, otp, newPassword } = req.body;
  const cleanMobile = String(mobile || '').replace(/\D/g, '');
  const cleanOtp = String(otp || '').replace(/\D/g, '');

  if (!isValidIndianMobile(cleanMobile) || !/^\d{6}$/.test(cleanOtp)) {
    return res.status(400).json({ success: false, message: 'Valid mobile number and 6-digit OTP required' });
  }
  if (!newPassword || String(newPassword).trim().length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
  }

  const customer = db.getCustomerByMobile(cleanMobile);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'No account found with this mobile number' });
  }

  const result = db.verifyOtp(cleanMobile, cleanOtp);
  if (!result.valid) {
    return res.status(401).json({
      success: false,
      message: result.reason === 'expired' ? 'OTP expired' : 'Invalid OTP code',
    });
  }

  db.updateCustomerPassword(customer.id, String(newPassword).trim());
  const sessionToken = db.createSession({ role: 'customer', customerId: customer.id });
  const updatedCustomer = db.getCustomerById(customer.id);

  return res.json({
    success: true,
    message: 'Password updated and signed in successfully',
    customer: updatedCustomer,
    sessionToken,
  });
});

apiRouter.post('/auth/register', (req, res) => {
  const {
    fullName,
    mobile,
    village,
    fullAddress,
    district,
    state,
    password,
    verificationToken,
    profilePhotoDataUrl,
  } = req.body;

  if (!fullName || !mobile || !village || !fullAddress || !district || !state) {
    return res.status(400).json({
      success: false,
      message: 'All fields (Full Name, Mobile, Village, Full Address, District, State) are required',
    });
  }

  const cleanMobile = String(mobile).replace(/\D/g, '');
  if (!isValidIndianMobile(cleanMobile)) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a genuine 10-digit mobile number starting with 6-9',
    });
  }

  const existing = db.getCustomerByMobile(cleanMobile);
  if (existing) {
    return res.status(409).json({
      success: false,
      message: 'This mobile number is already registered. Please sign in.',
    });
  }

  if (!verificationToken || !db.consumeVerificationToken(cleanMobile, String(verificationToken))) {
    return res.status(401).json({
      success: false,
      message: 'Please verify your mobile number via OTP first before registering.',
    });
  }

  const cleanPassword = password ? String(password).trim() : '';
  const cleanPhoto =
    typeof profilePhotoDataUrl === 'string' &&
    (profilePhotoDataUrl.startsWith('data:image/') || profilePhotoDataUrl.startsWith('https://'))
      ? profilePhotoDataUrl.trim()
      : undefined;

  const newCustomer = db.registerCustomer({
    fullName,
    mobile: cleanMobile,
    village,
    fullAddress,
    district,
    state,
    password: cleanPassword.length >= 6 ? cleanPassword : undefined,
    profilePhotoDataUrl: cleanPhoto,
  });

  const sessionToken = db.createSession({ role: 'customer', customerId: newCustomer.id });

  return res.status(201).json({
    success: true,
    message: 'Farmer registered successfully',
    customer: newCustomer,
    sessionToken,
  });
});

// Admin login
apiRouter.post('/auth/admin-login', (req, res) => {
  const { email, password } = req.body;
  const adminUser = db.verifyAdminCredentials(email, password);
  if (adminUser) {
    const sessionToken = db.createSession({ role: 'admin', email: adminUser.email });
    return res.json({
      success: true,
      role: 'admin',
      sessionToken,
      user: {
        name: adminUser.name,
        email: adminUser.email,
        role: 'Admin',
      },
    });
  }

  return res.status(401).json({
    success: false,
    message: 'Invalid Admin Email or Password.',
  });
});

// Authenticated Admin-only pending OTP desk & SMS gateway status
apiRouter.get('/admin/pending-otps', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Admin authentication required' });
  }

  const smsConfigured = Boolean(
    process.env.FAST2SMS_API_KEY ||
      (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER)
  );

  return res.json({
    success: true,
    smsConfigured,
    pendingOtps: db.getActiveOtpsForAdmin(),
  });
});

apiRouter.get('/auth/session', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Session invalid or expired' });
  }

  if (session.role === 'admin') {
    const adminInfo = db.getAdminInfo();
    return res.json({
      success: true,
      role: 'admin',
      user: adminInfo,
    });
  }

  if (session.role === 'customer' && session.customerId) {
    const customer = db.getCustomerById(session.customerId);
    if (!customer) {
      db.deleteSession(token);
      return res.status(401).json({ success: false, message: 'Account not found' });
    }
    return res.json({
      success: true,
      role: 'customer',
      customer,
    });
  }

  if (session.role === 'partner' && session.partnerId) {
    const partner = db.getPartnerById(session.partnerId);
    if (!partner || partner.verificationStatus !== 'verified') {
      db.deleteSession(token);
      return res.status(401).json({ success: false, message: 'Partner account not verified' });
    }
    return res.json({
      success: true,
      role: 'partner',
      partner,
    });
  }

  if (session.role === 'operator' && session.operatorId) {
    const operator = db.getOperatorById(session.operatorId);
    if (!operator || !operator.active) {
      db.deleteSession(token);
      return res.status(401).json({ success: false, message: 'Operator account inactive' });
    }
    return res.json({
      success: true,
      role: 'operator',
      operator,
    });
  }

  if (session.role === 'buyer' && session.buyerId) {
    const buyer = db.getCropBuyerById(session.buyerId);
    if (!buyer || buyer.verificationStatus !== 'verified') {
      db.deleteSession(token);
      return res.status(401).json({ success: false, message: 'Buyer account not verified' });
    }
    return res.json({
      success: true,
      role: 'buyer',
      buyer,
    });
  }

  return res.status(401).json({ success: false, message: 'Invalid session' });
});

apiRouter.post('/auth/logout', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (token) {
    db.deleteSession(token);
  }
  return res.json({ success: true, message: 'Logged out successfully' });
});

apiRouter.get('/admin/account', (_req, res) => {
  res.json({ success: true, admin: db.getAdminInfo() });
});

apiRouter.post('/admin/change-password', (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      success: false,
      message: 'Current password and new password are required',
    });
  }
  const result = db.changeAdminPassword(currentPassword, newPassword);
  if (!result.success) {
    return res.status(400).json(result);
  }
  return res.json(result);
});

// --- CUSTOMERS ---
apiRouter.get('/customers', (req, res) => {
  const { search, tier, district } = req.query;
  let customers = db.getAllCustomers();

  if (tier && typeof tier === 'string') {
    customers = customers.filter((c) => c.tier.toLowerCase() === tier.toLowerCase());
  }

  if (district && typeof district === 'string') {
    customers = customers.filter((c) =>
      c.district.toLowerCase().includes(district.toLowerCase())
    );
  }

  if (search && typeof search === 'string') {
    const q = search.toLowerCase();
    customers = customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        c.membershipId.toLowerCase().includes(q) ||
        c.village.toLowerCase().includes(q)
    );
  }

  res.json({ success: true, count: customers.length, customers });
});

apiRouter.get('/customers/lookup/:code', (req, res) => {
  const { code } = req.params;
  const customer = db.getCustomerByMembershipId(code) || db.getCustomerByMobile(code);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Membership card not found' });
  }
  return res.json({
    success: true,
    cardValid: !customer.cardAccessRevoked,
    customer,
  });
});

apiRouter.get('/customers/:id', (req, res) => {
  const customer = db.getCustomerById(req.params.id);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }
  return res.json({ success: true, customer });
});

apiRouter.put('/customers/:id', (req, res) => {
  const body = { ...(req.body || {}) };
  if (body.profilePhotoDataUrl !== undefined) {
    const rawPhoto = typeof body.profilePhotoDataUrl === 'string' ? body.profilePhotoDataUrl.trim() : '';
    if (rawPhoto === '') {
      body.profilePhotoDataUrl = undefined;
    } else if (!rawPhoto.startsWith('data:image/') && !rawPhoto.startsWith('https://')) {
      delete body.profilePhotoDataUrl;
    } else {
      body.profilePhotoDataUrl = rawPhoto;
    }
  }
  const updated = db.updateCustomer(req.params.id, body);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }
  return res.json({ success: true, customer: updated });
});

apiRouter.put('/admin/customers/:id/card-access', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({
      success: false,
      message: 'Only authorized Admin can update farmer card access.',
    });
  }

  const { revoked, reason } = req.body || {};
  if (typeof revoked !== 'boolean') {
    return res.status(400).json({
      success: false,
      message: 'Boolean revoked status is required.',
    });
  }

  const updated = db.setCustomerCardAccess(
    req.params.id,
    revoked,
    typeof reason === 'string' ? reason : undefined
  );
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }

  return res.json({ success: true, customer: updated });
});

// --- BOOKINGS ---
apiRouter.get('/bookings', (req, res) => {
  const { customerId, status } = req.query;
  let bookings = db.getAllBookings();

  if (customerId && typeof customerId === 'string') {
    bookings = bookings.filter((b) => b.customerId === customerId);
  }

  if (status && typeof status === 'string' && status !== 'all') {
    bookings = bookings.filter((b) => b.status.toLowerCase() === status.toLowerCase());
  }

  res.json({ success: true, count: bookings.length, bookings });
});

apiRouter.post('/bookings/bulk', (req, res) => {
  const {
    customerId,
    items,
    scheduledDate,
    scheduledSlot,
    fieldAddress,
    fieldLat,
    fieldLng,
    specialInstructions,
    couponCode,
  } = req.body;

  const customer = db.getCustomerById(customerId);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'Select at least one equipment service to book' });
  }

  if (!scheduledDate || !scheduledSlot || !fieldAddress) {
    return res.status(400).json({ success: false, message: 'Scheduled date, slot, and field location are required' });
  }

  const tiers = db.getAllTiers();
  const currentTierConfig = tiers.find((t) => t.id === customer.tier);
  const tierDiscountPercent = customer.cardAccessRevoked
    ? 0
    : currentTierConfig
    ? currentTierConfig.discountPercent
    : 5;
  const bookingGroupId = items.length > 1 ? `GRP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}` : undefined;

  const preparedItems: Array<{
    serviceType: string;
    qty: number;
    resolvedUnit: string;
    baseRate: number;
    estimatedCost: number;
    discountAmount: number;
    afterTierAmount: number;
    instructionText?: string;
  }> = [];

  for (const item of items) {
    const qty = Number(item.acresOrHours);
    if (!item.serviceType || isNaN(qty) || qty <= 0) {
      return res.status(400).json({ success: false, message: 'Each selected equipment must have valid units (> 0)' });
    }

    const dbService =
      db.getServiceById(item.serviceType) ||
      INITIAL_SERVICES.find((s) => s.id === item.serviceType);
    const customRateVal = item.customRate && Number(item.customRate) > 0 ? Number(item.customRate) : undefined;
    const baseRate = customRateVal || (dbService ? dbService.ratePerUnit : 1200);
    const estimatedCost = Math.round(baseRate * qty);
    const discountAmount = Math.round((estimatedCost * tierDiscountPercent) / 100);
    const afterTierAmount = estimatedCost - discountAmount;
    const resolvedUnit = sanitizeBillingUnit(item.unit, dbService?.unit || 'acres');

    const itemInstructionParts = [];
    if (specialInstructions) itemInstructionParts.push(String(specialInstructions).trim());
    if (customRateVal) itemInstructionParts.push(`Custom Rate: ₹${customRateVal}/${resolvedUnit}`);

    preparedItems.push({
      serviceType: item.serviceType,
      qty,
      resolvedUnit,
      baseRate,
      estimatedCost,
      discountAmount,
      afterTierAmount,
      instructionText: itemInstructionParts.length > 0 ? itemInstructionParts.join(' | ') : undefined,
    });
  }

  const totalAfterTier = preparedItems.reduce((sum, p) => sum + p.afterTierAmount, 0);
  let appliedCoupon:
    | {
        code: string;
        title: string;
        discountAmount: number;
        source: 'seasonal' | 'gift';
        giftId?: string;
      }
    | undefined;

  if (couponCode && String(couponCode).trim()) {
    const validation = db.validateCoupon({
      code: String(couponCode).trim(),
      customerId: customer.id,
      amountAfterTier: totalAfterTier,
    });
    if (!validation.valid || !validation.coupon) {
      return res.status(400).json({ success: false, message: validation.message });
    }
    appliedCoupon = {
      code: validation.coupon.code,
      title: validation.coupon.title,
      discountAmount: validation.coupon.discountAmount,
      source: validation.coupon.source,
      giftId: validation.coupon.giftId,
    };
  }

  const totalCouponDiscount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  let remainingCouponDiscount = totalCouponDiscount;

  const createdBookings = preparedItems.map((p, idx) => {
    let itemCouponShare = 0;
    if (totalCouponDiscount > 0 && totalAfterTier > 0) {
      if (idx === preparedItems.length - 1) {
        itemCouponShare = Math.min(remainingCouponDiscount, p.afterTierAmount);
      } else {
        itemCouponShare = Math.min(
          p.afterTierAmount,
          Math.round((p.afterTierAmount / totalAfterTier) * totalCouponDiscount)
        );
        itemCouponShare = Math.min(itemCouponShare, remainingCouponDiscount);
      }
      remainingCouponDiscount -= itemCouponShare;
    }

    return db.createBooking({
      customerId: customer.id,
      customerName: customer.fullName,
      customerMobile: customer.mobile,
      customerVillage: customer.village,
      customerDistrict: customer.district,
      customerState: customer.state,
      serviceType: p.serviceType,
      acresOrHours: p.qty,
      unit: p.resolvedUnit,
      scheduledDate,
      scheduledSlot,
      fieldAddress,
      ...(typeof fieldLat === 'number' && Number.isFinite(fieldLat) ? { fieldLat } : {}),
      ...(typeof fieldLng === 'number' && Number.isFinite(fieldLng) ? { fieldLng } : {}),
      specialInstructions: p.instructionText,
      baseRate: p.baseRate,
      estimatedCost: p.estimatedCost,
      tierDiscountPercent,
      discountAmount: p.discountAmount,
      ...(appliedCoupon
        ? {
            couponCode: appliedCoupon.code,
            couponTitle: appliedCoupon.title,
            couponDiscountAmount: itemCouponShare,
          }
        : {}),
      finalEstimatedAmount: Math.max(0, p.afterTierAmount - itemCouponShare),
      ...(bookingGroupId ? { bookingGroupId } : {}),
    });
  });

  if (appliedCoupon?.source === 'gift' && appliedCoupon.giftId) {
    db.redeemCustomerGift(customer.id, appliedCoupon.giftId);
  }

  const totalEstimatedAmount = createdBookings.reduce((sum, b) => sum + b.finalEstimatedAmount, 0);
  return res.status(201).json({
    success: true,
    count: createdBookings.length,
    bookingGroupId,
    couponCode: appliedCoupon?.code,
    couponDiscountAmount: totalCouponDiscount,
    totalEstimatedAmount,
    bookings: createdBookings,
  });
});

apiRouter.post('/bookings', (req, res) => {
  const {
    customerId,
    serviceType,
    acresOrHours,
    unit,
    scheduledDate,
    scheduledSlot,
    fieldAddress,
    fieldLat,
    fieldLng,
    specialInstructions,
    customRate,
    couponCode,
  } = req.body;

  const customer = db.getCustomerById(customerId);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }

  const dbService = db.getServiceById(serviceType) || INITIAL_SERVICES.find((s) => s.id === serviceType);
  const baseRate = (customRate && Number(customRate) > 0)
    ? Number(customRate)
    : (dbService ? dbService.ratePerUnit : 1200);
  const estimatedCost = Math.round(baseRate * Number(acresOrHours));

  // Get customer tier discount
  const tiers = db.getAllTiers();
  const currentTierConfig = tiers.find((t) => t.id === customer.tier);
  const tierDiscountPercent = currentTierConfig ? currentTierConfig.discountPercent : 5;
  const discountAmount = Math.round((estimatedCost * tierDiscountPercent) / 100);
  const afterTierAmount = estimatedCost - discountAmount;

  let couponDiscountAmount = 0;
  let couponTitle: string | undefined;
  let resolvedCouponCode: string | undefined;
  let giftIdToRedeem: string | undefined;

  if (couponCode && String(couponCode).trim()) {
    const validation = db.validateCoupon({
      code: String(couponCode).trim(),
      customerId: customer.id,
      amountAfterTier: afterTierAmount,
    });
    if (!validation.valid || !validation.coupon) {
      return res.status(400).json({ success: false, message: validation.message });
    }
    couponDiscountAmount = validation.coupon.discountAmount;
    couponTitle = validation.coupon.title;
    resolvedCouponCode = validation.coupon.code;
    if (validation.coupon.source === 'gift') {
      giftIdToRedeem = validation.coupon.giftId;
    }
  }

  const finalEstimatedAmount = Math.max(0, afterTierAmount - couponDiscountAmount);

  const newBooking = db.createBooking({
    customerId: customer.id,
    customerName: customer.fullName,
    customerMobile: customer.mobile,
    customerVillage: customer.village,
    customerDistrict: customer.district,
    customerState: customer.state,
    serviceType,
    acresOrHours: Number(acresOrHours),
    unit: sanitizeBillingUnit(unit, dbService?.unit || 'acres'),
    scheduledDate,
    scheduledSlot,
    fieldAddress,
    ...(typeof fieldLat === 'number' && Number.isFinite(fieldLat) ? { fieldLat } : {}),
    ...(typeof fieldLng === 'number' && Number.isFinite(fieldLng) ? { fieldLng } : {}),
    specialInstructions,
    baseRate,
    estimatedCost,
    tierDiscountPercent,
    discountAmount,
    ...(resolvedCouponCode
      ? {
          couponCode: resolvedCouponCode,
          couponTitle,
          couponDiscountAmount,
        }
      : {}),
    finalEstimatedAmount,
  });

  if (giftIdToRedeem) {
    db.redeemCustomerGift(customer.id, giftIdToRedeem);
  }

  return res.status(201).json({ success: true, booking: newBooking });
});

apiRouter.put('/bookings/:id/status', (req, res) => {
  const { status, assignedOperator } = req.body;
  const booking = db.updateBookingStatus(req.params.id, status, assignedOperator);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }
  broadcastBookingTracking(booking);
  return res.json({ success: true, booking });
});

// Live Tracking state & GPS updates (Server-Authoritative + WebSocket broadcast)
apiRouter.get('/bookings/:id/tracking', (req, res) => {
  const booking = db.getBookingById(req.params.id);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }
  return res.json({
    success: true,
    bookingId: booking.id,
    status: booking.status,
    assignedOperator: booking.assignedOperator,
    fieldLat: booking.fieldLat,
    fieldLng: booking.fieldLng,
    liveTracking: booking.liveTracking || null,
    updatedAt: booking.updatedAt,
  });
});

apiRouter.post('/bookings/:id/tracking', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  const booking = db.getBookingById(req.params.id);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const {
    trackingActive,
    phase,
    lat,
    lng,
    fieldLat,
    fieldLng,
    heading,
    speedKmh,
    accuracyMeters,
    etaMinutes,
    distanceKm,
  } = req.body || {};

  // Farmer can update only their farm field pin coordinates on their own booking
  if (session.role === 'customer') {
    if (session.customerId !== booking.customerId) {
      return res.status(403).json({ success: false, message: 'Not authorized for this booking' });
    }
    const updatedField = db.updateBookingLiveTracking(booking.id, {
      fieldLat: typeof fieldLat === 'number' ? fieldLat : undefined,
      fieldLng: typeof fieldLng === 'number' ? fieldLng : undefined,
    });
    if (updatedField) broadcastBookingTracking(updatedField);
    return res.json({
      success: true,
      booking: updatedField,
      liveTracking: updatedField?.liveTracking || null,
    });
  }

  if (session.role !== 'operator' && session.role !== 'partner' && session.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Fleet role authentication required' });
  }

  let actorName = 'KhetMitra Fleet';
  if (session.role === 'operator' && session.operatorId) {
    const op = db.getOperatorById(session.operatorId);
    if (op) actorName = op.name;
  } else if (session.role === 'partner' && session.partnerId) {
    const p = db.getPartnerById(session.partnerId);
    if (p) actorName = p.fullName;
  } else if (session.role === 'admin') {
    actorName = db.getAdminInfo().name;
  }

  const validPhases: BookingTrackingPhase[] = [
    'idle',
    'dispatched',
    'en_route',
    'arrived',
    'working',
    'completed',
  ];
  const resolvedPhase = validPhases.includes(phase) ? (phase as BookingTrackingPhase) : undefined;

  const updated = db.updateBookingLiveTracking(booking.id, {
    trackingActive: typeof trackingActive === 'boolean' ? trackingActive : undefined,
    phase: resolvedPhase,
    operatorLat: typeof lat === 'number' ? lat : undefined,
    operatorLng: typeof lng === 'number' ? lng : undefined,
    fieldLat: typeof fieldLat === 'number' ? fieldLat : undefined,
    fieldLng: typeof fieldLng === 'number' ? fieldLng : undefined,
    heading: typeof heading === 'number' ? heading : undefined,
    speedKmh: typeof speedKmh === 'number' ? speedKmh : undefined,
    accuracyMeters: typeof accuracyMeters === 'number' ? accuracyMeters : undefined,
    etaMinutes: typeof etaMinutes === 'number' ? etaMinutes : undefined,
    distanceKm: typeof distanceKm === 'number' ? distanceKm : undefined,
    sharedByName: actorName,
    sharedByRole: session.role,
  });

  if (updated) {
    broadcastBookingTracking(updated);
  }

  return res.json({
    success: true,
    booking: updated,
    liveTracking: updated?.liveTracking || null,
  });
});

// Verify service and automate membership upgrade
apiRouter.post('/bookings/:id/verify', (req, res) => {
  const { verifiedBy, actualWorkUnits, actualAmountCharged, technicianNotes, fuelUsedLiters } =
    req.body;

  const result = db.verifyBookingAndEvaluateTier(req.params.id, {
    verifiedBy,
    actualWorkUnits: Number(actualWorkUnits),
    actualAmountCharged: Number(actualAmountCharged),
    technicianNotes,
    fuelUsedLiters: fuelUsedLiters ? Number(fuelUsedLiters) : undefined,
  });

  if (!result) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  broadcastBookingTracking(result.booking);

  return res.json({
    success: true,
    message: result.upgraded
      ? `Booking verified! Customer upgraded to ${result.newTier} tier!`
      : 'Booking verified successfully.',
    ...result,
  });
});

// --- TIERS CONFIG ---
apiRouter.get('/tiers', (_req, res) => {
  res.json({ success: true, tiers: db.getAllTiers() });
});

apiRouter.put('/tiers/:id', (req, res) => {
  const updated = db.updateTierConfig(req.params.id as MembershipTier, req.body);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Tier not found' });
  }
  return res.json({ success: true, tier: updated });
});

// --- GIFTS & REWARDS ---
apiRouter.get('/gifts', (_req, res) => {
  res.json({ success: true, gifts: db.getAllGifts() });
});

apiRouter.post('/gifts', (req, res) => {
  const gift = db.createGift(req.body);
  res.status(201).json({ success: true, gift });
});

apiRouter.post('/customers/:customerId/redeem-gift', (req, res) => {
  const customer = db.getCustomerById(req.params.customerId);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Farmer not found' });
  }
  if (customer.cardAccessRevoked) {
    return res.status(403).json({
      success: false,
      message: 'Digital membership card access has been suspended by Admin.',
    });
  }
  const { giftId } = req.body;
  const redeemed = db.redeemCustomerGift(req.params.customerId, giftId);
  if (!redeemed) {
    return res.status(400).json({ success: false, message: 'Could not redeem gift voucher' });
  }
  return res.json({ success: true, message: 'Gift voucher redeemed successfully!' });
});

// --- COUPONS & SEASONAL OFFER CODES ---
apiRouter.get('/coupons', (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  if (includeInactive) {
    const token = extractBearerToken(req.headers.authorization);
    const session = db.getSession(token);
    if (!session || session.role !== 'admin') {
      return res.json({ success: true, coupons: db.getAllCoupons(false) });
    }
    return res.json({ success: true, coupons: db.getAllCoupons(true) });
  }
  return res.json({ success: true, coupons: db.getAllCoupons(false) });
});

apiRouter.post('/coupons/validate', (req, res) => {
  const { code, customerId, amountAfterTier } = req.body;
  const result = db.validateCoupon({
    code: String(code || ''),
    customerId: customerId ? String(customerId) : undefined,
    amountAfterTier: Number(amountAfterTier) || 0,
  });
  if (!result.valid) {
    return res.status(400).json({ success: false, ...result });
  }
  return res.json({ success: true, ...result });
});

apiRouter.post('/coupons', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Only owner/admin can create coupons.' });
  }

  const {
    code,
    title,
    titleHindi,
    description,
    descriptionHindi,
    discountType,
    discountValue,
    maxDiscount,
    minOrderAmount,
    isSeasonal,
    seasonLabel,
    seasonLabelHindi,
    validUntil,
  } = req.body;

  if (!code || !title || !discountValue || Number(discountValue) <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Coupon code, title, and positive discount value are required.',
    });
  }

  const coupon = db.addCoupon({
    code: String(code),
    title: String(title).trim(),
    titleHindi: String(titleHindi || title).trim(),
    description: String(description || title).trim(),
    descriptionHindi: String(descriptionHindi || titleHindi || title).trim(),
    discountType: discountType === 'flat' ? 'flat' : 'percent',
    discountValue: Number(discountValue),
    maxDiscount: maxDiscount ? Number(maxDiscount) : undefined,
    minOrderAmount: minOrderAmount ? Number(minOrderAmount) : undefined,
    isSeasonal: Boolean(isSeasonal),
    seasonLabel: seasonLabel ? String(seasonLabel).trim() : undefined,
    seasonLabelHindi: seasonLabelHindi ? String(seasonLabelHindi).trim() : undefined,
    validUntil: validUntil ? String(validUntil).trim() : undefined,
    active: true,
  });

  return res.status(201).json({ success: true, coupon });
});

apiRouter.put('/coupons/:id/toggle', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Only owner/admin can update coupons.' });
  }

  const updated = db.toggleCoupon(req.params.id);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Coupon not found' });
  }
  return res.json({ success: true, coupon: updated });
});

// --- STATS ---
apiRouter.get('/stats', (_req, res) => {
  res.json({ success: true, stats: db.getStats() });
});

// --- MAINTENANCE SCHEDULE & EQUIPMENT ENDPOINTS ---
apiRouter.get('/maintenance/equipment', (req, res) => {
  const customerId = req.query.customerId ? String(req.query.customerId) : undefined;
  const ownerType = req.query.ownerType ? (String(req.query.ownerType) as 'farmer' | 'fleet') : undefined;

  const equipment = db.getAllEquipment(customerId, ownerType);
  return res.json({ success: true, equipment });
});

apiRouter.get('/maintenance/equipment/:id', (req, res) => {
  const eq = db.getEquipmentById(req.params.id);
  if (!eq) {
    return res.status(404).json({ success: false, message: 'Equipment not found' });
  }
  return res.json({ success: true, equipment: eq });
});

apiRouter.post('/maintenance/equipment', (req, res) => {
  const {
    customerId,
    name,
    brand,
    model,
    regOrSerialNo,
    category,
    currentHours,
    nextServiceDueHours,
    notes,
  } = req.body;

  if (!name || !category) {
    return res.status(400).json({ success: false, message: 'Equipment name and category are required' });
  }

  const hours = Number(currentHours) || 0;
  const due = Number(nextServiceDueHours) || (hours + 250);

  const newEquipment = db.addEquipment({
    customerId: customerId || undefined,
    ownerType: customerId ? 'farmer' : 'fleet',
    name,
    brand: brand || 'Standard',
    model: model || name,
    regOrSerialNo: regOrSerialNo || `EQ-${Math.floor(1000 + Math.random() * 9000)}`,
    category,
    currentHours: hours,
    lastServiceDate: new Date().toISOString().split('T')[0],
    lastServiceHours: Math.max(0, hours - 100),
    nextServiceDueHours: due,
    nextMilestoneTitle: `${due}-Hour Scheduled Milestone Check`,
    nextMilestoneTitleHindi: `${due}-घंटे नियमित सर्विस माइलस्टोन`,
    serviceHistory: [],
    upcomingMilestones: [
      {
        id: `ms_${due}`,
        hours: due,
        title: `${due}-Hour Periodic Engine & Implement Check`,
        titleHindi: `${due} घंटे आवधिक इंजन व औजार जांच`,
        description: 'Standard periodic preventive service check-up based on operating hours.',
        descriptionHindi: 'ऑपरेटिंग मीटर के आधार पर नियमित निवारक सर्विस व फिल्टर जांच।',
        urgency: 'high',
        checklist: [
          { task: 'Engine oil & filter replacement', taskHindi: 'इंजन ऑयल व फिल्टर रिप्लेसमेंट' },
          { task: 'Diesel sedimenter & fuel filter flush', taskHindi: 'डीजल फिल्टर व कचरा छन्नी सफाई' },
          { task: 'Chassis grease points lubrication', taskHindi: 'चेसिस व जोड़ों पर ग्रीसिंग' },
        ],
      },
    ],
    notes,
  });

  return res.status(201).json({ success: true, equipment: newEquipment });
});

apiRouter.put('/maintenance/equipment/:id/hours', (req, res) => {
  const { currentHours } = req.body;
  if (currentHours === undefined || isNaN(Number(currentHours))) {
    return res.status(400).json({ success: false, message: 'Valid currentHours number is required' });
  }

  const updated = db.updateEquipmentHours(req.params.id, Number(currentHours));
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Equipment not found' });
  }
  return res.json({ success: true, equipment: updated });
});

apiRouter.post('/maintenance/equipment/:id/service', (req, res) => {
  const { date, hoursAtService, serviceType, serviceTypeHindi, cost, notes, technicianName } = req.body;

  if (!serviceType) {
    return res.status(400).json({ success: false, message: 'Service type is required' });
  }

  const updated = db.recordEquipmentService(req.params.id, {
    date: date || new Date().toISOString().split('T')[0],
    hoursAtService: Number(hoursAtService),
    serviceType,
    serviceTypeHindi,
    cost: cost ? Number(cost) : undefined,
    notes: notes || 'Periodic routine service completed successfully.',
    technicianName,
  });

  if (!updated) {
    return res.status(404).json({ success: false, message: 'Equipment not found' });
  }

  return res.json({
    success: true,
    message: 'Maintenance service logged successfully and next service milestone updated!',
    equipment: updated,
  });
});

apiRouter.post('/maintenance/request-mechanic', (req, res) => {
  const { customerId, equipmentId, preferredDate, issueDescription, address } = req.body;

  const customer = db.getCustomerById(customerId);
  const equipment = db.getEquipmentById(equipmentId);

  if (!customer || !equipment) {
    return res.status(404).json({ success: false, message: 'Customer or equipment not found' });
  }

  // Create a verified booking or service request
  const booking = db.createBooking({
    customerId: customer.id,
    customerName: customer.fullName,
    customerMobile: customer.mobile,
    customerVillage: customer.village,
    customerDistrict: customer.district,
    customerState: customer.state,
    serviceType: 'Tractor Plowing', // Reuses service framework
    acresOrHours: 1,
    unit: 'hours',
    scheduledDate: preferredDate || new Date().toISOString().split('T')[0],
    scheduledSlot: 'Morning (6 AM - 10 AM)',
    fieldAddress: address || customer.fullAddress,
    specialInstructions: `[MECHANIC VISIT] Equipment: ${equipment.name} (${equipment.regOrSerialNo}). Issue/Notes: ${issueDescription || 'Preventive milestone service and inspection requested.'}`,
    baseRate: 500,
    estimatedCost: 500,
    tierDiscountPercent: customer.tier === 'Platinum' ? 20 : customer.tier === 'Gold' ? 15 : customer.tier === 'Silver' ? 10 : 5,
    discountAmount: Math.round(500 * (customer.tier === 'Platinum' ? 0.2 : 0.1)),
    finalEstimatedAmount: 450,
  });

  return res.json({
    success: true,
    message: `Mechanic visit scheduled for ${equipment.name}. A certified KhetMitra agri-engineer will visit your farm.`,
    booking,
  });
});

// =====================================================================
// PARTNER APP (MACHINE OWNER PORTAL — REQUIRES KHETMITRA VERIFICATION)
// =====================================================================

// Admin: List all partner owner profiles for verification
apiRouter.get('/admin/partners', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Admin authentication required' });
  }
  return res.json({
    success: true,
    partners: db.getAllPartners(),
    allPartnerMachines: db.getAllPartnerMachines(),
  });
});

// Admin: Verify / Approve or Reject a partner owner profile
apiRouter.put('/admin/partners/:id/verify', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Admin authentication required' });
  }
  const { status, note } = req.body;
  if (status !== 'verified' && status !== 'rejected' && status !== 'pending') {
    return res.status(400).json({ success: false, message: 'Invalid verification status' });
  }
  const updated = db.setPartnerVerification(req.params.id, status, note);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Partner owner profile not found' });
  }
  return res.json({ success: true, partner: updated });
});

// Partner Owner Registration (starts Pending KhetMitra verification)
apiRouter.post('/partner/register', (req, res) => {
  const {
    fullName,
    businessName,
    email,
    mobile,
    village,
    district,
    state,
    fleetCountDeclared,
    documentProofRef,
    password,
  } = req.body;

  if (!fullName || !businessName || !email || !mobile || !village || !district || !password) {
    return res.status(400).json({
      success: false,
      message: 'All owner profile fields and password are required.',
    });
  }

  const cleanMobile = String(mobile).replace(/\D/g, '');
  if (!isValidIndianMobile(cleanMobile)) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a valid 10-digit Indian mobile number.',
    });
  }

  if (String(password).trim().length < 6) {
    return res.status(400).json({
      success: false,
      message: 'Password must be at least 6 characters.',
    });
  }

  const result = db.registerPartner({
    fullName,
    businessName,
    email,
    mobile: cleanMobile,
    village,
    district,
    state: state || 'Bihar',
    fleetCountDeclared: Number(fleetCountDeclared) || 1,
    documentProofRef: documentProofRef ? String(documentProofRef).trim() : '',
    password,
  });

  if (!result.success) {
    return res.status(409).json(result);
  }

  return res.status(201).json({
    success: true,
    requiresVerification: true,
    partner: result.partner,
    message:
      'Owner profile submitted! You can sign in to the Partner App once KhetMitra verifies your profile.',
  });
});

// Partner Sign In — ONLY allowed if verificationStatus === 'verified'
apiRouter.post('/partner/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  const adminMatch = db.verifyAdminCredentials(String(email), String(password));
  if (adminMatch) {
    const sessionToken = db.createSession({ role: 'admin', email: adminMatch.email });
    return res.json({
      success: true,
      role: 'admin',
      isAdmin: true,
      user: adminMatch,
      sessionToken,
    });
  }

  const check = db.verifyPartnerCredentials(String(email), String(password));
  if (check.status === 'not_found' || check.status === 'invalid_password') {
    return res.status(401).json({
      success: false,
      message: 'Invalid Partner Email or Password.',
    });
  }

  if (check.status === 'pending') {
    return res.status(403).json({
      success: false,
      verificationStatus: 'pending',
      partner: check.partner,
      message:
        'Your owner profile is pending verification by KhetMitra Admin. Sign-in unlocks immediately after approval.',
    });
  }

  if (check.status === 'rejected') {
    return res.status(403).json({
      success: false,
      verificationStatus: 'rejected',
      partner: check.partner,
      message:
        check.partner.verificationNote ||
        'Your owner profile verification was declined by KhetMitra Admin.',
    });
  }

  if (check.status !== 'verified') {
    return res.status(403).json({
      success: false,
      message: 'Partner account is not verified.',
    });
  }

  const sessionToken = db.createSession({
    role: 'partner',
    partnerId: check.partner.id,
    email: check.partner.email,
  });

  return res.json({
    success: true,
    partner: check.partner,
    sessionToken,
  });
});

// Partner Dashboard Payload
apiRouter.get('/partner/dashboard', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }

  const partner = db.getPartnerById(session.partnerId);
  if (!partner || partner.verificationStatus !== 'verified') {
    return res.status(403).json({ success: false, message: 'Partner verification required' });
  }

  const machines = db.getMachinesByPartner(partner.id);
  const operators = db.getOperatorsByPartner(partner.id);
  const allBookings = db.getAllBookings();
  const machineCategories = new Set(machines.map((m) => m.serviceCategory));
  const partnerBookings = allBookings.filter(
    (b) =>
      b.partnerId === partner.id ||
      (b.status === 'Pending' && (machines.length === 0 || machineCategories.has(b.serviceType)))
  );

  return res.json({
    success: true,
    partner,
    machines,
    operators,
    bookings: partnerBookings,
  });
});

// Partner Master Go Online / Go Offline toggle
apiRouter.put('/partner/duty', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }

  const partner = db.getPartnerById(session.partnerId);
  if (!partner) {
    return res.status(404).json({ success: false, message: 'Partner not found' });
  }

  const nextOnline = Boolean(req.body.isOnline);
  const updated = db.setPartnerDutyStatus(partner.id, nextOnline, partner.fullName, 'partner');
  return res.json({
    success: true,
    partner: updated,
    machines: db.getMachinesByPartner(partner.id),
  });
});

function parseValidMachineCoords(
  latRaw: unknown,
  lngRaw: unknown
): { lat?: number; lng?: number; cleared: boolean } {
  const latEmpty = latRaw === null || latRaw === '';
  const lngEmpty = lngRaw === null || lngRaw === '';
  if (latEmpty || lngEmpty) {
    return { cleared: latRaw === null || lngRaw === null || latRaw === '' || lngRaw === '' };
  }
  if (latRaw === undefined || lngRaw === undefined) {
    return { cleared: false };
  }
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    return {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      cleared: false,
    };
  }
  return { cleared: false };
}

// Partner: Add Machine Listing (photo, rate, specs & geographical location)
apiRouter.post('/partner/machines', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }

  const {
    machineTitle,
    serviceCategory,
    brandModel,
    regNumber,
    fuelType,
    fuelIncluded,
    operatorIncluded,
    unit,
    baseRatePerUnit,
    minOrderUnits,
    serviceRadiusKm,
    description,
    photoDataUrl,
    isOnline,
    locationLabel,
    machineLat,
    machineLng,
  } = req.body;

  if (!machineTitle || !serviceCategory || !baseRatePerUnit || Number(baseRatePerUnit) <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Machine title, service category, and valid rate per unit are required.',
    });
  }

  const cleanPhoto =
    typeof photoDataUrl === 'string' &&
    photoDataUrl.trim().length <= 2_000_000 &&
    (photoDataUrl.trim().startsWith('data:image/') || photoDataUrl.trim().startsWith('https://'))
      ? photoDataUrl.trim()
      : undefined;

  const cleanLocationLabel =
    typeof locationLabel === 'string' ? locationLabel.trim().slice(0, 120) : '';
  const parsedCoords = parseValidMachineCoords(machineLat, machineLng);

  const created = db.addPartnerMachine(session.partnerId, {
    machineTitle: String(machineTitle).trim(),
    serviceCategory: String(serviceCategory).trim(),
    brandModel: String(brandModel || machineTitle).trim(),
    regNumber: String(regNumber || '').trim().toUpperCase(),
    fuelType: fuelType || 'Diesel',
    fuelIncluded: Boolean(fuelIncluded),
    operatorIncluded: Boolean(operatorIncluded),
    unit: sanitizeBillingUnit(unit, 'acres'),
    baseRatePerUnit: Number(baseRatePerUnit),
    minOrderUnits: Math.max(1, Number(minOrderUnits) || 1),
    serviceRadiusKm: Math.max(1, Number(serviceRadiusKm) || 15),
    description: String(description || '').trim(),
    ...(cleanPhoto ? { photoDataUrl: cleanPhoto } : {}),
    ...(cleanLocationLabel ? { locationLabel: cleanLocationLabel } : {}),
    ...(parsedCoords.lat !== undefined && parsedCoords.lng !== undefined
      ? {
          machineLat: parsedCoords.lat,
          machineLng: parsedCoords.lng,
          locationSharedAt: new Date().toISOString(),
        }
      : {}),
    components: [],
    isOnline: isOnline !== undefined ? Boolean(isOnline) : true,
  });

  if (!created) {
    return res.status(404).json({ success: false, message: 'Partner not found' });
  }

  return res.status(201).json({ success: true, machine: created });
});

apiRouter.put('/partner/machines/:id', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }

  const body = req.body || {};
  const updates: Record<string, unknown> = {};

  if (typeof body.machineTitle === 'string' && body.machineTitle.trim()) {
    updates.machineTitle = body.machineTitle.trim();
  }
  if (typeof body.serviceCategory === 'string' && body.serviceCategory.trim()) {
    updates.serviceCategory = body.serviceCategory.trim();
  }
  if (typeof body.brandModel === 'string') {
    updates.brandModel = body.brandModel.trim();
  }
  if (typeof body.regNumber === 'string') {
    updates.regNumber = body.regNumber.trim().toUpperCase();
  }
  if (typeof body.fuelType === 'string') {
    updates.fuelType = body.fuelType;
  }
  if ('fuelIncluded' in body) {
    updates.fuelIncluded = Boolean(body.fuelIncluded);
  }
  if ('operatorIncluded' in body) {
    updates.operatorIncluded = Boolean(body.operatorIncluded);
  }
  if (typeof body.unit === 'string' && body.unit.trim()) {
    updates.unit = sanitizeBillingUnit(body.unit, 'acres');
  }
  if (body.baseRatePerUnit !== undefined && Number(body.baseRatePerUnit) > 0) {
    updates.baseRatePerUnit = Number(body.baseRatePerUnit);
  }
  if (body.minOrderUnits !== undefined) {
    updates.minOrderUnits = Math.max(1, Number(body.minOrderUnits) || 1);
  }
  if (body.serviceRadiusKm !== undefined) {
    updates.serviceRadiusKm = Math.max(1, Number(body.serviceRadiusKm) || 15);
  }
  if (typeof body.description === 'string') {
    updates.description = body.description.trim();
  }
  if ('isOnline' in body) {
    updates.isOnline = Boolean(body.isOnline);
  }

  if ('photoDataUrl' in body) {
    const raw = typeof body.photoDataUrl === 'string' ? body.photoDataUrl.trim() : '';
    if (!raw) {
      updates.photoDataUrl = undefined;
    } else if (
      raw.length <= 2_000_000 &&
      (raw.startsWith('data:image/') || raw.startsWith('https://'))
    ) {
      updates.photoDataUrl = raw;
    }
  }

  if ('locationLabel' in body) {
    updates.locationLabel =
      typeof body.locationLabel === 'string' ? body.locationLabel.trim().slice(0, 120) : '';
  }

  if ('machineLat' in body || 'machineLng' in body) {
    const parsedCoords = parseValidMachineCoords(body.machineLat, body.machineLng);
    if (parsedCoords.cleared) {
      updates.machineLat = undefined;
      updates.machineLng = undefined;
      updates.locationSharedAt = undefined;
    } else if (parsedCoords.lat !== undefined && parsedCoords.lng !== undefined) {
      updates.machineLat = parsedCoords.lat;
      updates.machineLng = parsedCoords.lng;
      updates.locationSharedAt = new Date().toISOString();
    }
  }

  // Clear legacy optional fields if old record had them
  updates.horsepowerOrCapacity = '';
  updates.components = [];

  const updated = db.updatePartnerMachine(session.partnerId, req.params.id, updates);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Machine listing not found' });
  }
  return res.json({ success: true, machine: updated });
});

apiRouter.delete('/partner/machines/:id', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }

  const deleted = db.deletePartnerMachine(session.partnerId, req.params.id);
  if (!deleted) {
    return res.status(404).json({ success: false, message: 'Machine listing not found' });
  }
  return res.json({ success: true });
});

apiRouter.put('/partner/machines/:id/duty', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }
  const partner = db.getPartnerById(session.partnerId);
  if (!partner) {
    return res.status(404).json({ success: false, message: 'Partner not found' });
  }

  const result = db.toggleMachineDuty(
    partner.id,
    req.params.id,
    Boolean(req.body.isOnline),
    partner.fullName,
    'partner'
  );
  if (!result) {
    return res.status(404).json({ success: false, message: 'Machine listing not found' });
  }
  return res.json({ success: true, ...result });
});

// Partner: Create Operator login with Gmail ID & Password
apiRouter.post('/partner/operators', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }

  const { name, email, phone, password, assignedMachineId } = req.body;
  if (!name || !email || !phone || !password) {
    return res.status(400).json({
      success: false,
      message: 'Operator name, Gmail ID, mobile number, and password are required.',
    });
  }
  if (String(password).trim().length < 4) {
    return res.status(400).json({
      success: false,
      message: 'Operator password must be at least 4 characters.',
    });
  }

  const result = db.createOperatorAccount({
    partnerId: session.partnerId,
    name,
    email,
    phone,
    password,
    assignedMachineId,
  });

  if (!result.success) {
    return res.status(409).json(result);
  }
  return res.status(201).json(result);
});

apiRouter.put('/partner/operators/:id/toggle', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }
  const updated = db.toggleOperatorActive(session.partnerId, req.params.id);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Operator not found' });
  }
  return res.json({ success: true, operator: updated });
});

// Partner: Dispatch booking directly to an operator
apiRouter.post('/partner/bookings/:id/assign', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'partner' || !session.partnerId) {
    return res.status(401).json({ success: false, message: 'Partner authentication required' });
  }
  const { operatorId } = req.body;
  if (!operatorId) {
    return res.status(400).json({ success: false, message: 'operatorId is required' });
  }
  const booking = db.assignBookingToOperator(session.partnerId, req.params.id, operatorId);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking or operator not found' });
  }
  broadcastBookingTracking(booking);
  return res.json({ success: true, booking });
});

// =====================================================================
// OPERATOR APP (DRIVER PORTAL — GMAIL ID & PASSWORD GIVEN BY OWNER)
// =====================================================================

apiRouter.post('/operator/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Gmail ID and password are required' });
  }

  const adminMatch = db.verifyAdminCredentials(String(email), String(password));
  if (adminMatch) {
    const sessionToken = db.createSession({ role: 'admin', email: adminMatch.email });
    return res.json({
      success: true,
      role: 'admin',
      isAdmin: true,
      user: adminMatch,
      sessionToken,
    });
  }

  const check = db.verifyOperatorCredentials(String(email), String(password));
  if (check.status === 'not_found' || check.status === 'invalid_password') {
    return res.status(401).json({
      success: false,
      message: 'Invalid Operator Gmail ID or Password.',
    });
  }
  if (check.status === 'inactive') {
    return res.status(403).json({
      success: false,
      message: 'This operator account is currently disabled by the machine owner.',
    });
  }
  if (check.status === 'partner_unverified') {
    return res.status(403).json({
      success: false,
      message: 'Machine owner profile is not verified by KhetMitra yet.',
    });
  }

  if (check.status !== 'ok') {
    return res.status(403).json({
      success: false,
      message: 'Operator sign in not permitted.',
    });
  }

  const sessionToken = db.createSession({
    role: 'operator',
    operatorId: check.operator.id,
    partnerId: check.partner.id,
    email: check.operator.email,
  });

  return res.json({
    success: true,
    operator: check.operator,
    partner: check.partner,
    sessionToken,
  });
});

apiRouter.get('/operator/dashboard', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'operator' || !session.operatorId) {
    return res.status(401).json({ success: false, message: 'Operator authentication required' });
  }

  const operator = db.getOperatorById(session.operatorId);
  if (!operator || !operator.active) {
    return res.status(403).json({ success: false, message: 'Operator account inactive' });
  }

  const partner = db.getPartnerById(operator.partnerId);
  const partnerMachines = db.getMachinesByPartner(operator.partnerId);
  const assignedMachine = operator.assignedMachineId
    ? partnerMachines.find((m) => m.id === operator.assignedMachineId)
    : partnerMachines[0];

  const allBookings = db.getAllBookings();
  const rejectedIds = new Set<string>();
  allBookings.forEach((b) => {
    if (Array.isArray(b.rejectedByOperatorIds) && b.rejectedByOperatorIds.includes(operator.id)) {
      rejectedIds.add(b.id);
    }
  });

  const incomingOrders = allBookings.filter((b) => {
    if (rejectedIds.has(b.id)) return false;
    if (b.assignedOperatorId === operator.id && b.status === 'Pending') return true;
    // When operator is Online, open pending orders matching owner's fleet or general pending requests appear in queue
    if (operator.isOnline && b.status === 'Pending' && !b.assignedOperatorId) {
      return !b.partnerId || b.partnerId === operator.partnerId;
    }
    return false;
  });

  const activeJobs = allBookings.filter(
    (b) =>
      b.assignedOperatorId === operator.id &&
      (b.status === 'Confirmed' || b.status === 'In-Progress' || b.status === 'Completed' || b.status === 'Verified')
  );

  return res.json({
    success: true,
    operator,
    partner,
    assignedMachine,
    incomingOrders,
    activeJobs,
  });
});

// Operator Go Online (taking machine out) / Go Offline (returned)
apiRouter.put('/operator/duty', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'operator' || !session.operatorId) {
    return res.status(401).json({ success: false, message: 'Operator authentication required' });
  }

  const result = db.setOperatorDutyStatus(session.operatorId, Boolean(req.body.isOnline));
  if (!result) {
    return res.status(404).json({ success: false, message: 'Operator not found' });
  }
  return res.json({ success: true, ...result });
});

// Operator Accept or Reject order (persisted to operator accepted/rejected history)
apiRouter.post('/operator/orders/:bookingId/respond', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'operator' || !session.operatorId) {
    return res.status(401).json({ success: false, message: 'Operator authentication required' });
  }

  const { decision, reason } = req.body;
  if (decision !== 'accepted' && decision !== 'rejected') {
    return res.status(400).json({ success: false, message: 'Decision must be accepted or rejected' });
  }

  const result = db.respondToBookingAsOperator({
    operatorId: session.operatorId,
    bookingId: req.params.bookingId,
    decision,
    reason,
  });

  if (!result.success) {
    return res.status(400).json(result);
  }
  if (result.booking) {
    broadcastBookingTracking(result.booking);
  }
  return res.json(result);
});

apiRouter.put('/operator/orders/:bookingId/progress', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'operator' || !session.operatorId) {
    return res.status(401).json({ success: false, message: 'Operator authentication required' });
  }

  const { status } = req.body;
  if (status !== 'In-Progress' && status !== 'Completed') {
    return res.status(400).json({ success: false, message: 'Status must be In-Progress or Completed' });
  }

  const existing = db.getBookingById(req.params.bookingId);
  if (!existing || existing.assignedOperatorId !== session.operatorId) {
    return res.status(403).json({ success: false, message: 'Order not assigned to this operator' });
  }

  const updated = db.updateBookingStatus(req.params.bookingId, status);
  if (updated) {
    broadcastBookingTracking(updated);
  }
  return res.json({ success: true, booking: updated });
});

// =====================================================================
// FAIR PRICE CROP APP (POST-HARVEST GOVT MILLS + VERIFIED BUYERS)
// =====================================================================

apiRouter.get('/fairprice/msp-rates', (_req, res) => {
  return res.json({ success: true, rates: INITIAL_GOVT_MSP_RATES });
});

apiRouter.get('/fairprice/crops', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? db.getSession(token) : undefined;
  const isVerifiedBuyer =
    session?.role === 'buyer' &&
    Boolean(session.buyerId && db.getCropBuyerById(session.buyerId)?.verificationStatus === 'verified');
  const isAdmin = session?.role === 'admin';

  const channel = typeof req.query.channel === 'string' ? req.query.channel : undefined;
  const verifiedListings = db.getAllCropListings({ verifiedOnly: true, channel });

  const crops = verifiedListings.map((c) => {
    const canSeeContact = isVerifiedBuyer || isAdmin || (session?.role === 'customer' && session.customerId === c.farmerId);
    return {
      ...c,
      farmerMobile: canSeeContact ? c.farmerMobile : 'Verify as Buyer to View',
    };
  });

  return res.json({ success: true, crops });
});

apiRouter.get('/fairprice/my-crops', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'customer' || !session.customerId) {
    return res.status(401).json({ success: false, message: 'Farmer login required' });
  }

  const crops = db.getAllCropListings({ farmerId: session.customerId });
  const inquiries = db.getInquiriesForFarmer(session.customerId);
  return res.json({ success: true, crops, inquiries });
});

apiRouter.post('/fairprice/crops', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'customer' || !session.customerId) {
    return res.status(401).json({
      success: false,
      message: 'Please sign in as a registered Farmer to upload harvested crop details.',
    });
  }

  const {
    cropName,
    variety,
    harvestStage,
    quantityQuintals,
    moisturePercent,
    grade,
    askingPricePerQuintal,
    govtMspReference,
    saleChannel,
    preferredGovtMillName,
    pickupAddress,
    description,
    photoDataUrl,
  } = req.body;

  if (!cropName || !quantityQuintals || Number(quantityQuintals) <= 0 || !askingPricePerQuintal || Number(askingPricePerQuintal) <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Crop name, valid quantity in quintals, and asking price per quintal are required.',
    });
  }

  const cleanPhoto = typeof photoDataUrl === 'string' ? photoDataUrl.trim() : '';
  if (!cleanPhoto || (!cleanPhoto.startsWith('data:image/') && !cleanPhoto.startsWith('https://'))) {
    return res.status(400).json({
      success: false,
      message: 'Please upload a genuine photo of the cut & separated crop lot.',
    });
  }

  const created = db.createCropListing({
    farmerId: session.customerId,
    cropName: String(cropName),
    variety: String(variety || ''),
    harvestStage: String(harvestStage || 'Cut & Threshed (Separated from Chaff)'),
    quantityQuintals: Number(quantityQuintals),
    moisturePercent: moisturePercent !== undefined && moisturePercent !== '' ? Number(moisturePercent) : undefined,
    grade: grade === 'B' || grade === 'C' ? grade : 'A',
    askingPricePerQuintal: Number(askingPricePerQuintal),
    govtMspReference: govtMspReference ? Number(govtMspReference) : undefined,
    saleChannel:
      saleChannel === 'govt_mill' || saleChannel === 'direct_buyer' ? saleChannel : 'both',
    preferredGovtMillName: preferredGovtMillName ? String(preferredGovtMillName) : undefined,
    pickupAddress: String(pickupAddress || ''),
    description: String(description || ''),
    photoDataUrl: cleanPhoto,
  });

  if (!created) {
    return res.status(404).json({ success: false, message: 'Farmer account not found' });
  }

  return res.status(201).json({
    success: true,
    crop: created,
    message:
      'Crop uploaded! KhetMitra Admin will verify the photo and fair price before buyers can see and buy.',
  });
});

apiRouter.put('/fairprice/crops/:id/status', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'customer' || !session.customerId) {
    return res.status(401).json({ success: false, message: 'Farmer login required' });
  }

  const { status } = req.body;
  if (status !== 'open' && status !== 'sold' && status !== 'withdrawn') {
    return res.status(400).json({ success: false, message: 'Invalid crop listing status' });
  }

  const updated = db.updateCropListingStatus(session.customerId, req.params.id, status);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Crop listing not found' });
  }
  return res.json({ success: true, crop: updated });
});

apiRouter.put('/fairprice/inquiries/:id/respond', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'customer' || !session.customerId) {
    return res.status(401).json({ success: false, message: 'Farmer login required' });
  }

  const { decision } = req.body;
  if (decision !== 'accepted' && decision !== 'declined') {
    return res.status(400).json({ success: false, message: 'Decision must be accepted or declined' });
  }

  const result = db.respondToCropInquiry(session.customerId, req.params.id, decision);
  if (!result.success) {
    return res.status(404).json(result);
  }
  return res.json(result);
});

// Buyer Registration & KhetMitra Verification Gate
apiRouter.post('/fairprice/buyer/register', (req, res) => {
  const { fullName, businessName, buyerType, email, mobile, district, state, licenseRef, password } =
    req.body;

  if (!fullName || !businessName || !email || !mobile || !district || !password) {
    return res.status(400).json({
      success: false,
      message: 'All buyer profile details and password are required.',
    });
  }

  const cleanMobile = String(mobile).replace(/\D/g, '');
  if (!isValidIndianMobile(cleanMobile)) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a valid 10-digit Indian mobile number.',
    });
  }

  if (String(password).trim().length < 6) {
    return res.status(400).json({
      success: false,
      message: 'Password must be at least 6 characters.',
    });
  }

  const result = db.registerCropBuyer({
    fullName,
    businessName,
    buyerType: buyerType || 'Mandi Trader',
    email,
    mobile: cleanMobile,
    district,
    state: state || 'Bihar',
    licenseRef: licenseRef ? String(licenseRef).trim() : '',
    password,
  });

  if (!result.success) {
    return res.status(409).json(result);
  }

  return res.status(201).json({
    success: true,
    requiresVerification: true,
    buyer: result.buyer,
    message:
      'Buyer profile submitted! KhetMitra Admin verification is required before you can sign in and contact farmers.',
  });
});

apiRouter.post('/fairprice/buyer/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  const adminMatch = db.verifyAdminCredentials(String(email), String(password));
  if (adminMatch) {
    const sessionToken = db.createSession({ role: 'admin', email: adminMatch.email });
    return res.json({
      success: true,
      role: 'admin',
      isAdmin: true,
      user: adminMatch,
      sessionToken,
    });
  }

  const check = db.verifyBuyerCredentials(String(email), String(password));
  if (check.status === 'not_found' || check.status === 'invalid_password') {
    return res.status(401).json({
      success: false,
      message: 'Invalid Buyer Email or Password.',
    });
  }

  if (check.status === 'pending') {
    return res.status(403).json({
      success: false,
      verificationStatus: 'pending',
      buyer: check.buyer,
      message:
        'Your Buyer account is pending KhetMitra verification. Sign-in unlocks after Admin approval.',
    });
  }

  if (check.status === 'rejected') {
    return res.status(403).json({
      success: false,
      verificationStatus: 'rejected',
      buyer: check.buyer,
      message:
        check.buyer.verificationNote ||
        'Your Buyer profile verification was declined by KhetMitra Admin.',
    });
  }

  if (check.status !== 'verified') {
    return res.status(403).json({ success: false, message: 'Buyer verification required.' });
  }

  const sessionToken = db.createSession({
    role: 'buyer',
    buyerId: check.buyer.id,
    email: check.buyer.email,
  });

  return res.json({
    success: true,
    buyer: check.buyer,
    sessionToken,
  });
});

apiRouter.get('/fairprice/buyer/dashboard', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'buyer' || !session.buyerId) {
    return res.status(401).json({ success: false, message: 'Buyer authentication required' });
  }

  const buyer = db.getCropBuyerById(session.buyerId);
  if (!buyer || buyer.verificationStatus !== 'verified') {
    return res.status(403).json({ success: false, message: 'KhetMitra buyer verification required' });
  }

  return res.json({
    success: true,
    buyer,
    crops: db.getAllCropListings({ verifiedOnly: true }),
    inquiries: db.getInquiriesForBuyer(buyer.id),
  });
});

apiRouter.post('/fairprice/inquiries', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'buyer' || !session.buyerId) {
    return res.status(401).json({
      success: false,
      message: 'Please sign in as a KhetMitra-verified Buyer to contact farmers and place offers.',
    });
  }

  const { cropListingId, channel, offeredPricePerQuintal, quantityQuintals, pickupDate, message } =
    req.body;

  if (!cropListingId || !offeredPricePerQuintal || Number(offeredPricePerQuintal) <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Crop listing ID and valid offer price per quintal are required.',
    });
  }

  const result = db.createCropInquiry({
    buyerId: session.buyerId,
    cropListingId: String(cropListingId),
    channel: channel === 'govt_mill' ? 'govt_mill' : 'direct_buyer',
    offeredPricePerQuintal: Number(offeredPricePerQuintal),
    quantityQuintals: Number(quantityQuintals) || 1,
    pickupDate: String(pickupDate || new Date().toISOString().split('T')[0]),
    message: String(message || ''),
  });

  if (!result.success) {
    return res.status(400).json(result);
  }
  return res.status(201).json(result);
});

// Admin: Fair Price Crop & Buyer Verification
apiRouter.get('/admin/fairprice', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Admin authentication required' });
  }

  return res.json({
    success: true,
    crops: db.getAllCropListings(),
    buyers: db.getAllCropBuyers(),
    inquiries: db.getAllCropInquiries(),
  });
});

apiRouter.put('/admin/fairprice/crops/:id/verify', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Admin authentication required' });
  }

  const { status, note } = req.body;
  if (status !== 'verified' && status !== 'rejected' && status !== 'pending') {
    return res.status(400).json({ success: false, message: 'Invalid verification status' });
  }

  const updated = db.setCropListingVerification(req.params.id, status, note);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Crop listing not found' });
  }
  return res.json({ success: true, crop: updated });
});

apiRouter.put('/admin/fairprice/buyers/:id/verify', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = db.getSession(token);
  if (!session || session.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Admin authentication required' });
  }

  const { status, note } = req.body;
  if (status !== 'verified' && status !== 'rejected' && status !== 'pending') {
    return res.status(400).json({ success: false, message: 'Invalid verification status' });
  }

  const updated = db.setCropBuyerVerification(req.params.id, status, note);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Buyer account not found' });
  }
  return res.json({ success: true, buyer: updated });
});

// =====================================================================
// AI KISAN ASSISTANT (SERVER-SIDE GEMINI INTERACTIONS API)
// =====================================================================

apiRouter.post('/kisan-assistant/chat', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? db.getSession(token) : undefined;
  const customer =
    session && session.role === 'customer' && session.customerId
      ? db.getCustomerById(session.customerId) || null
      : null;

  const clientKey = typeof req.body?.clientKey === 'string' ? req.body.clientKey.slice(0, 64) : '';
  const ownerKey = session
    ? `sess:${session.role}:${session.customerId || session.partnerId || session.operatorId || session.buyerId || session.email || 'user'}`
    : `anon:${clientKey || req.ip || 'guest'}`;

  const message = typeof req.body?.message === 'string' ? req.body.message : '';
  const language: 'hi' | 'en' = req.body?.language === 'hi' ? 'hi' : 'en';
  const conversationId =
    typeof req.body?.conversationId === 'string' ? req.body.conversationId : undefined;
  const imageDataUrl =
    typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : undefined;
  const history = Array.isArray(req.body?.history) ? req.body.history : [];
  const reasoningMode = req.body?.reasoningMode === 'deep' ? 'deep' : 'fast';
  const webSearchEnabled = req.body?.webSearchEnabled !== false;

  const result = await runKisanAssistantTurn({
    message,
    language,
    conversationId,
    ownerKey,
    customer,
    imageDataUrl,
    history,
    reasoningMode,
    webSearchEnabled,
  });

  if (!result.success) {
    return res.status(result.status).json({
      success: false,
      errorCode: result.errorCode,
      message: result.message,
    });
  }

  return res.json(result);
});

apiRouter.post('/kisan-assistant/stream', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? db.getSession(token) : undefined;
  const customer =
    session && session.role === 'customer' && session.customerId
      ? db.getCustomerById(session.customerId) || null
      : null;

  const clientKey = typeof req.body?.clientKey === 'string' ? req.body.clientKey.slice(0, 64) : '';
  const ownerKey = session
    ? `sess:${session.role}:${session.customerId || session.partnerId || session.operatorId || session.buyerId || session.email || 'user'}`
    : `anon:${clientKey || req.ip || 'guest'}`;

  const message = typeof req.body?.message === 'string' ? req.body.message : '';
  const language: 'hi' | 'en' = req.body?.language === 'hi' ? 'hi' : 'en';
  const conversationId =
    typeof req.body?.conversationId === 'string' ? req.body.conversationId : undefined;
  const imageDataUrl =
    typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : undefined;
  const history = Array.isArray(req.body?.history) ? req.body.history : [];
  const reasoningMode = req.body?.reasoningMode === 'deep' ? 'deep' : 'fast';
  const webSearchEnabled = req.body?.webSearchEnabled !== false;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  let closed = false;
  res.on('close', () => {
    if (!res.writableFinished) {
      closed = true;
      abortController.abort();
    }
  });

  const sendSse = (payload: Record<string, unknown>) => {
    if (closed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const result = await runKisanAssistantStreamTurn(
      {
        message,
        language,
        conversationId,
        ownerKey,
        customer,
        imageDataUrl,
        history,
        reasoningMode,
        webSearchEnabled,
        abortSignal: abortController.signal,
      },
      (chunk) => {
        sendSse(chunk);
      }
    );

    if (!closed && !res.writableEnded) {
      if (!result.success) {
        sendSse({
          type: 'error',
          errorCode: result.errorCode,
          message: result.message,
        });
      } else {
        sendSse({
          type: 'done',
          conversationId: result.conversationId,
          reply: result.reply,
          model: result.model,
          sources: result.sources,
          toolsUsed: result.toolsUsed,
        });
      }
    }
  } catch (err: any) {
    if (!closed && !res.writableEnded) {
      sendSse({
        type: 'error',
        errorCode: 'AI_STREAM_ERROR',
        message:
          language === 'hi'
            ? 'AI सहायक से जुड़ने में समस्या आई। कृपया पुनः प्रयास करें।'
            : err?.message || 'Unexpected streaming error occurred.',
      });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

apiRouter.post('/kisan-assistant/reset', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? db.getSession(token) : undefined;
  const clientKey = typeof req.body?.clientKey === 'string' ? req.body.clientKey.slice(0, 64) : '';
  const ownerKey = session
    ? `sess:${session.role}:${session.customerId || session.partnerId || session.operatorId || session.buyerId || session.email || 'user'}`
    : `anon:${clientKey || req.ip || 'guest'}`;

  const conversationId =
    typeof req.body?.conversationId === 'string' ? req.body.conversationId : '';
  if (conversationId) {
    resetKisanConversation(conversationId, ownerKey);
  }
  return res.json({ success: true });
});

// =====================================================================
// CLOUD SYNC EXPORT & RESTORE FOR PARTNERS, OPERATORS & MACHINES
// =====================================================================

let cachedFirebaseApiKey: string | null = null;
function getFirebaseApiKey(): string | null {
  if (cachedFirebaseApiKey !== null) return cachedFirebaseApiKey || null;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      cachedFirebaseApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
      return cachedFirebaseApiKey || null;
    }
  } catch {
    // Ignore read errors
  }
  cachedFirebaseApiKey = '';
  return null;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey || !idToken || idToken.length > 8192) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data?.users?.[0];
    if (!u?.localId || !u?.email || u.emailVerified !== true) return null;
    return {
      uid: u.localId,
      email: u.email.toLowerCase(),
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

apiRouter.get('/sync/export-fleet', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = token ? db.getSession(token) : undefined;
  if (!session || (session.role !== 'admin' && session.role !== 'partner')) {
    return res.status(401).json({ success: false, message: 'Admin or Partner authentication required' });
  }

  const snapshot = db.exportFleetSnapshot(
    session.role === 'partner' ? session.partnerId : undefined
  );
  return res.json({ success: true, ...snapshot });
});

apiRouter.post('/sync/restore-fleet', async (req, res) => {
  const bearerToken = extractBearerToken(req.headers.authorization);
  const session = bearerToken ? db.getSession(bearerToken) : undefined;
  const firebaseHeader = req.headers['x-firebase-id-token'];
  const firebaseToken = typeof firebaseHeader === 'string' ? firebaseHeader.trim() : '';
  const firebaseUser = firebaseToken ? await verifyFirebaseIdToken(firebaseToken) : null;

  const isSessionAdmin = session?.role === 'admin';
  const isSessionPartner = session?.role === 'partner' && Boolean(session.partnerId);
  const isFirebaseAdmin = firebaseUser?.email === 's.soman2007@gmail.com';

  if (!isSessionAdmin && !isSessionPartner && !firebaseUser) {
    return res.status(401).json({
      success: false,
      message: 'Valid Partner, Admin, or verified Google Firebase session required to restore saved fleet records.',
    });
  }

  const body = req.body || {};
  let partners = Array.isArray(body.partners) ? body.partners : [];
  let operators = Array.isArray(body.operators) ? body.operators : [];
  let partnerMachines = Array.isArray(body.partnerMachines) ? body.partnerMachines : [];
  let credentials = Array.isArray(body.credentials) ? body.credentials : [];

  if (isSessionPartner && !isSessionAdmin && !isFirebaseAdmin) {
    const allowedPartnerId = session!.partnerId!;
    partners = partners.filter((p: any) => p?.id === allowedPartnerId);
    operators = operators.filter((o: any) => o?.partnerId === allowedPartnerId);
    partnerMachines = partnerMachines.filter((m: any) => m?.partnerId === allowedPartnerId);
    const allowedIds = new Set([
      allowedPartnerId,
      ...operators.map((o: any) => o?.id),
    ]);
    credentials = credentials.filter((c: any) => allowedIds.has(c?.entityId));
  } else if (firebaseUser && !isSessionAdmin && !isFirebaseAdmin) {
    partners = partners.filter((p: any) => p?.ownerUid === firebaseUser.uid);
    const allowedPartnerIds = new Set(partners.map((p: any) => p?.id));
    operators = operators.filter(
      (o: any) => o?.ownerUid === firebaseUser.uid || allowedPartnerIds.has(o?.partnerId)
    );
    partnerMachines = partnerMachines.filter(
      (m: any) => m?.ownerUid === firebaseUser.uid || allowedPartnerIds.has(m?.partnerId)
    );
    const allowedEntityIds = new Set([
      ...allowedPartnerIds,
      ...operators.map((o: any) => o?.id),
    ]);
    credentials = credentials.filter(
      (c: any) => c?.ownerUid === firebaseUser.uid && allowedEntityIds.has(c?.entityId)
    );
  }

  const result = db.restoreFleetSnapshot({
    partners,
    operators,
    partnerMachines,
    credentials,
  });

  return res.json({
    success: true,
    ...result,
    totalPartners: db.getAllPartners().length,
    totalMachines: db.getAllPartnerMachines().length,
  });
});




