import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  CreditCard,
  MapPin,
  Navigation,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { CITIES, computeFare, estimateDurationMin, formatCents, haversineKm } from '../lib/fare';
import { cancelRideRequest, createRideRequest } from '../lib/rideService';
import type {
  CityKey,
  DriverProfile,
  IdentityVerification,
  Ride,
  TariffConfig,
  UserProfile,
} from '../types/rideapp';
import { CityMap } from './CityMap';
import { IdentityVerificationPanel } from './IdentityVerificationPanel';
import { PaymentModal } from './PaymentModal';

interface RiderWorkspaceProps {
  profile: UserProfile;
  identityVerification: IdentityVerification | null;
  tariffs: TariffConfig;
  activeRide: Ride | null;
  onlineDrivers: DriverProfile[];
  onSwitchToDriver: () => void;
}

const RIDE_STEPS: { key: Ride['status']; label: string }[] = [
  { key: 'requested', label: 'Finding driver' },
  { key: 'accepted', label: 'Driver en route' },
  { key: 'arrived', label: 'At pickup' },
  { key: 'in_progress', label: 'In transit' },
  { key: 'completed', label: 'Completed' },
];

export function RiderWorkspace({
  profile,
  identityVerification,
  tariffs,
  activeRide,
  onlineDrivers,
  onSwitchToDriver,
}: RiderWorkspaceProps) {
  const [city, setCity] = useState<CityKey>('accra');
  const cityConfig = CITIES[city];

  const [pickupLabel, setPickupLabel] = useState(cityConfig.landmarks[0].name);
  const [pickupCoords, setPickupCoords] = useState({
    lat: cityConfig.landmarks[0].lat,
    lng: cityConfig.landmarks[0].lng,
  });

  const [dropoffLabel, setDropoffLabel] = useState(cityConfig.landmarks[1].name);
  const [dropoffCoords, setDropoffCoords] = useState({
    lat: cityConfig.landmarks[1].lat,
    lng: cityConfig.landmarks[1].lng,
  });

  const [surge, setSurge] = useState<number>(1.0);
  const [pinMode, setPinMode] = useState<'pickup' | 'dropoff' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPayment, setShowPayment] = useState(false);
  const [showIdentity, setShowIdentity] = useState(false);

  // Sync defaults when switching cities
  const handleCityChange = (nextCity: CityKey) => {
    setCity(nextCity);
    const cfg = CITIES[nextCity];
    setPickupLabel(cfg.landmarks[0].name);
    setPickupCoords({ lat: cfg.landmarks[0].lat, lng: cfg.landmarks[0].lng });
    setDropoffLabel(cfg.landmarks[1].name);
    setDropoffCoords({ lat: cfg.landmarks[1].lat, lng: cfg.landmarks[1].lng });
    setPinMode(null);
  };

  useEffect(() => {
    if (!activeRide) setShowPayment(false);
  }, [activeRide?.id]);

  const estimate = useMemo(() => {
    const distanceKm = haversineKm(pickupCoords, dropoffCoords);
    const durationMin = estimateDurationMin(distanceKm);
    return computeFare({ distanceKm, durationMin, surge, city, tariffs });
  }, [pickupCoords, dropoffCoords, surge, city, tariffs]);

  const handleMapSelect = (lat: number, lng: number, nearestLandmark?: string) => {
    const mode = pinMode ?? 'dropoff';
    const label = nearestLandmark || `Pinned (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
    if (mode === 'pickup') {
      setPickupCoords({ lat, lng });
      setPickupLabel(label);
    } else {
      setDropoffCoords({ lat, lng });
      setDropoffLabel(label);
    }
    setPinMode(null);
  };

  const handleUseBrowserGeo = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const { bounds } = cityConfig;
        const inCityBounds =
          latitude >= bounds.minLat &&
          latitude <= bounds.maxLat &&
          longitude >= bounds.minLng &&
          longitude <= bounds.maxLng;
        if (inCityBounds) {
          setPickupCoords({ lat: Number(latitude.toFixed(5)), lng: Number(longitude.toFixed(5)) });
          setPickupLabel('Current GPS Location');
        } else {
          setPickupCoords({ lat: cityConfig.center.lat, lng: cityConfig.center.lng });
          setPickupLabel(`${cityConfig.name} Center (GPS Sync)`);
        }
        setError(null);
      },
      () => {
        setError('Unable to access GPS location; select a landmark or click the map.');
      }
    );
  };

  const handleRequestRide = async () => {
    if (!profile.identityVerified || !profile.phoneNumber) {
      setError(
        'Confirm your mobile phone number, email, and profile photo or valid ID before requesting a ride.'
      );
      setShowIdentity(true);
      return;
    }
    if (!pickupLabel.trim() || !dropoffLabel.trim()) {
      setError('Enter both pickup and dropoff locations.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await createRideRequest({
        riderId: profile.uid,
        riderName: profile.name,
        pickup: pickupLabel.trim(),
        dropoff: dropoffLabel.trim(),
        pickupLat: pickupCoords.lat,
        pickupLng: pickupCoords.lng,
        dropoffLat: dropoffCoords.lat,
        dropoffLng: dropoffCoords.lng,
        city,
        distanceKm: estimate.distanceKm,
        durationMin: estimate.durationMin,
        surge,
        fareCents: estimate.totalCents,
        commissionCents: estimate.commissionCents,
        driverPayoutCents: estimate.driverPayoutCents,
        fareBreakdown: estimate.breakdown,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to request ride.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRide = async () => {
    if (!activeRide) return;
    setSubmitting(true);
    setError(null);
    try {
      await cancelRideRequest(activeRide.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to cancel ride.');
    } finally {
      setSubmitting(false);
    }
  };

  const mapCity = activeRide ? activeRide.city : city;
  const mapPickup = activeRide
    ? { lat: activeRide.pickupLat, lng: activeRide.pickupLng, label: activeRide.pickup }
    : { ...pickupCoords, label: pickupLabel };
  const mapDropoff = activeRide
    ? { lat: activeRide.dropoffLat, lng: activeRide.dropoffLng, label: activeRide.dropoff }
    : { ...dropoffCoords, label: dropoffLabel };
  const mapDriver =
    activeRide && activeRide.driverLat != null && activeRide.driverLng != null
      ? { lat: activeRide.driverLat, lng: activeRide.driverLng }
      : null;

  const activeStepIdx = activeRide
    ? RIDE_STEPS.findIndex((s) => s.key === activeRide.status)
    : -1;

  if (showIdentity) {
    return (
      <div className="space-y-6">
        <IdentityVerificationPanel
          profile={profile}
          role="rider"
          verification={identityVerification}
          onBack={() => setShowIdentity(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3.5">
          {profile.profilePhotoUrl ? (
            <img
              src={profile.profilePhotoUrl}
              alt={profile.name}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-slate-200 text-slate-700 font-bold text-sm flex items-center justify-center shrink-0">
              {profile.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Request a Ride</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {onlineDrivers.filter((d) => d.city === mapCity).length} verified drivers online in{' '}
              {tariffs.cities[mapCity]?.label ?? CITIES[mapCity].name} ·{' '}
              {profile.phoneNumber ? `${profile.phoneNumber} · ` : ''}
              {profile.identityVerified && profile.phoneNumber
                ? 'Rider verified'
                : 'Phone & photo/ID verification required'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl" role="group" aria-label="City tariff">
            {(['accra', 'default', 'nyc', 'lagos'] as CityKey[]).map((k) => (
              <button
                key={k}
                type="button"
                disabled={Boolean(activeRide)}
                onClick={() => handleCityChange(k)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  city === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                } disabled:opacity-50`}
              >
                {tariffs.cities[k]?.label ?? CITIES[k].name}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowIdentity(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              profile.identityVerified
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/70'
                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            {profile.identityVerified ? (
              <ShieldCheck className="w-3.5 h-3.5" />
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
            <span>{profile.identityVerified ? 'ID Verified' : 'Verify photo / ID'}</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToDriver}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Switch to Driver Mode
          </button>
        </div>
      </div>

      {(!profile.identityVerified || !profile.phoneNumber) && !activeRide && (
        <div className="bg-white border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-slate-900">
                Phone number, email &amp; photo/ID verification required
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {profile.identityStatus === 'pending' && profile.phoneNumber
                  ? `Your phone (${profile.phoneNumber}), email (${profile.email}), and photo/ID are awaiting admin confirmation.`
                  : 'Confirm your mobile phone number, verified email, and profile picture or valid government ID so drivers know rides come from verified passengers.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIdentity(true)}
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            {profile.identityStatus === 'pending' ? 'View submission' : 'Complete verification'}
          </button>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Control Column */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-6">
          {!activeRide ? (
            <>
              <div className="space-y-4">
                {/* Pickup */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="pickup-input" className="text-xs font-semibold text-slate-700">
                      Pickup location
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleUseBrowserGeo}
                        className="text-xs font-medium text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Use GPS
                      </button>
                      <button
                        type="button"
                        onClick={() => setPinMode(pinMode === 'pickup' ? null : 'pickup')}
                        className={`text-xs font-medium whitespace-nowrap ${
                          pinMode === 'pickup'
                            ? 'text-slate-900 underline'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {pinMode === 'pickup' ? 'Cancel pin' : 'Pin on map'}
                      </button>
                    </div>
                  </div>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-teal-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="pickup-input"
                      type="text"
                      value={pickupLabel}
                      onChange={(e) => setPickupLabel(e.target.value)}
                      placeholder="Enter pickup address or select landmark"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                  </div>
                </div>

                {/* Dropoff */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="dropoff-input" className="text-xs font-semibold text-slate-700">
                      Dropoff location
                    </label>
                    <button
                      type="button"
                      onClick={() => setPinMode(pinMode === 'dropoff' ? null : 'dropoff')}
                      className={`text-xs font-medium whitespace-nowrap ${
                        pinMode === 'dropoff'
                          ? 'text-slate-900 underline'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {pinMode === 'dropoff' ? 'Cancel pin' : 'Pin on map'}
                    </button>
                  </div>
                  <div className="relative">
                    <Navigation className="w-4 h-4 text-red-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="dropoff-input"
                      type="text"
                      value={dropoffLabel}
                      onChange={(e) => setDropoffLabel(e.target.value)}
                      placeholder="Where to?"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                  </div>
                </div>

                {/* Quick Landmarks */}
                <div className="pt-1">
                  <p className="text-xs font-medium text-slate-500 mb-2">
                    Quick destination presets
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {cityConfig.landmarks.slice(0, 4).map((lm) => (
                      <button
                        key={lm.name}
                        type="button"
                        onClick={() => {
                          setDropoffLabel(lm.name);
                          setDropoffCoords({ lat: lm.lat, lng: lm.lng });
                        }}
                        className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-teal-700 hover:bg-teal-50/40 transition-colors"
                      >
                        <div className="text-xs font-semibold text-slate-800 truncate">{lm.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{lm.area}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Surge Pricing Selector */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-4">
                  <span className="text-xs font-semibold text-slate-700">Demand multiplier</span>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {[1.0, 1.25, 1.5, 2.0].map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => setSurge(mult)}
                        className={`px-2.5 py-1 text-xs font-mono-nums font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          surge === mult
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {mult.toFixed(2).replace(/\.00$/, '.0')}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Fare Breakdown */}
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-slate-500">Estimated fare</span>
                    <span className="text-2xl font-bold font-mono-nums text-slate-900">
                      {formatCents(estimate.totalCents)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 font-mono-nums">
                    <span>
                      {estimate.distanceKm.toFixed(2)} km · {estimate.durationMin} min
                    </span>
                    <span>
                      Base {formatCents(estimate.breakdown.base)} · Fee{' '}
                      {formatCents(estimate.breakdown.bookingFee)}
                    </span>
                  </div>
                </div>
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-700" role="alert">
                  {error}
                </p>
              )}

              {!profile.identityVerified ? (
                <button
                  type="button"
                  onClick={() => setShowIdentity(true)}
                  className="w-full py-3 px-5 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {profile.identityStatus === 'pending'
                      ? 'Verification pending approval'
                      : 'Verify photo or ID to request'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRequestRide}
                  disabled={submitting}
                  className="w-full py-3 px-5 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>{submitting ? 'Requesting ride...' : 'Request ride'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </>
          ) : (
            /* Active Ride Live Status View */
            <div className="space-y-5 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-xs text-slate-500 font-mono-nums">
                      Trip {activeRide.id.slice(0, 8)} · {CITIES[activeRide.city].name}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5 capitalize">
                      {activeRide.status.replace('_', ' ')}
                    </h2>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold font-mono-nums text-slate-900">
                      {formatCents(activeRide.fareCents)}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-nums">
                      {activeRide.distanceKm.toFixed(2)} km · {activeRide.durationMin} min
                    </div>
                  </div>
                </div>

                {/* Progress Steps */}
                <div className="space-y-2.5 py-1">
                  {RIDE_STEPS.map((step, idx) => {
                    const reached = idx <= activeStepIdx;
                    const current = idx === activeStepIdx;
                    return (
                      <div key={step.key} className="flex items-center gap-3 text-sm">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            reached
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-100 text-slate-400 border border-slate-200'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span
                          className={
                            current
                              ? 'font-semibold text-slate-900'
                              : reached
                              ? 'text-slate-700'
                              : 'text-slate-400'
                          }
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Route & Driver details */}
                <div className="pt-4 border-t border-slate-100 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Pickup</span>
                    <span className="font-medium text-slate-900 truncate max-w-[220px]">
                      {activeRide.pickup}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Dropoff</span>
                    <span className="font-medium text-slate-900 truncate max-w-[220px]">
                      {activeRide.dropoff}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Driver</span>
                    <span className="font-medium text-slate-900">
                      {activeRide.driverName || 'Waiting for acceptance'}
                    </span>
                  </div>
                </div>
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-700" role="alert">
                  {error}
                </p>
              )}

              <div className="space-y-2.5 pt-2">
                {activeRide.status === 'completed' && activeRide.paymentStatus === 'unpaid' && (
                  <button
                    type="button"
                    onClick={() => setShowPayment(true)}
                    className="w-full py-3 px-5 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <CreditCard className="w-4 h-4" />
                    Pay fare ({formatCents(activeRide.fareCents)})
                  </button>
                )}

                {activeRide.status === 'completed' && activeRide.paymentStatus === 'paid' && (
                  <div className="w-full py-3 px-4 rounded-xl bg-emerald-50 text-emerald-800 text-sm font-semibold flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Trip paid and settled
                  </div>
                )}

                {(activeRide.status === 'requested' ||
                  activeRide.status === 'accepted' ||
                  activeRide.status === 'arrived') && (
                  <button
                    type="button"
                    onClick={handleCancelRide}
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <XCircle className="w-4 h-4 text-rose-600" />
                    Cancel ride
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Map Viewport */}
        <div className="lg:col-span-7 min-h-[420px] lg:min-h-[540px]">
          <CityMap
            city={mapCity}
            pickup={mapPickup}
            dropoff={mapDropoff}
            driverPos={mapDriver}
            onlineDrivers={onlineDrivers.filter((d) => d.city === mapCity)}
            pinMode={activeRide ? null : pinMode}
            accentColor="teal"
            onSelectPoint={activeRide ? undefined : handleMapSelect}
          />
        </div>
      </div>

      {showPayment && activeRide && (
        <PaymentModal
          ride={activeRide}
          onClose={() => setShowPayment(false)}
          onPaid={() => setShowPayment(false)}
        />
      )}
    </div>
  );
}
