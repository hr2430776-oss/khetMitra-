import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import { PartnerMachineListing, PartnerOperator, PartnerOwner } from '../types.ts';
import {
  saveOperatorProfileForLogin,
  savePartnerProfileForLogin,
} from '../utils/savedAccounts.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 's.soman2007@gmail.com';

export interface FleetSyncSnapshot {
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
}

function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length >= 2 ? cleaned : `id_${Date.now()}`;
}

function normalizeMobileDigits(raw: string | undefined): string {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 15);
  return digits.length >= 10 ? digits : '9999999999';
}

function normalizeBillingUnit(raw: string | undefined): string {
  const allowed = new Set(['acres', 'hours', 'trips', 'bigha', 'katha', 'quintals', 'tonnes', 'kg']);
  const val = String(raw || '').trim().toLowerCase();
  return allowed.has(val) ? val : 'katha';
}

function normalizeFuelType(raw: string | undefined): 'Diesel' | 'Electric' | 'Hybrid' | 'Tractor PTO' {
  if (raw === 'Electric' || raw === 'Hybrid' || raw === 'Tractor PTO') return raw;
  return 'Diesel';
}

export function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
}

export async function ensureAdminDocIfEligible(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !isBootstrapAdminEmail(user.email)) {
    return false;
  }

  const adminRef = doc(db, 'admins', user.uid);
  try {
    const snap = await getDoc(adminRef);
    if (snap.exists()) return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `admins/${user.uid}`);
  }

  try {
    await setDoc(adminRef, {
      email: BOOTSTRAP_ADMIN_EMAIL,
      role: 'admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admins/${user.uid}`);
  }
}

export async function syncFleetSnapshotToFirestore(snapshot: FleetSyncSnapshot): Promise<{
  syncedPartners: number;
  syncedOperators: number;
  syncedMachines: number;
  syncedCredentials: number;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in required for Firestore Cloud Sync.');
  }

  const adminEligible = isBootstrapAdminEmail(user.email);
  if (adminEligible) {
    await ensureAdminDocIfEligible();
  }

  let syncedPartners = 0;
  let syncedOperators = 0;
  let syncedMachines = 0;
  let syncedCredentials = 0;

  // 1. Sync Partner Accounts FIRST (Parent Gate requirement for Operators & Machines)
  for (const partner of snapshot.partners || []) {
    const partnerId = sanitizeDocId(partner.id);
    const ref = doc(db, 'partnerAccounts', partnerId);
    let existingSnap;
    try {
      existingSnap = await getDoc(ref);
    } catch (err) {
      // If doc doesn't exist yet and rule denies get on non-existent doc, check only if needed
      existingSnap = null;
      if (err instanceof Error && !err.message.toLowerCase().includes('permission')) {
        handleFirestoreError(err, OperationType.GET, `partnerAccounts/${partnerId}`);
      }
    }

    const existingData = existingSnap?.exists() ? existingSnap.data() : null;
    const ownerUid = existingData?.ownerUid ? String(existingData.ownerUid) : user.uid;
    const verificationStatus =
      adminEligible || existingData?.verificationStatus === partner.verificationStatus
        ? partner.verificationStatus
        : existingData?.verificationStatus || 'pending';

    const payload: Record<string, unknown> = {
      id: partnerId,
      ownerUid,
      fullName: String(partner.fullName || 'Partner Owner').slice(0, 120),
      businessName: String(partner.businessName || 'KhetMitra Fleet').slice(0, 140),
      email: String(partner.email || user.email || '').trim().toLowerCase().slice(0, 160),
      mobile: normalizeMobileDigits(partner.mobile),
      village: String(partner.village || 'Village').slice(0, 100),
      district: String(partner.district || 'District').slice(0, 100),
      state: String(partner.state || 'Bihar').slice(0, 80),
      fleetCountDeclared: Math.min(500, Math.max(1, Math.round(Number(partner.fleetCountDeclared) || 1))),
      verificationStatus,
      isOnline: Boolean(partner.isOnline),
      createdAt: existingData?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (partner.verificationNote && String(partner.verificationNote).trim()) {
      payload.verificationNote = String(partner.verificationNote).trim().slice(0, 300);
    }

    try {
      await setDoc(ref, payload);
      savePartnerProfileForLogin(partner);
      syncedPartners++;
    } catch (err) {
      handleFirestoreError(
        err,
        existingData ? OperationType.UPDATE : OperationType.CREATE,
        `partnerAccounts/${partnerId}`
      );
    }
  }

  // 2. Sync Partner Machines
  for (const machine of snapshot.partnerMachines || []) {
    const machineId = sanitizeDocId(machine.id);
    const partnerId = sanitizeDocId(machine.partnerId);
    const ref = doc(db, 'partnerMachines', machineId);

    let existingSnap = null;
    try {
      existingSnap = await getDoc(ref);
    } catch {
      existingSnap = null;
    }
    const existingData = existingSnap?.exists() ? existingSnap.data() : null;
    const ownerUid = existingData?.ownerUid ? String(existingData.ownerUid) : user.uid;

    const payload: Record<string, unknown> = {
      id: machineId,
      ownerUid,
      partnerId,
      partnerName: String(machine.partnerName || 'KhetMitra Fleet').slice(0, 140),
      machineTitle: String(machine.machineTitle || 'Agricultural Machine').slice(0, 140),
      serviceCategory: String(machine.serviceCategory || 'Tractor Plowing').slice(0, 80),
      brandModel: String(machine.brandModel || machine.machineTitle || '').slice(0, 140),
      regNumber: String(machine.regNumber || '').slice(0, 64),
      fuelType: normalizeFuelType(machine.fuelType),
      fuelIncluded: Boolean(machine.fuelIncluded),
      operatorIncluded: Boolean(machine.operatorIncluded),
      unit: normalizeBillingUnit(machine.unit),
      baseRatePerUnit: Math.max(1, Number(machine.baseRatePerUnit) || 100),
      minOrderUnits: Math.max(1, Math.round(Number(machine.minOrderUnits) || 1)),
      serviceRadiusKm: Math.max(1, Math.round(Number(machine.serviceRadiusKm) || 15)),
      description: String(machine.description || '').slice(0, 1000),
      isOnline: Boolean(machine.isOnline),
      createdAt: existingData?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (machine.photoDataUrl && String(machine.photoDataUrl).trim().length <= 245000) {
      payload.photoUrl = String(machine.photoDataUrl).trim();
    }
    if (machine.locationLabel && String(machine.locationLabel).trim()) {
      payload.locationLabel = String(machine.locationLabel).trim().slice(0, 160);
    }
    if (typeof machine.machineLat === 'number' && Number.isFinite(machine.machineLat)) {
      payload.machineLat = machine.machineLat;
    }
    if (typeof machine.machineLng === 'number' && Number.isFinite(machine.machineLng)) {
      payload.machineLng = machine.machineLng;
    }

    try {
      await setDoc(ref, payload);
      syncedMachines++;
    } catch (err) {
      handleFirestoreError(
        err,
        existingData ? OperationType.UPDATE : OperationType.CREATE,
        `partnerMachines/${machineId}`
      );
    }
  }

  // 3. Sync Partner Operators
  for (const op of snapshot.operators || []) {
    const opId = sanitizeDocId(op.id);
    const partnerId = sanitizeDocId(op.partnerId);
    const ref = doc(db, 'partnerOperators', opId);

    let existingSnap = null;
    try {
      existingSnap = await getDoc(ref);
    } catch {
      existingSnap = null;
    }
    const existingData = existingSnap?.exists() ? existingSnap.data() : null;
    const ownerUid = existingData?.ownerUid ? String(existingData.ownerUid) : user.uid;

    const payload: Record<string, unknown> = {
      id: opId,
      ownerUid,
      partnerId,
      partnerBusinessName: String(op.partnerBusinessName || 'KhetMitra Fleet').slice(0, 140),
      name: String(op.name || 'Operator').slice(0, 120),
      email: String(op.email || '').trim().toLowerCase().slice(0, 160),
      phone: normalizeMobileDigits(op.phone),
      isOnline: Boolean(op.isOnline),
      active: op.active !== undefined ? Boolean(op.active) : true,
      acceptedCount: Math.max(0, Math.round(Number(op.acceptedCount) || 0)),
      rejectedCount: Math.max(0, Math.round(Number(op.rejectedCount) || 0)),
      createdAt: existingData?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (op.assignedMachineId && String(op.assignedMachineId).trim()) {
      payload.assignedMachineId = sanitizeDocId(op.assignedMachineId);
    }
    if (op.assignedMachineTitle && String(op.assignedMachineTitle).trim()) {
      payload.assignedMachineTitle = String(op.assignedMachineTitle).trim().slice(0, 140);
    }
    if (op.assignedRegNumber && String(op.assignedRegNumber).trim()) {
      payload.assignedRegNumber = String(op.assignedRegNumber).trim().slice(0, 64);
    }

    try {
      await setDoc(ref, payload);
      saveOperatorProfileForLogin(op);
      syncedOperators++;
    } catch (err) {
      handleFirestoreError(
        err,
        existingData ? OperationType.UPDATE : OperationType.CREATE,
        `partnerOperators/${opId}`
      );
    }
  }

  // 4. Sync Salted Password Hash Backups (Strictly Owner/Admin Scoped)
  for (const cred of snapshot.credentials || []) {
    if (!cred?.passwordHash || cred.passwordHash.length < 20 || cred.passwordHash.length > 300) {
      continue;
    }
    const credId = sanitizeDocId(`${cred.entityType}_${cred.entityId}`);
    const ref = doc(db, 'partnerCredentials', credId);
    let existingSnap = null;
    try {
      existingSnap = await getDoc(ref);
    } catch {
      existingSnap = null;
    }
    const existingData = existingSnap?.exists() ? existingSnap.data() : null;
    const ownerUid = existingData?.ownerUid ? String(existingData.ownerUid) : user.uid;

    try {
      await setDoc(ref, {
        id: credId,
        ownerUid,
        entityType: cred.entityType,
        entityId: sanitizeDocId(cred.entityId),
        email: String(cred.email || '').trim().toLowerCase().slice(0, 160),
        passwordHash: cred.passwordHash,
        createdAt: existingData?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      syncedCredentials++;
    } catch (err) {
      handleFirestoreError(
        err,
        existingData ? OperationType.UPDATE : OperationType.CREATE,
        `partnerCredentials/${credId}`
      );
    }
  }

  return {
    syncedPartners,
    syncedOperators,
    syncedMachines,
    syncedCredentials,
  };
}

export async function fetchFleetSnapshotFromFirestore(): Promise<{
  partners: Array<PartnerOwner & { ownerUid?: string }>;
  operators: Array<PartnerOperator & { ownerUid?: string }>;
  partnerMachines: Array<PartnerMachineListing & { ownerUid?: string }>;
  credentials: Array<{
    ownerUid?: string;
    entityType: 'partner' | 'operator';
    entityId: string;
    email: string;
    passwordHash: string;
  }>;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { partners: [], operators: [], partnerMachines: [], credentials: [] };
  }

  const adminUser = isBootstrapAdminEmail(user.email);
  if (adminUser) {
    await ensureAdminDocIfEligible();
  }

  const buildScopedQuery = (colName: string) =>
    adminUser
      ? query(collection(db, colName), limit(200))
      : query(collection(db, colName), where('ownerUid', '==', user.uid), limit(100));

  let partnersSnap;
  try {
    partnersSnap = await getDocs(buildScopedQuery('partnerAccounts'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'partnerAccounts');
  }

  let operatorsSnap;
  try {
    operatorsSnap = await getDocs(buildScopedQuery('partnerOperators'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'partnerOperators');
  }

  let machinesSnap;
  try {
    machinesSnap = await getDocs(buildScopedQuery('partnerMachines'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'partnerMachines');
  }

  let credsSnap;
  try {
    credsSnap = await getDocs(buildScopedQuery('partnerCredentials'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'partnerCredentials');
  }

  const partners = partnersSnap.docs.map((d) => {
    const raw = d.data();
    const p: PartnerOwner & { ownerUid?: string } = {
      id: String(raw.id || d.id),
      ownerUid: raw.ownerUid ? String(raw.ownerUid) : undefined,
      fullName: String(raw.fullName || ''),
      businessName: String(raw.businessName || ''),
      email: String(raw.email || ''),
      mobile: String(raw.mobile || ''),
      village: String(raw.village || ''),
      district: String(raw.district || ''),
      state: String(raw.state || 'Bihar'),
      fleetCountDeclared: Number(raw.fleetCountDeclared) || 1,
      documentProofRef: '',
      verificationStatus: raw.verificationStatus || 'pending',
      verificationNote: raw.verificationNote,
      isOnline: Boolean(raw.isOnline),
      dutyHistory: [],
      createdAt: raw.createdAt?.toDate ? raw.createdAt.toDate().toISOString() : new Date().toISOString(),
    };
    savePartnerProfileForLogin(p);
    return p;
  });

  const operators = operatorsSnap.docs.map((d) => {
    const raw = d.data();
    const op: PartnerOperator & { ownerUid?: string } = {
      id: String(raw.id || d.id),
      ownerUid: raw.ownerUid ? String(raw.ownerUid) : undefined,
      partnerId: String(raw.partnerId || ''),
      partnerBusinessName: String(raw.partnerBusinessName || ''),
      name: String(raw.name || ''),
      email: String(raw.email || ''),
      phone: String(raw.phone || ''),
      assignedMachineId: raw.assignedMachineId,
      assignedMachineTitle: raw.assignedMachineTitle,
      assignedRegNumber: raw.assignedRegNumber,
      isOnline: Boolean(raw.isOnline),
      acceptedCount: Number(raw.acceptedCount) || 0,
      rejectedCount: Number(raw.rejectedCount) || 0,
      orderHistory: [],
      active: raw.active !== undefined ? Boolean(raw.active) : true,
      createdAt: raw.createdAt?.toDate ? raw.createdAt.toDate().toISOString() : new Date().toISOString(),
    };
    saveOperatorProfileForLogin(op);
    return op;
  });

  const partnerMachines = machinesSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      ownerUid: raw.ownerUid ? String(raw.ownerUid) : undefined,
      partnerId: String(raw.partnerId || ''),
      partnerName: String(raw.partnerName || ''),
      machineTitle: String(raw.machineTitle || ''),
      serviceCategory: String(raw.serviceCategory || 'Tractor Plowing'),
      brandModel: String(raw.brandModel || ''),
      regNumber: String(raw.regNumber || ''),
      fuelType: normalizeFuelType(raw.fuelType),
      fuelIncluded: Boolean(raw.fuelIncluded),
      operatorIncluded: Boolean(raw.operatorIncluded),
      unit: normalizeBillingUnit(raw.unit),
      baseRatePerUnit: Number(raw.baseRatePerUnit) || 100,
      minOrderUnits: Number(raw.minOrderUnits) || 1,
      serviceRadiusKm: Number(raw.serviceRadiusKm) || 15,
      description: String(raw.description || ''),
      photoDataUrl: raw.photoUrl ? String(raw.photoUrl) : undefined,
      locationLabel: raw.locationLabel ? String(raw.locationLabel) : undefined,
      machineLat: typeof raw.machineLat === 'number' ? raw.machineLat : undefined,
      machineLng: typeof raw.machineLng === 'number' ? raw.machineLng : undefined,
      components: [],
      isOnline: Boolean(raw.isOnline),
      createdAt: raw.createdAt?.toDate ? raw.createdAt.toDate().toISOString() : new Date().toISOString(),
      updatedAt: raw.updatedAt?.toDate ? raw.updatedAt.toDate().toISOString() : new Date().toISOString(),
    } as PartnerMachineListing & { ownerUid?: string };
  });

  const credentials = credsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      ownerUid: raw.ownerUid ? String(raw.ownerUid) : undefined,
      entityType: raw.entityType === 'operator' ? ('operator' as const) : ('partner' as const),
      entityId: String(raw.entityId || ''),
      email: String(raw.email || ''),
      passwordHash: String(raw.passwordHash || ''),
    };
  });

  return { partners, operators, partnerMachines, credentials };
}
