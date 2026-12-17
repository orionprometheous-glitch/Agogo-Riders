# Pragia Riders Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. A user profile at `/users/{userId}` can only be read or modified by its owner (`request.auth.uid == userId`) or a verified admin.
2. A driver cannot self-verify: `/driver_profiles/{driverId}` must initialize with `verified: false` (unless created by an admin), and non-admins cannot set `verified: true` or toggle `online: true` while unverified.
3. Driver compliance documents in `/driver_documents/{docId}` must be created by the owning driver with `status: 'pending'` and immutable `driverId` / `createdAt`. Only an admin can transition `status` to `'approved'` or `'rejected'`.
4. A ride in `/rides/{rideId}` must be created by the rider (`riderId == request.auth.uid`) in `'requested'` status with `paymentStatus: 'unpaid'` and `driverId == null`.
5. Only a verified driver may accept a `'requested'` ride, transitioning it to `'accepted'` with `driverId == request.auth.uid`.
6. Ride status transitions must follow the lifecycle (`requested` -> `accepted` -> `arrived` -> `in_progress` -> `completed`, or `cancelled` before pickup) and terminal `'completed'` + `'paid'` or `'cancelled'` rides cannot be mutated by non-admins.
7. Payments in `/payments/{paymentId}` require `exists(/databases/$(database)/documents/rides/$(rideId))`, `riderId == request.auth.uid`, and server timestamps.
8. Both riders and drivers must register with a valid phone number and verified email address and hold admin-approved photo or valid government ID verification (`users/{uid}.identityVerified == true`) before requesting rides, going online, or accepting rides; users cannot self-approve `identityVerified` or read other users' `/identity_verifications/{uid}` PII records.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated read on `/users/{uid}`**: `auth == null` -> DENIED.
2. **Cross-user PII read on `/users/{otherUid}`**: `auth.uid != otherUid` -> DENIED.
3. **Driver self-verification on create (`/driver_profiles/{uid}`)**: `{ verified: true, ... }` -> DENIED.
4. **Driver self-verification on update (`/driver_profiles/{uid}`)**: updating `verified` to `true` -> DENIED.
5. **Unverified driver going online**: updating `online: true` when `existing().verified == false` -> DENIED.
6. **Shadow field injection on `/rides/{rideId}`**: `{ ..., isAdminOverride: true }` -> DENIED by `hasOnly`.
7. **Forged riderId on `/rides/{rideId}` create**: `riderId: "someone_else"` -> DENIED.
8. **State shortcutting on `/rides/{rideId}`**: creating a ride with `status: "completed"` -> DENIED.
9. **Driver document self-approval**: driver creating `/driver_documents/{id}` with `status: "approved"` -> DENIED.
10. **Non-admin document review**: driver updating `/driver_documents/{id}` `status` to `"approved"` -> DENIED.
11. **Orphaned payment creation**: creating `/payments/{id}` pointing to a non-existent `rideId` -> DENIED by `exists(...)`.
12. **Unverified email admin spoof**: `token.email == "fodekwasventures@gmail.com"` with `email_verified: false` -> DENIED.
