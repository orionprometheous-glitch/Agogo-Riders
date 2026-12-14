export type Role = 'rider' | 'driver';
export type WorkspaceTab = 'rider' | 'driver' | 'history';
export type CityKey = 'accra' | 'default' | 'nyc' | 'lagos';
export type RideStatus = 'requested' | 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';
export type DocumentKind = 'license' | 'registration' | 'insurance' | 'selfie';
export type DocumentStatus = 'pending' | 'approved' | 'rejected';
export type IdentityStatus = 'unverified' | 'pending' | 'approved' | 'rejected';
export type IdentityVerificationMethod = 'profile_photo' | 'valid_id' | 'both';
export type GovernmentIdKind = 'ghana_card' | 'passport' | 'drivers_license' | 'voters_id';

export interface CityTariff {
  label: string;
  baseCents: number;
  perKmCents: number;
  perMinCents: number;
  minCents: number;
  bookingFeeCents: number;
}

export interface TariffConfig {
  id: string;
  commissionPct: number;
  cities: Record<CityKey, CityTariff>;
  updatedAt?: unknown;
  updatedBy?: string | null;
}

export interface FareBreakdown {
  base: number;
  distance: number;
  time: number;
  bookingFee: number;
  surge: number;
}

export interface FareEstimate {
  totalCents: number;
  commissionCents: number;
  driverPayoutCents: number;
  distanceKm: number;
  durationMin: number;
  breakdown: FareBreakdown;
}

export interface UserProfile {
  uid: string;
  email: string;
  phoneNumber?: string | null;
  name: string;
  activeRole: Role;
  stripeConnected: boolean;
  identityVerified: boolean;
  identityStatus: IdentityStatus;
  profilePhotoUrl?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IdentityVerification {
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
  status: DocumentStatus;
  reviewerNote?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DriverProfile {
  driverId: string;
  driverName: string;
  verified: boolean;
  online: boolean;
  lat: number;
  lng: number;
  city: CityKey;
  earningsCents: number;
  updatedAt?: unknown;
}

export interface DriverDocument {
  id: string;
  driverId: string;
  driverName: string;
  kind: DocumentKind;
  fileName: string;
  status: DocumentStatus;
  reviewerNote?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Ride {
  id: string;
  riderId: string;
  riderName: string;
  driverId?: string | null;
  driverName?: string | null;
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
  status: RideStatus;
  fareCents: number;
  commissionCents: number;
  driverPayoutCents: number;
  fareBreakdown: FareBreakdown;
  paymentStatus: 'unpaid' | 'paid';
  driverLat?: number | null;
  driverLng?: number | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Payment {
  id: string;
  rideId: string;
  riderId: string;
  driverId?: string | null;
  amountCents: number;
  commissionCents: number;
  driverPayoutCents: number;
  currency: 'ghs' | 'usd';
  status: 'succeeded';
  transferStatus: 'transferred' | 'pending_onboarding';
  createdAt?: unknown;
}
