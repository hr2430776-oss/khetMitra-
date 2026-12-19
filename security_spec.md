# KrishNova Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants

1. **Authenticated & Verified Writers**: Every Firestore write (`create`, `update`, `delete`) requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Master Gate & Relational Integrity**:
   - Every `/partnerOperators/{operatorId}` and `/partnerMachines/{machineId}` MUST reference an existing `/partnerAccounts/{partnerId}` via `exists(...)` on `create`.
   - The caller must either own the parent `/partnerAccounts/{partnerId}` (`ownerUid == request.auth.uid`) or be a verified Admin (`isAdmin()`).
3. **Immutable Ownership & Creation Timestamps**:
   - `id`, `ownerUid`, `partnerId` (for child docs), and `createdAt` are strictly immutable after creation (`incoming().ownerUid == existing().ownerUid`, `incoming().createdAt == existing().createdAt`).
   - All timestamps (`createdAt`, `updatedAt`) MUST match `request.time` (server timestamps only).
4. **No Self-Verified Partners or Admins**:
   - Non-admin users creating a `/partnerAccounts/{partnerId}` MUST set `verificationStatus == 'pending'` and CANNOT update `verificationStatus` or `verificationNote` to `'verified'`. Only `isAdmin()` may transition verification state or modify `/admins/{adminId}`.
   - Admin checks require `email_verified == true` when checking the bootstrapped admin email (`s.soman2007@gmail.com`) or existence in `/admins/{uid}`.
5. **PII Isolation & Zero Blanket Reads**:
   - All collections store PII (`email`, `mobile`, `phone`) or salted credential hashes. Every `get` and `list` rule evaluates `resource.data.ownerUid == request.auth.uid || isAdmin()`. Zero blanket `isSignedIn()` reads exist.
6. **ID Poisoning & Payload Size Guards**:
   - Every path ID uses `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). Every string field enforces strict `.size()` bounds and enum allowlists (`unit`, `fuelType`, `verificationStatus`, `entityType`).

---

## 2. The "Dirty Dozen" Adversarial Payloads

Every payload below MUST return `PERMISSION_DENIED`:

1. **Unauthenticated Create on `/partnerAccounts/prt_1`**
   - Payload: `{ "id": "prt_1", "ownerUid": "attacker", "fullName": "A", "businessName": "B", "email": "a@b.com", "mobile": "9876543210", "village": "V", "district": "D", "state": "Bihar", "fleetCountDeclared": 1, "verificationStatus": "pending", "isOnline": true }`
   - Auth: `null` -> Rejected (unauthenticated).
2. **Unverified Email Admin Spoof on `/admins/uid_spoof`**
   - Payload: `{ "email": "s.soman2007@gmail.com", "role": "admin", "createdAt": "REQUEST_TIME", "updatedAt": "REQUEST_TIME" }`
   - Auth: `{ uid: "uid_spoof", email: "s.soman2007@gmail.com", email_verified: false }` -> Rejected (`email_verified != true`).
3. **Cross-Owner Identity Spoof on `/partnerAccounts/prt_2`**
   - Payload: `{ "id": "prt_2", "ownerUid": "victim_uid", ... }`
   - Auth: `{ uid: "attacker_uid", email_verified: true }` -> Rejected (`incoming().ownerUid != request.auth.uid`).
4. **Partner Self-Verification Escalation on `/partnerAccounts/prt_3`**
   - Payload: `{ "id": "prt_3", "ownerUid": "attacker_uid", "verificationStatus": "verified", ... }`
   - Auth: `{ uid: "attacker_uid", email_verified: true }` -> Rejected (`verificationStatus` must be `'pending'` for non-admin create).
5. **Shadow Ghost Field Injection on `/partnerAccounts/prt_4`**
   - Payload: `{ ...validPartnerCreate, "isAdmin": true, "extraCredit": 99999 }`
   - Auth: `{ uid: "user_1", email_verified: true }` -> Rejected (`keys().hasOnly(...)`).
6. **Orphan Machine Creation on `/partnerMachines/pm_orphan`**
   - Payload: `{ ...validMachine, "partnerId": "non_existent_prt" }`
   - Auth: `{ uid: "user_1", email_verified: true }` -> Rejected (`exists(/partnerAccounts/non_existent_prt)` is false).
7. **Foreign Partner Machine Hijack on `/partnerMachines/pm_hijack`**
   - Payload: `{ ...validMachine, "ownerUid": "attacker_uid", "partnerId": "victim_prt_id" }`
   - Auth: `{ uid: "attacker_uid", email_verified: true }` -> Rejected (`parentPartner.data.ownerUid != request.auth.uid`).
8. **ID Poisoning (1.5KB Oversized Doc ID) on `/partnerMachines/<1500-char-id>`**
   - Payload: valid machine body
   - Auth: `{ uid: "user_1", email_verified: true }` -> Rejected (`isValidId(machineId)` fails length/pattern).
9. **Value Poisoning on Update (Invalid Billing Unit / Oversized Description) on `/partnerMachines/pm_1`**
   - Payload: `{ "unit": "gold_coins", "description": "<2000-char string>", "updatedAt": "REQUEST_TIME" }`
   - Auth: `{ uid: "user_1", email_verified: true }` -> Rejected (`isValidPartnerMachine(incoming())` enforces enum & size <= 1000).
10. **Client Timestamp Forgery on `/partnerOperators/op_1`**
    - Payload: `{ ...validOperator, "createdAt": "2020-01-01T00:00:00Z" }`
    - Auth: `{ uid: "user_1", email_verified: true }` -> Rejected (`createdAt != request.time`).
11. **Terminal State Locking Bypass on `/partnerAccounts/prt_rejected`**
    - Existing doc has `verificationStatus: "rejected"`. Non-admin attempts update `{ "verificationStatus": "verified", "updatedAt": "REQUEST_TIME" }`
    - Auth: `{ uid: "user_1", email_verified: true }` -> Rejected (non-admin cannot alter `verificationStatus` or bypass `'rejected'` lock).
12. **Blanket List Query / Foreign PII Read on `/partnerCredentials`**
    - Query: `getDocs(collection(db, "partnerCredentials"))` without matching `ownerUid == request.auth.uid`
    - Auth: `{ uid: "non_admin_user", email_verified: true }` -> Rejected (`allow list` requires `resource.data.ownerUid == request.auth.uid || isAdmin()`).
