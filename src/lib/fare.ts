import type { CityKey, CityTariff, FareEstimate, TariffConfig } from '../types/rideapp';

export const DEFAULT_TARIFF_CITIES: Record<CityKey, CityTariff> = {
  accra: {
    label: 'Accra Metro',
    baseCents: 1200,      // GH₵ 12.00
    perKmCents: 450,      // GH₵ 4.50 / km
    perMinCents: 120,     // GH₵ 1.20 / min
    minCents: 2000,       // GH₵ 20.00 minimum
    bookingFeeCents: 300, // GH₵ 3.00 booking fee
  },
  default: {
    label: 'Metro Standard',
    baseCents: 1500,
    perKmCents: 550,
    perMinCents: 150,
    minCents: 2500,
    bookingFeeCents: 400,
  },
  nyc: {
    label: 'New York City',
    baseCents: 2500,
    perKmCents: 900,
    perMinCents: 250,
    minCents: 4500,
    bookingFeeCents: 800,
  },
  lagos: {
    label: 'Lagos Metro',
    baseCents: 1000,
    perKmCents: 400,
    perMinCents: 100,
    minCents: 1800,
    bookingFeeCents: 250,
  },
};

export const DEFAULT_TARIFF_CONFIG: TariffConfig = {
  id: 'tariffs',
  commissionPct: 20,
  cities: DEFAULT_TARIFF_CITIES,
};

export interface CityLandmark {
  name: string;
  area: string;
  lat: number;
  lng: number;
}

export interface CityConfig {
  key: CityKey;
  name: string;
  center: { lat: number; lng: number };
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  landmarks: CityLandmark[];
}

export const CITIES: Record<CityKey, CityConfig> = {
  accra: {
    key: 'accra',
    name: 'Accra Metro',
    center: { lat: 5.6037, lng: -0.187 },
    bounds: { minLat: 5.54, maxLat: 5.665, minLng: -0.245, maxLng: -0.125 },
    landmarks: [
      { name: 'Kotoka Intl Airport', area: 'Airport Residential', lat: 5.6052, lng: -0.1668 },
      { name: 'Osu Oxford Street', area: 'Osu', lat: 5.5602, lng: -0.1818 },
      { name: 'East Legon Junction', area: 'East Legon', lat: 5.6358, lng: -0.1536 },
      { name: 'Kwame Nkrumah Circle', area: 'Adabraka', lat: 5.5718, lng: -0.2143 },
      { name: 'Independence Square', area: 'Osu Coastal', lat: 5.5484, lng: -0.1932 },
      { name: 'Achimota Retail Hub', area: 'Achimota', lat: 5.6224, lng: -0.2286 },
    ],
  },
  default: {
    key: 'default',
    name: 'Metro Standard',
    center: { lat: 37.7749, lng: -122.4194 },
    bounds: { minLat: 37.745, maxLat: 37.805, minLng: -122.455, maxLng: -122.385 },
    landmarks: [
      { name: 'Civic Center Plaza', area: 'Downtown', lat: 37.7793, lng: -122.4193 },
      { name: 'Ferry Building Terminal', area: 'Embarcadero', lat: 37.7955, lng: -122.3937 },
      { name: 'Mission Dolores Park', area: 'Mission', lat: 37.7596, lng: -122.4269 },
      { name: 'Caltrain 4th & King', area: 'SoMa', lat: 37.7765, lng: -122.3943 },
      { name: 'Japantown Peace Plaza', area: 'Western Addition', lat: 37.7852, lng: -122.4296 },
      { name: 'Potrero Hill Overlook', area: 'Potrero', lat: 37.7586, lng: -122.4014 },
    ],
  },
  nyc: {
    key: 'nyc',
    name: 'New York City',
    center: { lat: 40.742, lng: -73.988 },
    bounds: { minLat: 40.702, maxLat: 40.782, minLng: -74.022, maxLng: -73.952 },
    landmarks: [
      { name: 'Penn Station', area: 'Midtown West', lat: 40.7506, lng: -73.9935 },
      { name: 'Grand Central Terminal', area: 'Midtown East', lat: 40.7527, lng: -73.9772 },
      { name: 'Union Square Park', area: 'Flatiron', lat: 40.7359, lng: -73.9911 },
      { name: 'SoHo Broadway', area: 'Lower Manhattan', lat: 40.7233, lng: -74.0005 },
      { name: 'Brooklyn Bridge Hub', area: 'Civic Center', lat: 40.7128, lng: -74.0045 },
      { name: 'Central Park South', area: 'Columbus Circle', lat: 40.768, lng: -73.9819 },
    ],
  },
  lagos: {
    key: 'lagos',
    name: 'Lagos Metro',
    center: { lat: 6.4698, lng: 3.418 },
    bounds: { minLat: 6.418, maxLat: 6.535, minLng: 3.355, maxLng: 3.485 },
    landmarks: [
      { name: 'Victoria Island Hub', area: 'Adeola Odeku', lat: 6.4281, lng: 3.4219 },
      { name: 'Lekki Phase 1 Gate', area: 'Admiralty Way', lat: 6.4474, lng: 3.4723 },
      { name: 'Ikoyi Golf Junction', area: 'Ikoyi', lat: 6.4549, lng: 3.4346 },
      { name: 'Marina Ferry Terminal', area: 'Lagos Island', lat: 6.453, lng: 3.3896 },
      { name: 'Yaba Tech Corridor', area: 'Mainland', lat: 6.5158, lng: 3.3792 },
      { name: 'Surulere National Stadium', area: 'Surulere', lat: 6.4972, lng: 3.3617 },
    ],
  },
};

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.asin(Math.sqrt(h))).toFixed(2));
}

export function estimateDurationMin(distanceKm: number): number {
  return Math.max(2, Math.round((distanceKm / 25) * 60));
}

export function computeFare(input: {
  distanceKm: number;
  durationMin: number;
  surge?: number;
  city?: CityKey;
  tariffs?: TariffConfig | null;
}): FareEstimate {
  const cfg = input.tariffs ?? DEFAULT_TARIFF_CONFIG;
  const cityKey = input.city ?? 'accra';
  const t = cfg.cities[cityKey] ?? DEFAULT_TARIFF_CITIES[cityKey] ?? DEFAULT_TARIFF_CITIES.accra;
  const surge = Math.max(1, Number((input.surge ?? 1).toFixed(2)));
  const distanceCents = Math.round(input.distanceKm * t.perKmCents);
  const timeCents = Math.round(input.durationMin * t.perMinCents);
  const raw = t.baseCents + distanceCents + timeCents;
  const surged = Math.round(raw * surge);
  const subtotal = Math.max(surged, t.minCents) + t.bookingFeeCents;
  const commissionRate = Math.min(0.5, Math.max(0, (cfg.commissionPct ?? 20) / 100));
  const commissionCents = Math.round(subtotal * commissionRate);
  const driverPayoutCents = subtotal - commissionCents;

  return {
    totalCents: subtotal,
    commissionCents,
    driverPayoutCents,
    distanceKm: input.distanceKm,
    durationMin: input.durationMin,
    breakdown: {
      base: t.baseCents,
      distance: distanceCents,
      time: timeCents,
      bookingFee: t.bookingFeeCents,
      surge,
    },
  };
}

export function formatCents(pesewas: number): string {
  return `GH₵${(pesewas / 100).toFixed(2)}`;
}
