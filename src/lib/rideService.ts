import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { CITIES } from './fare';
import type {
  CityKey,
  CityTariff,
  DocumentKind,
  DocumentStatus,
  DriverDocument,
  DriverProfile,
  FareBreakdown,
  GovernmentIdKind,
  IdentityVerification,
  IdentityVerificationMethod,
  Ride,
  RideStatus,
  Role,
  UserProfile,
} from '../types/rideapp';

export const ADMIN_EMAIL = 'fodekwasventures@gmail.com';

export const PHONE_REGEX = /^[+0-9()\s\-]{7,25}$/;

const PENDING_ROLE_KEY = 'rideapp_pending_role';
const PENDING_CITY_KEY = 'rideapp_pending_city';
const CITY_KEYS: CityKey[] = ['accra', 'lagos', 'nyc', 'default'];

/**
 * Remembers which registration page (rider or driver) the user signed up from,
 * so their first profile opens in the right workspace. Stored before sign-in
 * because Google sign-in can create the profile before the popup promise resolves.
 */
export function rememberRegistrationChoice(role: Role, city?: CityKey | null) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PENDING_ROLE_KEY, role);
  if (city) window.localStorage.setItem(PENDING_CITY_KEY, city);
  else window.localStorage.removeItem(PENDING_CITY_KEY);
}

function readRegistrationChoice(): { role: Role | null; city: CityKey | null } {
  if (typeof window === 'undefined') return { role: null, city: null };
  const role = window.localStorage.getItem(PENDING_ROLE_KEY);
  const city = window.localStorage.getItem(PENDING_CITY_KEY) as CityKey | null;
  return {
    role: role === 'rider' || role === 'driver' ? role : null,
    city: city && CITY_KEYS.includes(city) ? city : null,
  };
}

function clearRegistrationChoice() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(PENDING_ROLE_KEY);
  window.localStorage.removeItem(PENDING_CITY_KEY);
}

export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 25);
  return PHONE_REGEX.test(trimmed) ? trimmed : null;
}

