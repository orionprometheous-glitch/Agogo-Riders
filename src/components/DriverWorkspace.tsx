import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Navigation,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { CITIES, formatCents } from '../lib/fare';
import {
  acceptRideOffer,
  setStripeConnected,
  toggleDriverAvailability,
  updateDriverPosition,
  updateRideProgress,
} from '../lib/rideService';
import type {
  CityKey,
  DriverDocument,
  DriverProfile,
  IdentityVerification,
  Ride,
  TariffConfig,
  UserProfile,
} from '../types/rideapp';
import { CityMap } from './CityMap';
import { DriverDocumentsPanel } from './DriverDocumentsPanel';
import { IdentityVerificationPanel } from './IdentityVerificationPanel';

interface DriverWorkspaceProps {
  profile: UserProfile;
  driverProfile: DriverProfile;
  identityVerification: IdentityVerification | null;
  tariffs: TariffConfig;
  documents: DriverDocument[];
  openOffers: Ride[];
  activeDriverRide: Ride | null;
  completedDriverRides: Ride[];
  onSwitchToRider: () => void;
}

export function DriverWorkspace({
  profile,
  driverProfile,
  identityVerification,
  tariffs,
  documents,
  openOffers,
  activeDriverRide,
  completedDriverRides,
  onSwitchToRider,
}: DriverWorkspaceProps) {
  const [showDocs, setShowDocs] = useState(false);
  const [showIdentity, setShowIdentity] = useState(false);
  const [declinedIds, setDeclinedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFullyVerified = Boolean(driverProfile.verified && profile.identityVerified);

  const visibleOffers = openOffers.filter((r) => !declinedIds.has(r.id));
  const totalEarningsCents = completedDriverRides.reduce(
    (sum, r) => sum + (r.driverPayoutCents ?? 0),
    0
  );

  const handleToggleOnline = async () => {
    if (!profile.identityVerified || !profile.phoneNumber) {
      setError('Phone number, email, and photo or valid ID verification must be approved before going online.');
      setShowIdentity(true);
      return;
    }
    if (!driverProfile.verified) {
      setError('Verification required: approve all 4 vehicle documents before going online.');
      setShowDocs(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await toggleDriverAvailability(
        driverProfile.driverId,
        !driverProfile.online,
        driverProfile.lat,
        driverProfile.lng,
        driverProfile.city
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update driver availability.');
    } finally {
      setBusy(false);
    }
  };

  const handleCitySelect = async (city: CityKey) => {
    const center = CITIES[city].center;
    setBusy(true);
    setError(null);
    try {
      await toggleDriverAvailability(
        driverProfile.driverId,
        driverProfile.online,
        center.lat,
        center.lng,
        city
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update city hub.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptOffer = async (ride: Ride) => {
    if (!profile.identityVerified || !profile.phoneNumber) {
      setError('Your phone number, email, and photo or valid ID must be verified before accepting rides.');
      setShowIdentity(true);
      return;
    }
    if (!driverProfile.verified) {
      setError('Driver vehicle documents must be verified before accepting rides.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await acceptRideOffer({
        rideId: ride.id,
        driverId: driverProfile.driverId,
        driverName: profile.name,
        driverLat: driverProfile.lat,
        driverLng: driverProfile.lng,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ride could not be accepted.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeclineOffer = (rideId: string) => {
    setDeclinedIds((prev) => new Set(prev).add(rideId));
  };

  const handleAdvanceStatus = async () => {
    if (!activeDriverRide) return;
    const nextMap: Record<string, 'arrived' | 'in_progress' | 'completed'> = {
      accepted: 'arrived',
      arrived: 'in_progress',
      in_progress: 'completed',
    };
    const nextStatus = nextMap[activeDriverRide.status];
    if (!nextStatus) return;

    let nextLat = activeDriverRide.driverLat ?? driverProfile.lat;
    let nextLng = activeDriverRide.driverLng ?? driverProfile.lng;
    if (nextStatus === 'arrived') {
      nextLat = activeDriverRide.pickupLat;
      nextLng = activeDriverRide.pickupLng;
    } else if (nextStatus === 'completed') {
      nextLat = activeDriverRide.dropoffLat;
      nextLng = activeDriverRide.dropoffLng;
    }

    setBusy(true);
    setError(null);
    try {
      await updateRideProgress({
        rideId: activeDriverRide.id,
        status: nextStatus,
        driverLat: nextLat,
        driverLng: nextLng,
      });
      await updateDriverPosition(driverProfile.driverId, nextLat, nextLng);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update trip status.');
    } finally {
      setBusy(false);
    }
  };

  const handleStepGpsAlongRoute = async () => {
    if (!activeDriverRide) return;
    const currLat = activeDriverRide.driverLat ?? driverProfile.lat;
    const currLng = activeDriverRide.driverLng ?? driverProfile.lng;
    const targetLat =
      activeDriverRide.status === 'accepted'
        ? activeDriverRide.pickupLat
        : activeDriverRide.dropoffLat;
    const targetLng =
      activeDriverRide.status === 'accepted'
        ? activeDriverRide.pickupLng
        : activeDriverRide.dropoffLng;

    const nextLat = Number((currLat + (targetLat - currLat) * 0.45).toFixed(5));
    const nextLng = Number((currLng + (targetLng - currLng) * 0.45).toFixed(5));

    setBusy(true);
    setError(null);
    try {
      await updateRideProgress({
        rideId: activeDriverRide.id,
        status: activeDriverRide.status as 'accepted' | 'arrived' | 'in_progress',
        driverLat: nextLat,
        driverLng: nextLng,
      });
      await updateDriverPosition(driverProfile.driverId, nextLat, nextLng);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to send GPS telemetry.');
    } finally {
      setBusy(false);
    }
  };

  const handleMapPositionMove = async (lat: number, lng: number) => {
    setBusy(true);
    setError(null);
    try {
      await updateDriverPosition(driverProfile.driverId, lat, lng);
      if (
        activeDriverRide &&
        (activeDriverRide.status === 'accepted' ||
          activeDriverRide.status === 'arrived' ||
          activeDriverRide.status === 'in_progress')
      ) {
        await updateRideProgress({
          rideId: activeDriverRide.id,
          status: activeDriverRide.status,
          driverLat: lat,
          driverLng: lng,
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update position.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectPayouts = async () => {
    setBusy(true);
    setError(null);
    try {
      await setStripeConnected(profile.uid, !profile.stripeConnected);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update payout status.');
    } finally {
      setBusy(false);
    }
  };

  if (showIdentity) {
    return (
      <div className="space-y-6">
        <IdentityVerificationPanel
          profile={profile}
          role="driver"
          verification={identityVerification}
          onBack={() => setShowIdentity(false)}
        />
      </div>
    );
  }

  if (showDocs) {
    return (
      <div className="space-y-6">
        <DriverDocumentsPanel
          driverId={driverProfile.driverId}
          driverName={profile.name}
          verified={driverProfile.verified}
          documents={documents}
          onBack={() => setShowDocs(false)}
        />
      </div>
    );
  }

  const nextActionLabel: Record<string, string> = {
    accepted: 'Mark arrived at pickup',
    arrived: 'Start trip',
    in_progress: 'Complete trip',
  };

  const mapCity = activeDriverRide ? activeDriverRide.city : driverProfile.city;
  const mapPickup = activeDriverRide
    ? { lat: activeDriverRide.pickupLat, lng: activeDriverRide.pickupLng, label: activeDriverRide.pickup }
    : visibleOffers[0]
    ? { lat: visibleOffers[0].pickupLat, lng: visibleOffers[0].pickupLng, label: visibleOffers[0].pickup }
    : { lat: driverProfile.lat, lng: driverProfile.lng, label: 'Driver Position' };
  const mapDropoff = activeDriverRide
    ? { lat: activeDriverRide.dropoffLat, lng: activeDriverRide.dropoffLng, label: activeDriverRide.dropoff }
    : visibleOffers[0]
    ? { lat: visibleOffers[0].dropoffLat, lng: visibleOffers[0].dropoffLng, label: visibleOffers[0].dropoff }
    : {
        lat: CITIES[driverProfile.city].landmarks[1].lat,
        lng: CITIES[driverProfile.city].landmarks[1].lng,
        label: CITIES[driverProfile.city].landmarks[1].name,
      };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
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
            <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-800 font-bold text-sm flex items-center justify-center shrink-0">
              {profile.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Driver Dispatch</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {profile.phoneNumber ? `${profile.phoneNumber} · ` : ''}
              {profile.identityVerified && profile.phoneNumber
                ? 'Photo/ID verified'
                : 'Phone & photo/ID verification pending'}{' '}
              · {driverProfile.verified ? 'Docs approved' : 'Docs pending'} ·{' '}
              {driverProfile.online ? 'Online' : 'Offline'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl" role="group" aria-label="Driver city hub">
            {(['accra', 'default', 'nyc', 'lagos'] as CityKey[]).map((k) => (
              <button
                key={k}
                type="button"
                disabled={busy}
                onClick={() => handleCitySelect(k)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  driverProfile.city === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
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
            <UserCheck className="w-3.5 h-3.5" />
            <span>{profile.identityVerified ? 'ID Verified' : 'Verify photo / ID'}</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToRider}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Switch to Rider Mode
          </button>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Dispatch status</div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              {driverProfile.online ? 'Online' : 'Offline'}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleToggleOnline}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              driverProfile.online
                ? 'bg-slate-900 text-white hover:bg-slate-800'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
            } disabled:opacity-50`}
          >
            {driverProfile.online ? 'Go offline' : 'Go online'}
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Completed earnings</div>
          <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
            {formatCents(totalEarningsCents)}
          </div>
          <div className="text-xs text-slate-500 font-mono-nums mt-1">
            {completedDriverRides.length} trips · {Math.max(0, 100 - tariffs.commissionPct)}% driver share
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">Compliance</div>
            <div className="text-sm font-bold text-slate-900 mt-1 inline-flex items-center gap-1.5">
              {driverProfile.verified ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Verified</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <span>{documents.length} uploaded</span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowDocs(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            Documents
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">Payouts</div>
            <div className="text-sm font-bold text-slate-900 mt-1 inline-flex items-center gap-1.5">
              {profile.stripeConnected ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Stripe active</span>
                </>
              ) : (
                <span>Not connected</span>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleConnectPayouts}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {profile.stripeConnected ? 'Connected' : 'Set up'}
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-700" role="alert">
          {error}
        </p>
      )}

      {/* Main Dispatch Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          {activeDriverRide ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                <div>
                  <div className="text-xs text-slate-500 font-mono-nums">
                    Active Trip {activeDriverRide.id.slice(0, 8)}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5 capitalize">
                    {activeDriverRide.status.replace('_', ' ')}
                  </h2>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold font-mono-nums text-amber-700">
                    {formatCents(activeDriverRide.driverPayoutCents)}
                  </div>
                  <div className="text-xs text-slate-500">Driver payout</div>
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Passenger</span>
                  <span className="font-medium text-slate-900">{activeDriverRide.riderName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Pickup</span>
                  <span className="font-medium text-slate-900 truncate max-w-[220px]">
                    {activeDriverRide.pickup}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Dropoff</span>
                  <span className="font-medium text-slate-900 truncate max-w-[220px]">
                    {activeDriverRide.dropoff}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Distance · ETA</span>
                  <span className="font-mono-nums text-slate-900">
                    {activeDriverRide.distanceKm.toFixed(2)} km · {activeDriverRide.durationMin} min
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                {nextActionLabel[activeDriverRide.status] && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAdvanceStatus}
                    className="w-full py-3 px-4 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  >
                    {nextActionLabel[activeDriverRide.status]}
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStepGpsAlongRoute}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-3.5 h-3.5 text-amber-600" />
                  Send GPS movement update
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-lg font-bold text-slate-900">Incoming Ride Requests</h2>
                <span className="text-xs font-mono-nums text-slate-500">
                  {visibleOffers.length} open
                </span>
              </div>

              {!isFullyVerified && (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                  <p className="text-xs font-semibold text-amber-900">
                    Driver anti-fraud verification required
                  </p>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    Both a verified profile photo / valid government ID and 4 approved vehicle
                    documents are required to go online and accept rides.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {!profile.identityVerified && (
                      <button
                        type="button"
                        onClick={() => setShowIdentity(true)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors"
                      >
                        Verify photo / ID
                      </button>
                    )}
                    {!driverProfile.verified && (
                      <button
                        type="button"
                        onClick={() => setShowDocs(true)}
                        className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-amber-900 text-xs font-bold hover:bg-amber-50 transition-colors"
                      >
                        Open vehicle documents
                      </button>
                    )}
                  </div>
                </div>
              )}

              {visibleOffers.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-700">No open ride offers</p>
                  <p className="text-xs text-slate-500">
                    Requested trips from riders appear here in real time.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {visibleOffers.map((offer) => (
                    <div key={offer.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {offer.pickup} → {offer.dropoff}
                          </div>
                          <div className="text-xs text-slate-500 font-mono-nums mt-0.5">
                            {offer.riderName} · {offer.distanceKm.toFixed(2)} km ·{' '}
                            {offer.durationMin} min · {CITIES[offer.city].name}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold font-mono-nums text-amber-700">
                            {formatCents(offer.driverPayoutCents)}
                          </div>
                          <div className="text-[11px] text-slate-500">Payout</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy || !isFullyVerified}
                          onClick={() => handleAcceptOffer(offer)}
                          className="flex-1 py-2 px-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                        >
                          Accept ride
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeclineOffer(offer.id)}
                          className="flex-1 py-2 px-3 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Driver Map */}
        <div className="lg:col-span-7 min-h-[420px] lg:min-h-[520px]">
          <CityMap
            city={mapCity}
            pickup={mapPickup}
            dropoff={mapDropoff}
            driverPos={{
              lat: activeDriverRide?.driverLat ?? driverProfile.lat,
              lng: activeDriverRide?.driverLng ?? driverProfile.lng,
            }}
            accentColor="amber"
            onSelectPoint={handleMapPositionMove}
          />
        </div>
      </div>
    </div>
  );
}
