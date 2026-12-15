import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  auth,
  db,
  reportFirestoreError,
  logOut,
  OperationType,
  sendVerificationToUser,
} from './lib/firebase';
import { DEFAULT_TARIFF_CONFIG } from './lib/fare';
import { ensureUserAndDriverProfiles, setActiveRole } from './lib/rideService';
import type {
  DriverDocument,
  DriverProfile,
  IdentityVerification,
  Payment,
  Ride,
  TariffConfig,
  UserProfile,
  WorkspaceTab,
} from './types/rideapp';
import { AuthGate } from './components/AuthGate';
import { RiderWorkspace } from './components/RiderWorkspace';
import { DriverWorkspace } from './components/DriverWorkspace';
import { TripsHistoryView } from './components/TripsHistoryView';
import { AdminPortal } from './components/AdminPortal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

function tsMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function checkIsAdminPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/admin' || clean.startsWith('/admin/');
}

export default function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const isAdminRoute = checkIsAdminPath(pathname);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [driverProfile, setDriverProfile] = useState<DriverProfile | null>(null);
  const [tariffs, setTariffs] = useState<TariffConfig>(DEFAULT_TARIFF_CONFIG);
  const [tab, setTab] = useState<WorkspaceTab>('rider');

  const [onlineDrivers, setOnlineDrivers] = useState<DriverProfile[]>([]);
  const [riderRides, setRiderRides] = useState<Ride[]>([]);
  const [driverRides, setDriverRides] = useState<Ride[]>([]);
  const [openOffers, setOpenOffers] = useState<Ride[]>([]);
  const [myDocuments, setMyDocuments] = useState<DriverDocument[]>([]);
  const [myPayments, setMyPayments] = useState<Payment[]>([]);
  const [myIdentityVerification, setMyIdentityVerification] = useState<IdentityVerification | null>(
    null
  );

  const [emailVerifyTick, setEmailVerifyTick] = useState(0);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileRetryTick, setProfileRetryTick] = useState(0);

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      if (!u) {
        setUserProfile(null);
        setDriverProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid;
  const isEmailVerified = Boolean(firebaseUser?.emailVerified);

  useEffect(() => {
    if (!authReady || !uid || isAdminRoute || !isEmailVerified) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    let active = true;
    setProfileError(null);
    ensureUserAndDriverProfiles(currentUser)
      .then(({ userProfile: up, driverProfile: dp }) => {
        if (!active) return;
        setUserProfile(up);
        setDriverProfile(dp);
        setTab(up.activeRole === 'driver' ? 'driver' : 'rider');
        // Leave the registration URL once the account is ready.
        if (window.location.pathname.startsWith('/register')) {
          window.history.replaceState({}, '', '/');
          setPathname('/');
        }
      })
      .catch((err) => {
        console.error(err);
        if (!active) return;
        let message = err instanceof Error ? err.message : String(err);
        try {
          const parsed = JSON.parse(message);
          if (parsed && typeof parsed.error === 'string') message = parsed.error;
        } catch {
          // plain message
        }
        setProfileError(message || 'Unable to load your profile.');
      });
    return () => {
      active = false;
    };
  }, [authReady, uid, isAdminRoute, isEmailVerified, emailVerifyTick, profileRetryTick]);

  useEffect(() => {
    if (!authReady || !uid || isAdminRoute || !isEmailVerified) return;

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'config', 'tariffs'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as TariffConfig;
            setTariffs({
              id: 'tariffs',
              commissionPct: data.commissionPct ?? DEFAULT_TARIFF_CONFIG.commissionPct,
              cities: { ...DEFAULT_TARIFF_CONFIG.cities, ...(data.cities || {}) },
            });
          } else {
            setTariffs(DEFAULT_TARIFF_CONFIG);
          }
        },
        (err) => reportFirestoreError(err, OperationType.GET, 'config/tariffs')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) setUserProfile(snap.data() as UserProfile);
        },
        (err) => reportFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'driver_profiles', uid),
        (snap) => {
          if (snap.exists()) setDriverProfile(snap.data() as DriverProfile);
        },
        (err) => reportFirestoreError(err, OperationType.GET, `driver_profiles/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'driver_profiles'), where('online', '==', true), limit(50)),
        (snap) => {
          setOnlineDrivers(snap.docs.map((d) => d.data() as DriverProfile));
        },
        (err) => reportFirestoreError(err, OperationType.LIST, 'driver_profiles')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'rides'), where('riderId', '==', uid), limit(30)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as Ride);
          rows.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setRiderRides(rows);
        },
        (err) => reportFirestoreError(err, OperationType.LIST, 'rides')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'rides'), where('driverId', '==', uid), limit(30)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as Ride);
          rows.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setDriverRides(rows);
        },
        (err) => reportFirestoreError(err, OperationType.LIST, 'rides')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'rides'), where('status', '==', 'requested'), limit(25)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as Ride);
          rows.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setOpenOffers(rows);
        },
        (err) => reportFirestoreError(err, OperationType.LIST, 'rides')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'driver_documents'), where('driverId', '==', uid), limit(30)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as DriverDocument);
          rows.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setMyDocuments(rows);
        },
        (err) => reportFirestoreError(err, OperationType.LIST, 'driver_documents')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'payments'), where('riderId', '==', uid), limit(30)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as Payment);
          rows.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setMyPayments(rows);
        },
        (err) => reportFirestoreError(err, OperationType.LIST, 'payments')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'identity_verifications', uid),
        (snap) => {
          setMyIdentityVerification(snap.exists() ? (snap.data() as IdentityVerification) : null);
        },
        (err) => reportFirestoreError(err, OperationType.GET, `identity_verifications/${uid}`)
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, isAdminRoute, isEmailVerified, emailVerifyTick]);

  const activeRiderRide = useMemo(
    () =>
      riderRides.find(
        (r) =>
          r.status !== 'cancelled' && !(r.status === 'completed' && r.paymentStatus === 'paid')
      ) ?? null,
    [riderRides]
  );

  const activeDriverRide = useMemo(
    () =>
      driverRides.find(
        (r) => r.status === 'accepted' || r.status === 'arrived' || r.status === 'in_progress'
      ) ?? null,
    [driverRides]
  );

  const completedDriverRides = useMemo(
    () => driverRides.filter((r) => r.status === 'completed'),
    [driverRides]
  );

  const combinedMyRides = useMemo(() => {
    const map = new Map<string, Ride>();
    [...riderRides, ...driverRides].forEach((r) => map.set(r.id, r));
    return Array.from(map.values()).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  }, [riderRides, driverRides]);

  if (isAdminRoute) {
    return (
      <AdminPortal
        firebaseUser={firebaseUser}
        authReady={authReady}
        onNavigateHome={() => navigateTo('/')}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading RideApp...</div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate pathname={pathname} onNavigate={navigateTo} />;
  }

  if (!firebaseUser.emailVerified) {
    const pendingPhone =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(`rideapp_pending_phone_${firebaseUser.uid}`)
        : null;

    const handleConfirmEmailCheck = async () => {
      setCheckingVerify(true);
      setVerifyError(null);
      setVerifyNotice(null);
      try {
        await firebaseUser.reload();
        await firebaseUser.getIdToken(true);
        const refreshed = auth.currentUser;
        if (refreshed?.emailVerified) {
          setFirebaseUser(refreshed);
          setEmailVerifyTick((t) => t + 1);
        } else {
          setVerifyError(
            'Your email is not confirmed yet. Click the verification link sent to your inbox, then try again.'
          );
        }
      } catch (err) {
        setVerifyError(err instanceof Error ? err.message : 'Unable to check verification status.');
      } finally {
        setCheckingVerify(false);
      }
    };

    const handleResendEmail = async () => {
      setResendingEmail(true);
      setVerifyError(null);
      setVerifyNotice(null);
      try {
        await sendVerificationToUser(firebaseUser);
        setVerifyNotice(`Verification email sent to ${firebaseUser.email}.`);
      } catch (err) {
        setVerifyError(err instanceof Error ? err.message : 'Unable to resend verification email.');
      } finally {
        setResendingEmail(false);
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900">Confirm Your Email Address</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              We sent a confirmation link to{' '}
              <strong className="text-slate-900">{firebaseUser.email}</strong>
              {pendingPhone ? (
                <>
                  {' '}
                  for phone <strong className="text-slate-900 font-mono-nums">{pendingPhone}</strong>
                </>
              ) : null}
              . Confirm your email to activate your RideApp profile and proceed to verification.
            </p>
          </div>

          {verifyNotice && (
            <p className="text-xs font-medium text-emerald-700" role="status">
              {verifyNotice}
            </p>
          )}
          {verifyError && (
            <p className="text-xs font-medium text-rose-700" role="alert">
              {verifyError}
            </p>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={checkingVerify}
              onClick={handleConfirmEmailCheck}
              className="w-full py-2.5 px-4 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              {checkingVerify ? 'Checking status...' : "I've confirmed my email — Continue"}
            </button>

            <button
              type="button"
              disabled={resendingEmail}
              onClick={handleResendEmail}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              {resendingEmail ? 'Sending email...' : 'Resend verification email'}
            </button>

            <button
              type="button"
              onClick={() => logOut()}
              className="w-full py-2 px-4 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!userProfile || !driverProfile) {
    if (profileError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
            <h1 className="text-lg font-bold text-slate-900">We couldn't load your profile</h1>
            <p className="text-sm text-slate-600 leading-relaxed break-words" role="alert">
              {profileError}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setProfileRetryTick((t) => t + 1)}
                className="w-full py-2.5 px-4 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => logOut()}
                className="w-full py-2 px-4 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading your RideApp profile...</div>
      </div>
    );
  }

  const switchRole = async (next: 'rider' | 'driver') => {
    setTab(next);
    try {
      await setActiveRole(userProfile.uid, next);
    } catch (err) {
      // The tab already switched locally; the saved preference will retry next time.
      console.error(err);
    }
  };

  const navItems: { key: WorkspaceTab; label: string }[] = [
    { key: 'rider', label: 'Rider' },
    { key: 'driver', label: 'Driver' },
    { key: 'history', label: 'Trips' },
  ];

  const canvasBg = tab === 'driver' ? 'bg-amber-50/35' : 'bg-slate-50';

  return (
    <div className={`min-h-screen ${canvasBg} text-slate-900 flex flex-col`}>
      {/* Top Bar Contract: [Brand] — [Nav Links] — [1 Primary Action] */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              switchRole('rider');
            }}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            RideApp
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium" aria-label="Workspace">
            {navItems.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    if (item.key === 'rider' || item.key === 'driver') {
                      switchRole(item.key);
                    } else {
                      setTab(item.key);
                    }
                  }}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? item.key === 'driver'
                        ? 'text-slate-900 border-amber-500 font-semibold'
                        : 'text-slate-900 border-teal-700 font-semibold'
                      : 'text-slate-500 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => logOut()}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        {tab === 'rider' && (
          <RiderWorkspace
            profile={userProfile}
            identityVerification={myIdentityVerification}
            tariffs={tariffs}
            activeRide={activeRiderRide}
            onlineDrivers={onlineDrivers}
            onSwitchToDriver={() => switchRole('driver')}
          />
        )}

        {tab === 'driver' && (
          <DriverWorkspace
            profile={userProfile}
            driverProfile={driverProfile}
            identityVerification={myIdentityVerification}
            tariffs={tariffs}
            documents={myDocuments}
            openOffers={openOffers}
            activeDriverRide={activeDriverRide}
            completedDriverRides={completedDriverRides}
            onSwitchToRider={() => switchRole('rider')}
          />
        )}

        {tab === 'history' && (
          <TripsHistoryView
            rides={combinedMyRides}
            payments={myPayments}
            onBookRide={() => switchRole('rider')}
          />
        )}
      </main>

      <footer className="max-w-7xl w-full mx-auto px-6 py-4 flex items-center justify-between gap-4 border-t border-slate-200/70 text-xs text-slate-500">
        <span>RideApp</span>
        <PWAInstallButton variant="subtle" />
      </footer>

      <OfflineIndicator />
    </div>
  );
}
