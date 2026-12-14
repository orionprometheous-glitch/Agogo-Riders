import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Edit3,
  FileCheck2,
  RotateCcw,
  Save,
  X,
  XCircle,
} from 'lucide-react';
import { CITIES, DEFAULT_TARIFF_CONFIG, formatCents } from '../lib/fare';
import {
  adminUpdateDriverProfile,
  adminUpdateRide,
  adminUpdateUserProfile,
  reviewDriverDocument,
  reviewIdentityVerification,
  saveTariffConfig,
} from '../lib/rideService';
import type {
  CityKey,
  CityTariff,
  DriverDocument,
  DriverProfile,
  IdentityVerification,
  Payment,
  Ride,
  RideStatus,
  Role,
  TariffConfig,
  UserProfile,
} from '../types/rideapp';

interface AdminWorkspaceProps {
  adminEmail: string;
  tariffs: TariffConfig;
  documents: DriverDocument[];
  identityVerifications: IdentityVerification[];
  drivers: DriverProfile[];
  users: UserProfile[];
  rides: Ride[];
  payments: Payment[];
}

type AdminSection = 'tariffs' | 'rides' | 'people' | 'documents';

const CITY_KEYS: CityKey[] = ['accra', 'default', 'nyc', 'lagos'];

export function AdminWorkspace({
  adminEmail,
  tariffs,
  documents,
  identityVerifications,
  drivers,
  users,
  rides,
  payments,
}: AdminWorkspaceProps) {
  const [section, setSection] = useState<AdminSection>('tariffs');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [idNotes, setIdNotes] = useState<Record<string, string>>({});
  const [docFilter, setDocFilter] = useState<'pending' | 'all'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Tariff editor state (stored in GHS decimals for clean editing)
  const [commissionPct, setCommissionPct] = useState<string>(String(tariffs.commissionPct));
  const [cityEdits, setCityEdits] = useState<Record<CityKey, CityTariff>>(tariffs.cities);

  useEffect(() => {
    setCommissionPct(String(tariffs.commissionPct));
    setCityEdits(tariffs.cities);
  }, [tariffs]);

  // Ride editor modal state
  const [editingRide, setEditingRide] = useState<Ride | null>(null);
  const [rideForm, setRideForm] = useState({
    pickup: '',
    dropoff: '',
    status: 'requested' as RideStatus,
    paymentStatus: 'unpaid' as 'unpaid' | 'paid',
    fareGhs: '0.00',
    surge: '1.0',
    driverId: '',
  });

  // Driver inline edit drafts
  const [driverEdits, setDriverEdits] = useState<
    Record<string, { driverName: string; verified: boolean; online: boolean; city: CityKey }>
  >({});

  // User inline edit drafts
  const [userEdits, setUserEdits] = useState<
    Record<
      string,
      {
        name: string;
        phoneNumber: string;
        activeRole: Role;
        stripeConnected: boolean;
        identityVerified: boolean;
      }
    >
  >({});

  const showSuccess = (msg: string) => {
    setError(null);
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3000);
  };

  // --- Tariff Actions ---
  const updateCityField = (
    city: CityKey,
    field: keyof CityTariff,
    rawVal: string
  ) => {
    setCityEdits((prev) => {
      const current = prev[city] ?? DEFAULT_TARIFF_CONFIG.cities[city];
      if (field === 'label') {
        return { ...prev, [city]: { ...current, label: rawVal } };
      }
      const num = parseFloat(rawVal);
      const pesewas = Number.isFinite(num) ? Math.max(0, Math.round(num * 100)) : 0;
      return { ...prev, [city]: { ...current, [field]: pesewas } };
    });
  };

  const handleSaveTariffs = async () => {
    setBusyId('tariffs');
    setError(null);
    try {
      const pct = parseFloat(commissionPct);
      await saveTariffConfig({
        commissionPct: Number.isFinite(pct) ? pct : 20,
        cities: cityEdits,
        updatedBy: adminEmail,
      });
      showSuccess('Tariff configuration saved in Ghana Cedis (GH₵).');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save tariffs.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetTariffs = async () => {
    setCityEdits(DEFAULT_TARIFF_CONFIG.cities);
    setCommissionPct(String(DEFAULT_TARIFF_CONFIG.commissionPct));
    setBusyId('tariffs');
    setError(null);
    try {
      await saveTariffConfig({
        commissionPct: DEFAULT_TARIFF_CONFIG.commissionPct,
        cities: DEFAULT_TARIFF_CONFIG.cities,
        updatedBy: adminEmail,
      });
      showSuccess('Tariffs reset to Ghana Cedis defaults.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reset tariffs.');
    } finally {
      setBusyId(null);
    }
  };

  // --- Ride Editing Actions ---
  const openRideEditor = (ride: Ride) => {
    setEditingRide(ride);
    setRideForm({
      pickup: ride.pickup,
      dropoff: ride.dropoff,
      status: ride.status,
      paymentStatus: ride.paymentStatus,
      fareGhs: (ride.fareCents / 100).toFixed(2),
      surge: ride.surge.toFixed(2),
      driverId: ride.driverId ?? '',
    });
  };

  const handleSaveRideEdit = async () => {
    if (!editingRide) return;
    setBusyId(editingRide.id);
    setError(null);
    try {
      const fareVal = parseFloat(rideForm.fareGhs);
      const fareCents = Number.isFinite(fareVal) ? Math.max(0, Math.round(fareVal * 100)) : editingRide.fareCents;
      const pct = Math.min(50, Math.max(0, tariffs.commissionPct)) / 100;
      const commissionCents = Math.round(fareCents * pct);
      const driverPayoutCents = fareCents - commissionCents;
      const assignedDriver = drivers.find((d) => d.driverId === rideForm.driverId);

      await adminUpdateRide(editingRide.id, {
        pickup: rideForm.pickup,
        dropoff: rideForm.dropoff,
        status: rideForm.status,
        paymentStatus: rideForm.paymentStatus,
        fareCents,
        commissionCents,
        driverPayoutCents,
        surge: parseFloat(rideForm.surge) || 1,
        driverId: assignedDriver ? assignedDriver.driverId : null,
        driverName: assignedDriver ? assignedDriver.driverName : null,
      });
      setEditingRide(null);
      showSuccess(`Ride ${editingRide.id.slice(0, 8)} updated.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update ride.');
    } finally {
      setBusyId(null);
    }
  };

  // --- Driver Editing Actions ---
  const getDriverDraft = (d: DriverProfile) =>
    driverEdits[d.driverId] ?? {
      driverName: d.driverName,
      verified: d.verified,
      online: d.online,
      city: d.city,
    };

  const setDriverDraft = (
    driverId: string,
    base: DriverProfile,
    patch: Partial<{ driverName: string; verified: boolean; online: boolean; city: CityKey }>
  ) => {
    setDriverEdits((prev) => ({
      ...prev,
      [driverId]: { ...getDriverDraft(base), ...patch },
    }));
  };

  const handleSaveDriver = async (d: DriverProfile) => {
    const draft = getDriverDraft(d);
    setBusyId(`drv-${d.driverId}`);
    setError(null);
    try {
      await adminUpdateDriverProfile(d.driverId, draft);
      showSuccess(`Driver ${draft.driverName} saved.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update driver.');
    } finally {
      setBusyId(null);
    }
  };

  // --- User Editing Actions ---
  const getUserDraft = (u: UserProfile) =>
    userEdits[u.uid] ?? {
      name: u.name,
      phoneNumber: u.phoneNumber ?? '',
      activeRole: u.activeRole,
      stripeConnected: u.stripeConnected,
      identityVerified: Boolean(u.identityVerified),
    };

  const setUserDraft = (
    uid: string,
    base: UserProfile,
    patch: Partial<{
      name: string;
      phoneNumber: string;
      activeRole: Role;
      stripeConnected: boolean;
      identityVerified: boolean;
    }>
  ) => {
    setUserEdits((prev) => ({
      ...prev,
      [uid]: { ...getUserDraft(base), ...patch },
    }));
  };

  const handleSaveUser = async (u: UserProfile) => {
    const draft = getUserDraft(u);
    setBusyId(`usr-${u.uid}`);
    setError(null);
    try {
      await adminUpdateUserProfile(u.uid, draft);
      showSuccess(`Account ${draft.name} saved.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update account.');
    } finally {
      setBusyId(null);
    }
  };

  // --- Document & Identity Review ---
  const handleReviewDoc = async (docItem: DriverDocument, status: 'approved' | 'rejected') => {
    setBusyId(docItem.id);
    setError(null);
    try {
      await reviewDriverDocument(docItem, status, notes[docItem.id] || '');
      showSuccess(`Document ${docItem.kind} ${status}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to review document.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewIdentity = async (
    item: IdentityVerification,
    status: 'approved' | 'rejected'
  ) => {
    setBusyId(`id-${item.uid}`);
    setError(null);
    try {
      await reviewIdentityVerification(item, status, idNotes[item.uid] || '');
      showSuccess(`Identity verification for ${item.userName} ${status}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to review identity verification.');
    } finally {
      setBusyId(null);
    }
  };

  const visibleDocs =
    docFilter === 'pending' ? documents.filter((d) => d.status === 'pending') : documents;
  const visibleIdentity =
    docFilter === 'pending'
      ? identityVerifications.filter((v) => v.status === 'pending')
      : identityVerifications;

  const grossVolumeCents = payments.reduce((sum, p) => sum + p.amountCents, 0);
  const commissionVolumeCents = payments.reduce((sum, p) => sum + p.commissionCents, 0);
  const driverPayoutVolumeCents = payments.reduce((sum, p) => sum + p.driverPayoutCents, 0);

  return (
    <div className="space-y-6">
      {/* Header & Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Admin Console &amp; Live Editor
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Edit Ghana Cedis (GH₵) tariffs, modify rides, manage drivers &amp; accounts, and verify
            documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {(
            [
              { key: 'tariffs', label: 'Tariffs & Pricing' },
              { key: 'rides', label: 'Edit Rides' },
              { key: 'people', label: 'Drivers & Users' },
              { key: 'documents', label: 'Verification Queue' },
            ] as { key: AdminSection; label: string }[]
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                section === item.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Pending verifications</div>
          <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
            {documents.filter((d) => d.status === 'pending').length +
              identityVerifications.filter((v) => v.status === 'pending').length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {users.filter((u) => u.identityVerified).length} IDs ·{' '}
            {drivers.filter((d) => d.verified).length} drivers verified
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Total rides</div>
          <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
            {rides.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {rides.filter((r) => r.status !== 'completed' && r.status !== 'cancelled').length} active
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Gross fare volume</div>
          <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
            {formatCents(grossVolumeCents)}
          </div>
          <div className="text-xs text-slate-500 font-mono-nums mt-1">
            {payments.length} settled payments
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Platform fee ({tariffs.commissionPct}%)
          </div>
          <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
            {formatCents(commissionVolumeCents)}
          </div>
          <div className="text-xs text-slate-500 font-mono-nums mt-1">
            Driver payouts: {formatCents(driverPayoutVolumeCents)}
          </div>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <p className="text-xs font-medium text-rose-700" role="alert">
          {error}
        </p>
      )}

      {/* SECTION 1: TARIFFS & PRICING EDITOR */}
      {section === 'tariffs' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                City Tariff &amp; Commission Editor (GH₵)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Changes update Rider fare estimates and Driver payout calculations immediately.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyId === 'tariffs'}
                onClick={handleResetTariffs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset defaults
              </button>
              <button
                type="button"
                disabled={busyId === 'tariffs'}
                onClick={handleSaveTariffs}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                {busyId === 'tariffs' ? 'Saving...' : 'Save tariff changes'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-slate-100">
            <label htmlFor="commission-pct" className="text-sm font-semibold text-slate-800">
              Platform commission rate (%)
            </label>
            <input
              id="commission-pct"
              type="number"
              min={0}
              max={50}
              step={1}
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className="w-24 px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
            <span className="text-xs text-slate-500">
              Drivers receive {Math.max(0, 100 - (parseFloat(commissionPct) || 0))}% of every fare.
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">City Hub</th>
                  <th className="py-2.5 pr-4">Display Name</th>
                  <th className="py-2.5 pr-4">Base (GH₵)</th>
                  <th className="py-2.5 pr-4">Per km (GH₵)</th>
                  <th className="py-2.5 pr-4">Per min (GH₵)</th>
                  <th className="py-2.5 pr-4">Minimum (GH₵)</th>
                  <th className="py-2.5">Booking Fee (GH₵)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {CITY_KEYS.map((key) => {
                  const row = cityEdits[key] ?? DEFAULT_TARIFF_CONFIG.cities[key];
                  return (
                    <tr key={key}>
                      <td className="py-3 pr-4 font-mono-nums text-xs font-semibold text-slate-700 uppercase">
                        {key}
                      </td>
                      <td className="py-3 pr-4">
                        <input
                          type="text"
                          value={row.label}
                          onChange={(e) => updateCityField(key, 'label', e.target.value)}
                          className="w-36 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900"
                        />
                      </td>
                      {(
                        [
                          'baseCents',
                          'perKmCents',
                          'perMinCents',
                          'minCents',
                          'bookingFeeCents',
                        ] as const
                      ).map((field) => (
                        <td key={field} className="py-3 pr-4 last:pr-0">
                          <input
                            type="number"
                            min={0}
                            step="0.50"
                            defaultValue={(row[field] / 100).toFixed(2)}
                            key={`${key}-${field}-${tariffs.cities[key]?.[field]}`}
                            onBlur={(e) => updateCityField(key, field, e.target.value)}
                            className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono-nums text-slate-900"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: RIDES EDITOR */}
      {section === 'rides' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-lg font-bold text-slate-900">All Rides &amp; Settlements</h2>
            <span className="text-xs font-mono-nums text-slate-500">{rides.length} trips</span>
          </div>

          {rides.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No rides recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 pr-4">Trip</th>
                    <th className="py-2.5 pr-4">City</th>
                    <th className="py-2.5 pr-4">Route</th>
                    <th className="py-2.5 pr-4">Driver</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4 text-right">Fare</th>
                    <th className="py-2.5 pr-4 text-right">Payment</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {rides.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4 font-mono-nums text-xs text-slate-600">
                        {r.id.slice(0, 8)}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-700 whitespace-nowrap">
                        {CITIES[r.city]?.name ?? r.city}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-900 max-w-[230px] truncate">
                        {r.pickup} → {r.dropoff}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 whitespace-nowrap">
                        {r.driverName || 'Unassigned'}
                      </td>
                      <td className="py-2.5 pr-4 capitalize text-slate-700 whitespace-nowrap">
                        {r.status.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatCents(r.fareCents)}
                      </td>
                      <td className="py-2.5 pr-4 text-right capitalize text-xs font-semibold text-slate-700">
                        {r.paymentStatus}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => openRideEditor(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: DRIVERS & USERS EDITOR */}
      {section === 'people' && (
        <div className="space-y-6">
          {/* Drivers Editor */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">Driver Fleet Controls</h2>
              <span className="text-xs font-mono-nums text-slate-500">
                {drivers.length} drivers
              </span>
            </div>

            {drivers.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No driver profiles yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Driver Name</th>
                      <th className="py-2.5 pr-4">City Hub</th>
                      <th className="py-2.5 pr-4">Verified</th>
                      <th className="py-2.5 pr-4">Online</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {drivers.map((d) => {
                      const draft = getDriverDraft(d);
                      return (
                        <tr key={d.driverId}>
                          <td className="py-2.5 pr-4">
                            <input
                              type="text"
                              value={draft.driverName}
                              onChange={(e) =>
                                setDriverDraft(d.driverId, d, { driverName: e.target.value })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 w-44"
                            />
                          </td>
                          <td className="py-2.5 pr-4">
                            <select
                              value={draft.city}
                              onChange={(e) =>
                                setDriverDraft(d.driverId, d, { city: e.target.value as CityKey })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 bg-white"
                            >
                              {CITY_KEYS.map((ck) => (
                                <option key={ck} value={ck}>
                                  {CITIES[ck].name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                setDriverDraft(d.driverId, d, { verified: !draft.verified })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                draft.verified
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {draft.verified ? 'Verified' : 'Unverified'}
                            </button>
                          </td>
                          <td className="py-2.5 pr-4">
                            <button
                              type="button"
                              disabled={!draft.verified}
                              onClick={() =>
                                setDriverDraft(d.driverId, d, { online: !draft.online })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-40 ${
                                draft.online
                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {draft.online ? 'Online' : 'Offline'}
                            </button>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              disabled={busyId === `drv-${d.driverId}`}
                              onClick={() => handleSaveDriver(d)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                            >
                              <Save className="w-3.5 h-3.5" />
                              Save
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Users Editor */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">User Accounts &amp; Roles</h2>
              <span className="text-xs font-mono-nums text-slate-500">{users.length} users</span>
            </div>

            {users.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No user records loaded.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Name</th>
                      <th className="py-2.5 pr-4">Phone</th>
                      <th className="py-2.5 pr-4">Email</th>
                      <th className="py-2.5 pr-4">Active Role</th>
                      <th className="py-2.5 pr-4">Photo / ID</th>
                      <th className="py-2.5 pr-4">Payouts</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {users.map((u) => {
                      const draft = getUserDraft(u);
                      return (
                        <tr key={u.uid}>
                          <td className="py-2.5 pr-4">
                            <input
                              type="text"
                              value={draft.name}
                              onChange={(e) => setUserDraft(u.uid, u, { name: e.target.value })}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 w-36"
                            />
                          </td>
                          <td className="py-2.5 pr-4">
                            <input
                              type="tel"
                              value={draft.phoneNumber}
                              onChange={(e) =>
                                setUserDraft(u.uid, u, { phoneNumber: e.target.value })
                              }
                              placeholder="+233 24 123 4567"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono-nums text-slate-900 w-36"
                            />
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-slate-600">{u.email}</td>
                          <td className="py-2.5 pr-4">
                            <select
                              value={draft.activeRole}
                              onChange={(e) =>
                                setUserDraft(u.uid, u, { activeRole: e.target.value as Role })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 bg-white"
                            >
                              <option value="rider">Rider</option>
                              <option value="driver">Driver</option>
                            </select>
                          </td>
                          <td className="py-2.5 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                setUserDraft(u.uid, u, {
                                  identityVerified: !draft.identityVerified,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                draft.identityVerified
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {draft.identityVerified ? 'Verified' : 'Unverified'}
                            </button>
                          </td>
                          <td className="py-2.5 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                setUserDraft(u.uid, u, {
                                  stripeConnected: !draft.stripeConnected,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                draft.stripeConnected
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {draft.stripeConnected ? 'Connected' : 'Pending'}
                            </button>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              disabled={busyId === `usr-${u.uid}`}
                              onClick={() => handleSaveUser(u)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                            >
                              <Save className="w-3.5 h-3.5" />
                              Save
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: IDENTITY & DOCUMENT VERIFICATION QUEUE */}
      {section === 'documents' && (
        <div className="space-y-6">
          {/* Rider & Driver Identity / Photo / ID Queue */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Rider &amp; Driver Photo / ID Verification Queue
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review submitted profile portraits and government IDs before unlocking rides or
                  dispatch.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setDocFilter('pending')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    docFilter === 'pending' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Pending
                </button>
                <button
                  type="button"
                  onClick={() => setDocFilter('all')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    docFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  All
                </button>
              </div>
            </div>

            {visibleIdentity.length === 0 ? (
              <div className="py-8 text-center space-y-1">
                <p className="text-sm font-medium text-slate-700">
                  No {docFilter === 'pending' ? 'pending' : ''} photo or ID submissions
                </p>
                <p className="text-xs text-slate-500">
                  Submissions from both riders and drivers appear here with live photo &amp; ID
                  previews.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleIdentity.map((item) => (
                  <div
                    key={item.uid}
                    className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-4 min-w-[260px]">
                      <div className="flex items-center gap-2 shrink-0">
                        {item.profilePhotoUrl && (
                          <img
                            src={item.profilePhotoUrl}
                            alt={`${item.userName} portrait`}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-full object-cover border border-slate-200 bg-slate-100"
                          />
                        )}
                        {item.idDocumentUrl && (
                          <img
                            src={item.idDocumentUrl}
                            alt={`${item.userName} ID`}
                            referrerPolicy="no-referrer"
                            className="w-20 h-12 rounded-lg object-cover border border-slate-200 bg-slate-100"
                          />
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {item.userName}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-xs text-slate-600 capitalize">
                            {item.roleAtSubmission}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span
                            className={`text-xs font-semibold capitalize ${
                              item.status === 'approved'
                                ? 'text-emerald-700'
                                : item.status === 'rejected'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600">
                          <span className="font-mono-nums font-medium text-slate-800">
                            {item.phoneNumber || 'No phone provided'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 mx-1.5">
                            ·
                          </span>
                          <span>{item.userEmail}</span>
                          <span aria-hidden="true" className="text-slate-300 mx-1.5">
                            ·
                          </span>
                          <span>
                            {item.idKind && item.idNumber
                              ? `${item.idKind.replace('_', ' ')}: ${item.idNumber}`
                              : 'Profile photo verification'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={idNotes[item.uid] ?? item.reviewerNote ?? ''}
                        onChange={(e) =>
                          setIdNotes((prev) => ({ ...prev, [item.uid]: e.target.value }))
                        }
                        placeholder="Reviewer note (optional)"
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-900 w-48 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                      />

                      <button
                        type="button"
                        disabled={busyId === `id-${item.uid}`}
                        onClick={() => handleReviewIdentity(item, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>

                      <button
                        type="button"
                        disabled={busyId === `id-${item.uid}`}
                        onClick={() => handleReviewIdentity(item, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Driver Vehicle Compliance Documents */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">Driver Vehicle Compliance Docs</h2>
            </div>

            {visibleDocs.length === 0 ? (
              <div className="py-8 text-center space-y-1">
                <p className="text-sm font-medium text-slate-700">Vehicle document queue is clear</p>
                <p className="text-xs text-slate-500">
                  Uploaded driver licenses, registrations, insurance certificates, and selfies appear
                  here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleDocs.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-[240px]">
                      <div className="flex items-center gap-2">
                        <FileCheck2 className="w-4 h-4 text-slate-400" />
                        <span className="text-sm font-semibold text-slate-900 capitalize">
                          {docItem.kind}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-sm text-slate-700">{docItem.driverName}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`text-xs font-semibold capitalize ${
                            docItem.status === 'approved'
                              ? 'text-emerald-700'
                              : docItem.status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {docItem.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 font-mono-nums">
                        {docItem.fileName} · Driver {docItem.driverId.slice(0, 8)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={notes[docItem.id] ?? docItem.reviewerNote ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [docItem.id]: e.target.value }))
                        }
                        placeholder="Reviewer note (optional)"
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-900 w-48 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                      />

                      <button
                        type="button"
                        disabled={busyId === docItem.id}
                        onClick={() => handleReviewDoc(docItem, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>

                      <button
                        type="button"
                        disabled={busyId === docItem.id}
                        onClick={() => handleReviewDoc(docItem, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* RIDE EDIT MODAL */}
      {editingRide && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-ride-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 id="edit-ride-title" className="text-lg font-bold text-slate-900">
                  Edit Ride {editingRide.id.slice(0, 8)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rider: {editingRide.riderName} · {CITIES[editingRide.city]?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRide(null)}
                aria-label="Close ride editor"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-slate-700">Pickup</label>
                <input
                  type="text"
                  value={rideForm.pickup}
                  onChange={(e) => setRideForm((p) => ({ ...p, pickup: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-slate-700">Dropoff</label>
                <input
                  type="text"
                  value={rideForm.dropoff}
                  onChange={(e) => setRideForm((p) => ({ ...p, dropoff: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Status</label>
                <select
                  value={rideForm.status}
                  onChange={(e) =>
                    setRideForm((p) => ({ ...p, status: e.target.value as RideStatus }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white"
                >
                  <option value="requested">Requested</option>
                  <option value="accepted">Accepted</option>
                  <option value="arrived">Arrived</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Payment status</label>
                <select
                  value={rideForm.paymentStatus}
                  onChange={(e) =>
                    setRideForm((p) => ({
                      ...p,
                      paymentStatus: e.target.value as 'unpaid' | 'paid',
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white"
                >
                  <option value="unpaid">Unpaid</option>
                  <option value="paid">Paid</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Fare (GH₵)</label>
                <input
                  type="number"
                  min={0}
                  step="0.50"
                  value={rideForm.fareGhs}
                  onChange={(e) => setRideForm((p) => ({ ...p, fareGhs: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-nums text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Surge multiplier</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  step="0.25"
                  value={rideForm.surge}
                  onChange={(e) => setRideForm((p) => ({ ...p, surge: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-nums text-slate-900"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-slate-700">Assigned driver</label>
                <select
                  value={rideForm.driverId}
                  onChange={(e) => setRideForm((p) => ({ ...p, driverId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white"
                >
                  <option value="">Unassigned</option>
                  {drivers.map((d) => (
                    <option key={d.driverId} value={d.driverId}>
                      {d.driverName} ({d.verified ? 'Verified' : 'Unverified'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingRide(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === editingRide.id}
                onClick={handleSaveRideEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {busyId === editingRide.id ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