export async function ensureUserAndDriverProfiles(
  user: User,
  pendingPhone?: string | null
): Promise<{
  userProfile: UserProfile;
  driverProfile: DriverProfile;
}> {
  const uid = user.uid;
  const displayName = (user.displayName || user.email?.split('@')[0] || 'RideApp User').slice(0, 100);
  const email = (user.email || 'user@rideapp.local').slice(0, 200);

  let storedPhone: string | null = normalizePhone(pendingPhone);
  if (!storedPhone && typeof window !== 'undefined') {
    storedPhone = normalizePhone(window.localStorage.getItem(`rideapp_pending_phone_${uid}`));
  }
  const registration = readRegistrationChoice();

  const userRef = doc(db, 'users', uid);
  let userProfile: UserProfile;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      userProfile = {
        uid,
        email,
        phoneNumber: storedPhone ?? normalizePhone(user.phoneNumber) ?? null,
        name: displayName,
        activeRole: registration.role ?? 'rider',
        stripeConnected: false,
        identityVerified: false,
        identityStatus: 'unverified',
        profilePhotoUrl: null,
      };
      await setDoc(userRef, {
        ...userProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data() as Partial<UserProfile>;
      const needsIdentityMigration =
        existing.identityVerified === undefined || existing.identityStatus === undefined;
      const resolvedPhone = existing.phoneNumber ?? storedPhone ?? null;
      if (needsIdentityMigration || (!existing.phoneNumber && storedPhone)) {
        await updateDoc(userRef, {
          identityVerified: existing.identityVerified ?? false,
          identityStatus: existing.identityStatus ?? 'unverified',
          profilePhotoUrl: existing.profilePhotoUrl ?? null,
          phoneNumber: resolvedPhone,
          updatedAt: serverTimestamp(),
        });
        userProfile = {
          ...(existing as UserProfile),
          identityVerified: existing.identityVerified ?? false,
          identityStatus: existing.identityStatus ?? 'unverified',
          profilePhotoUrl: existing.profilePhotoUrl ?? null,
          phoneNumber: resolvedPhone,
        };
      } else {
        userProfile = existing as UserProfile;
      }
    }
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(`rideapp_pending_phone_${uid}`);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  const driverRef = doc(db, 'driver_profiles', uid);
  let driverProfile: DriverProfile;
  try {
    const dSnap = await getDoc(driverRef);
    if (!dSnap.exists()) {
      const driverCity: CityKey = registration.city ?? 'accra';
      driverProfile = {
        driverId: uid,
        driverName: displayName,
        verified: false,
        online: false,
        lat: CITIES[driverCity].center.lat,
        lng: CITIES[driverCity].center.lng,
        city: driverCity,
        earningsCents: 0,
      };
      await setDoc(driverRef, {
        ...driverProfile,
        updatedAt: serverTimestamp(),
      });
    } else {
      driverProfile = dSnap.data() as DriverProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `driver_profiles/${uid}`);
  }

  clearRegistrationChoice();
  return { userProfile: userProfile!, driverProfile: driverProfile! };
}

export async function setActiveRole(uid: string, activeRole: Role) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeRole,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function setStripeConnected(uid: string, stripeConnected: boolean) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      stripeConnected,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createRideRequest(params: {
  riderId: string;
  riderName: string;
  pickup: string;
  dropoff: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  city: CityKey;
  distanceKm: number;
  durationMin: number;
  surge: number;
  fareCents: number;
  commissionCents: number;
  driverPayoutCents: number;
  fareBreakdown: FareBreakdown;
}): Promise<string> {
  const ref = doc(collection(db, 'rides'));
  try {
    await setDoc(ref, {
      id: ref.id,
      riderId: params.riderId,
      riderName: params.riderName.slice(0, 100),
      driverId: null,
      driverName: null,
      pickup: params.pickup.slice(0, 200),
      dropoff: params.dropoff.slice(0, 200),
      pickupLat: params.pickupLat,
      pickupLng: params.pickupLng,
      dropoffLat: params.dropoffLat,
      dropoffLng: params.dropoffLng,
      city: params.city,
      distanceKm: params.distanceKm,
      durationMin: params.durationMin,
      surge: params.surge,
      status: 'requested',
      fareCents: params.fareCents,
      commissionCents: params.commissionCents,
      driverPayoutCents: params.driverPayoutCents,
      fareBreakdown: params.fareBreakdown,
      paymentStatus: 'unpaid',
      driverLat: null,
      driverLng: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rides/${ref.id}`);
  }
}

export async function acceptRideOffer(params: {
  rideId: string;
  driverId: string;
  driverName: string;
  driverLat: number;
  driverLng: number;
}) {
  try {
    await updateDoc(doc(db, 'rides', params.rideId), {
      driverId: params.driverId,
      driverName: params.driverName.slice(0, 100),
      status: 'accepted',
      driverLat: params.driverLat,
      driverLng: params.driverLng,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rides/${params.rideId}`);
  }
}

export async function updateRideProgress(params: {
  rideId: string;
  status: Extract<RideStatus, 'accepted' | 'arrived' | 'in_progress' | 'completed'>;
  driverLat: number;
  driverLng: number;
}) {
  try {
    await updateDoc(doc(db, 'rides', params.rideId), {
      status: params.status,
      driverLat: params.driverLat,
      driverLng: params.driverLng,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rides/${params.rideId}`);
  }
}

export async function cancelRideRequest(rideId: string) {
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
  }
}

export async function settleRidePayment(ride: Ride, driverStripeConnected: boolean) {
  const payRef = doc(collection(db, 'payments'));
  const batch = writeBatch(db);
  batch.set(payRef, {
    id: payRef.id,
    rideId: ride.id,
    riderId: ride.riderId,
    driverId: ride.driverId ?? null,
    amountCents: ride.fareCents,
    commissionCents: ride.commissionCents,
    driverPayoutCents: ride.driverPayoutCents,
    currency: 'ghs',
    status: 'succeeded',
    transferStatus: driverStripeConnected ? 'transferred' : 'pending_onboarding',
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'rides', ride.id), {
    paymentStatus: 'paid',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payments/${payRef.id}`);
  }
}

export async function toggleDriverAvailability(
  driverId: string,
  online: boolean,
  lat: number,
  lng: number,
  city: CityKey
) {
  try {
    await updateDoc(doc(db, 'driver_profiles', driverId), {
      online,
      lat,
      lng,
      city,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `driver_profiles/${driverId}`);
  }
}

export async function updateDriverPosition(driverId: string, lat: number, lng: number) {
  try {
    await updateDoc(doc(db, 'driver_profiles', driverId), {
      lat,
      lng,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `driver_profiles/${driverId}`);
  }
}

export async function submitDriverDocument(
  driverId: string,
  driverName: string,
  kind: DocumentKind,
  fileName: string
) {
  const ref = doc(collection(db, 'driver_documents'));
  try {
    await setDoc(ref, {
      id: ref.id,
      driverId,
      driverName: driverName.slice(0, 100),
      kind,
      fileName: fileName.slice(0, 160),
      status: 'pending',
      reviewerNote: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `driver_documents/${ref.id}`);
  }
}

export async function reviewDriverDocument(
  docItem: DriverDocument,
  status: Exclude<DocumentStatus, 'pending'>,
  reviewerNote: string
): Promise<boolean> {
  try {
    await updateDoc(doc(db, 'driver_documents', docItem.id), {
      status,
      reviewerNote: reviewerNote.trim().slice(0, 300) || null,
      updatedAt: serverTimestamp(),
    });

    const q = query(
      collection(db, 'driver_documents'),
      where('driverId', '==', docItem.driverId),
      limit(50)
    );
    const snap = await getDocs(q);
    const approvedKinds = new Set(
      snap.docs
        .map((d) => d.data() as DriverDocument)
        .filter((d) => d.status === 'approved')
        .map((d) => d.kind)
    );
    const required: DocumentKind[] = ['license', 'registration', 'insurance', 'selfie'];
    const allApproved = required.every((k) => approvedKinds.has(k));

    await updateDoc(doc(db, 'driver_profiles', docItem.driverId), {
      verified: allApproved,
      updatedAt: serverTimestamp(),
    });
    return allApproved;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `driver_documents/${docItem.id}`);
  }
}

export async function checkDriverStripeStatus(driverId: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'users', driverId));
    return Boolean(snap.exists() && snap.data().stripeConnected);
  } catch {
    return false;
  }
}

export async function listMyDriverDocsOnce(driverId: string): Promise<DriverDocument[]> {
  try {
    const q = query(
      collection(db, 'driver_documents'),
      where('driverId', '==', driverId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DriverDocument);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'driver_documents');
  }
}

// ============================================================
// ADMIN EDITING & CONFIGURATION MUTATIONS
// ============================================================

export async function saveTariffConfig(params: {
  commissionPct: number;
  cities: Record<CityKey, CityTariff>;
  updatedBy: string;
}) {
  try {
    await setDoc(doc(db, 'config', 'tariffs'), {
      id: 'tariffs',
      commissionPct: Math.min(50, Math.max(0, Number(params.commissionPct))),
      cities: params.cities,
      updatedBy: params.updatedBy.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'config/tariffs');
  }
}

export async function adminUpdateRide(
  rideId: string,
  patch: {
    pickup: string;
    dropoff: string;
    status: RideStatus;
    paymentStatus: 'unpaid' | 'paid';
    fareCents: number;
    commissionCents: number;
    driverPayoutCents: number;
    surge: number;
    driverId: string | null;
    driverName: string | null;
  }
) {
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      pickup: patch.pickup.trim().slice(0, 200),
      dropoff: patch.dropoff.trim().slice(0, 200),
      status: patch.status,
      paymentStatus: patch.paymentStatus,
      fareCents: Math.max(0, Math.round(patch.fareCents)),
      commissionCents: Math.max(0, Math.round(patch.commissionCents)),
      driverPayoutCents: Math.max(0, Math.round(patch.driverPayoutCents)),
      surge: Math.min(5, Math.max(1, Number(patch.surge))),
      driverId: patch.driverId || null,
      driverName: patch.driverName ? patch.driverName.slice(0, 100) : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
  }
}

export async function adminUpdateDriverProfile(
  driverId: string,
  patch: {
    driverName: string;
    verified: boolean;
    online: boolean;
    city: CityKey;
  }
) {
  try {
    const center = CITIES[patch.city].center;
    await updateDoc(doc(db, 'driver_profiles', driverId), {
      driverName: patch.driverName.trim().slice(0, 100),
      verified: patch.verified,
      online: patch.verified ? patch.online : false,
      city: patch.city,
      lat: center.lat,
      lng: center.lng,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `driver_profiles/${driverId}`);
  }
}

export async function updateUserPhoneNumber(uid: string, phoneNumber: string) {
  const cleanPhone = normalizePhone(phoneNumber);
  if (!cleanPhone) {
    throw new Error('Enter a valid phone number (7 to 25 digits, e.g. +233 24 123 4567).');
  }
  try {
    await updateDoc(doc(db, 'users', uid), {
      phoneNumber: cleanPhone,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function submitIdentityVerification(params: {
  uid: string;
  userName: string;
  userEmail: string;
  phoneNumber: string;
  roleAtSubmission: Role;
  verificationType: IdentityVerificationMethod;
  idKind?: GovernmentIdKind | null;
  idNumber?: string | null;
  profilePhotoUrl?: string | null;
  idDocumentUrl?: string | null;
}) {
  const cleanPhone = normalizePhone(params.phoneNumber);
  if (!cleanPhone) {
    throw new Error('Enter a valid phone number (7 to 25 digits) before submitting verification.');
  }

  const ref = doc(db, 'identity_verifications', params.uid);
  const userRef = doc(db, 'users', params.uid);

  const cleanIdNumber = params.idNumber?.trim().slice(0, 40) || null;
  const cleanPhoto = params.profilePhotoUrl || null;
  const cleanIdDoc = params.idDocumentUrl || null;
  const cleanIdKind = params.idKind || null;

  try {
    const existingSnap = await getDoc(ref);
    const batch = writeBatch(db);

    const payload = {
      uid: params.uid,
      userName: params.userName.trim().slice(0, 100) || 'RideApp User',
      userEmail: params.userEmail.trim().slice(0, 200),
      phoneNumber: cleanPhone,
      roleAtSubmission: params.roleAtSubmission,
      verificationType: params.verificationType,
      idKind: cleanIdKind,
      idNumber: cleanIdNumber,
      profilePhotoUrl: cleanPhoto,
      idDocumentUrl: cleanIdDoc,
      status: 'pending' as const,
      reviewerNote: null,
      updatedAt: serverTimestamp(),
    };

    if (!existingSnap.exists()) {
      batch.set(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(ref, payload);
    }

    batch.update(userRef, {
      phoneNumber: cleanPhone,
      identityStatus: 'pending',
      ...(cleanPhoto ? { profilePhotoUrl: cleanPhoto } : {}),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `identity_verifications/${params.uid}`);
  }
}

export async function reviewIdentityVerification(
  item: IdentityVerification,
  status: 'approved' | 'rejected',
  reviewerNote: string
) {
  const verifRef = doc(db, 'identity_verifications', item.uid);
  const userRef = doc(db, 'users', item.uid);
  const batch = writeBatch(db);

  batch.update(verifRef, {
    status,
    reviewerNote: reviewerNote.trim().slice(0, 300) || null,
    updatedAt: serverTimestamp(),
  });

  batch.update(userRef, {
    identityVerified: status === 'approved',
    identityStatus: status,
    ...(item.phoneNumber ? { phoneNumber: item.phoneNumber } : {}),
    ...(item.profilePhotoUrl ? { profilePhotoUrl: item.profilePhotoUrl } : {}),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `identity_verifications/${item.uid}`);
  }
}

export async function adminUpdateUserProfile(
  uid: string,
  patch: {
    name: string;
    phoneNumber?: string | null;
    activeRole: Role;
    stripeConnected: boolean;
    identityVerified: boolean;
  }
) {
  const cleanPhone = patch.phoneNumber ? normalizePhone(patch.phoneNumber) : null;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: patch.name.trim().slice(0, 100),
      phoneNumber: cleanPhone,
      activeRole: patch.activeRole,
      stripeConnected: patch.stripeConnected,
      identityVerified: patch.identityVerified,
      identityStatus: patch.identityVerified ? 'approved' : 'unverified',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}
