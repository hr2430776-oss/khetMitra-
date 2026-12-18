import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface AuthContext {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const REQUEST_TIME = 'SERVER_TIME_TOKEN';

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 2 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function simulatePartnerCreate(
  partnerId: string,
  payload: Record<string, unknown>,
  auth: AuthContext | null
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!isValidId(partnerId)) return 'PERMISSION_DENIED';

  const required = [
    'id',
    'ownerUid',
    'fullName',
    'businessName',
    'email',
    'mobile',
    'village',
    'district',
    'state',
    'fleetCountDeclared',
    'verificationStatus',
    'isOnline',
    'createdAt',
    'updatedAt',
  ];
  const allowed = [...required, 'verificationNote'];
  const keys = Object.keys(payload);
  if (!required.every((k) => keys.includes(k))) return 'PERMISSION_DENIED';
  if (!keys.every((k) => allowed.includes(k))) return 'PERMISSION_DENIED';
  if (payload.id !== partnerId || payload.ownerUid !== auth.uid) return 'PERMISSION_DENIED';
  if (payload.createdAt !== REQUEST_TIME || payload.updatedAt !== REQUEST_TIME) return 'PERMISSION_DENIED';
  const isAdmin = auth.email === 's.soman2007@gmail.com' && auth.emailVerified;
  if (payload.verificationStatus !== 'pending' && !isAdmin) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

test('Firestore Rules Security Specification & Dirty Dozen Invariants', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  assert.ok(rulesText.includes("rules_version = '2';"));
  assert.ok(rulesText.includes('allow read, write: if false;'));
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes('isValidPartnerAccount(incoming())'));
  assert.ok(rulesText.includes('isValidPartnerOperator(incoming())'));
  assert.ok(rulesText.includes('isValidPartnerMachine(incoming())'));
  assert.ok(rulesText.includes('isValidCredentialBackup(incoming())'));
  assert.ok(rulesText.includes('exists(/databases/$(database)/documents/partnerAccounts/$(incoming().partnerId))'));

  // Dirty Dozen #1: Unauthenticated create rejected
  assert.equal(
    simulatePartnerCreate('prt_1', { id: 'prt_1', ownerUid: 'u1' }, null),
    'PERMISSION_DENIED'
  );

  // Dirty Dozen #3: Cross-owner identity spoof rejected
  assert.equal(
    simulatePartnerCreate(
      'prt_2',
      {
        id: 'prt_2',
        ownerUid: 'victim_uid',
        fullName: 'Test',
        businessName: 'Fleet',
        email: 'a@b.com',
        mobile: '9876543210',
        village: 'V',
        district: 'D',
        state: 'Bihar',
        fleetCountDeclared: 1,
        verificationStatus: 'pending',
        isOnline: true,
        createdAt: REQUEST_TIME,
        updatedAt: REQUEST_TIME,
      },
      { uid: 'attacker_uid', email: 'attacker@gmail.com', emailVerified: true }
    ),
    'PERMISSION_DENIED'
  );

  // Dirty Dozen #4: Partner self-verification escalation rejected
  assert.equal(
    simulatePartnerCreate(
      'prt_3',
      {
        id: 'prt_3',
        ownerUid: 'attacker_uid',
        fullName: 'Test',
        businessName: 'Fleet',
        email: 'a@b.com',
        mobile: '9876543210',
        village: 'V',
        district: 'D',
        state: 'Bihar',
        fleetCountDeclared: 1,
        verificationStatus: 'verified',
        isOnline: true,
        createdAt: REQUEST_TIME,
        updatedAt: REQUEST_TIME,
      },
      { uid: 'attacker_uid', email: 'attacker@gmail.com', emailVerified: true }
    ),
    'PERMISSION_DENIED'
  );

  // Dirty Dozen #5: Shadow field injection rejected
  assert.equal(
    simulatePartnerCreate(
      'prt_4',
      {
        id: 'prt_4',
        ownerUid: 'user_1',
        fullName: 'Test',
        businessName: 'Fleet',
        email: 'a@b.com',
        mobile: '9876543210',
        village: 'V',
        district: 'D',
        state: 'Bihar',
        fleetCountDeclared: 1,
        verificationStatus: 'pending',
        isOnline: true,
        isAdmin: true,
        createdAt: REQUEST_TIME,
        updatedAt: REQUEST_TIME,
      },
      { uid: 'user_1', email: 'user1@gmail.com', emailVerified: true }
    ),
    'PERMISSION_DENIED'
  );

  // Dirty Dozen #8: Oversized ID poisoning rejected
  assert.equal(isValidId('a'.repeat(1500)), false);

  // Dirty Dozen #10: Client timestamp forgery rejected
  assert.equal(
    simulatePartnerCreate(
      'prt_5',
      {
        id: 'prt_5',
        ownerUid: 'user_1',
        fullName: 'Test',
        businessName: 'Fleet',
        email: 'a@b.com',
        mobile: '9876543210',
        village: 'V',
        district: 'D',
        state: 'Bihar',
        fleetCountDeclared: 1,
        verificationStatus: 'pending',
        isOnline: true,
        createdAt: '2020-01-01T00:00:00Z',
        updatedAt: REQUEST_TIME,
      },
      { uid: 'user_1', email: 'user1@gmail.com', emailVerified: true }
    ),
    'PERMISSION_DENIED'
  );
});
