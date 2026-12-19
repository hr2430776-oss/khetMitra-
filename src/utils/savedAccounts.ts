import { PartnerOperator, PartnerOwner, PartnerVerificationStatus } from '../types.ts';

export interface SavedPartnerProfile {
  id: string;
  fullName: string;
  businessName: string;
  email: string;
  village: string;
  district: string;
  verificationStatus: PartnerVerificationStatus;
  savedAt: string;
}

export interface SavedOperatorProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  partnerId: string;
  partnerBusinessName: string;
  assignedMachineTitle?: string;
  savedAt: string;
}

const SAVED_PARTNERS_KEY = 'krishnova_saved_partner_logins_v1';
const SAVED_OPERATORS_KEY = 'krishnova_saved_operator_logins_v1';

export function getSavedPartnerProfiles(): SavedPartnerProfile[] {
  try {
    const raw = localStorage.getItem(SAVED_PARTNERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function savePartnerProfileForLogin(partner: PartnerOwner): SavedPartnerProfile[] {
  const entry: SavedPartnerProfile = {
    id: partner.id,
    fullName: partner.fullName,
    businessName: partner.businessName,
    email: partner.email.trim().toLowerCase(),
    village: partner.village,
    district: partner.district,
    verificationStatus: partner.verificationStatus,
    savedAt: new Date().toISOString(),
  };
  const existing = getSavedPartnerProfiles().filter(
    (p) => p.id !== entry.id && p.email.toLowerCase() !== entry.email
  );
  const next = [entry, ...existing].slice(0, 20);
  try {
    localStorage.setItem(SAVED_PARTNERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeSavedPartnerProfile(emailOrId: string): SavedPartnerProfile[] {
  const target = emailOrId.trim().toLowerCase();
  const next = getSavedPartnerProfiles().filter(
    (p) => p.id.toLowerCase() !== target && p.email.toLowerCase() !== target
  );
  try {
    localStorage.setItem(SAVED_PARTNERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function getSavedOperatorProfiles(): SavedOperatorProfile[] {
  try {
    const raw = localStorage.getItem(SAVED_OPERATORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function saveOperatorProfileForLogin(operator: PartnerOperator): SavedOperatorProfile[] {
  const entry: SavedOperatorProfile = {
    id: operator.id,
    name: operator.name,
    email: operator.email.trim().toLowerCase(),
    phone: operator.phone,
    partnerId: operator.partnerId,
    partnerBusinessName: operator.partnerBusinessName,
    assignedMachineTitle: operator.assignedMachineTitle,
    savedAt: new Date().toISOString(),
  };
  const existing = getSavedOperatorProfiles().filter(
    (o) => o.id !== entry.id && o.email.toLowerCase() !== entry.email
  );
  const next = [entry, ...existing].slice(0, 30);
  try {
    localStorage.setItem(SAVED_OPERATORS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function removeSavedOperatorProfile(emailOrId: string): SavedOperatorProfile[] {
  const target = emailOrId.trim().toLowerCase();
  const next = getSavedOperatorProfiles().filter(
    (o) => o.id.toLowerCase() !== target && o.email.toLowerCase() !== target
  );
  try {
    localStorage.setItem(SAVED_OPERATORS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
