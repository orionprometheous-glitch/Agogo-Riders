import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query } from 'firebase/firestore';
import { ArrowLeft, KeyRound, Lock, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  db,
  handleFirestoreError,
  logOut,
  OperationType,
  registerAdminWithEmail,
  sendVerificationToUser,
  signInAdminWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { DEFAULT_TARIFF_CONFIG } from '../lib/fare';
import { ADMIN_EMAIL } from '../lib/rideService';
import type {
  DriverDocument,
  DriverProfile,
  IdentityVerification,
  Payment,
  Ride,
  TariffConfig,
  UserProfile,
} from '../types/rideapp';
import { AdminWorkspace } from './AdminWorkspace';
import { OfflineIndicator } from './OfflineIndicator';

interface AdminPortalProps {
  firebaseUser: User | null;
  authReady: boolean;
  onNavigateHome: () => void;
}

function tsMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method). Enable Email/Password there or sign in with Google below.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid admin credentials. If you have not registered the admin password account yet, switch to "First-time setup" below or sign in with Google.';
    case 'auth/email-already-in-use':
      return 'This admin email already has a password account. Switch back to "Sign in" to log in.';
    case 'auth/unauthorized-domain':
      return `This site (${window.location.hostname}) is not an authorized domain for Firebase sign-in. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-blocked':
      return 'The sign-in popup was blocked by the browser. Allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled before it finished.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment before trying again.';
    default:
      return err instanceof Error ? err.message : 'Admin authentication failed.';
  }
}

export function AdminPortal({ firebaseUser, authReady, onNavigateHome }: AdminPortalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verifiedTick, setVerifiedTick] = useState(0);

  const [tariffs, setTariffs] = useState<TariffConfig>(DEFAULT_TARIFF_CONFIG);
  const [adminDocs, setAdminDocs] = useState<DriverDocument[]>([]);
  const [adminIdentityQueue, setAdminIdentityQueue] = useState<IdentityVerification[]>([]);
  const [adminDrivers, setAdminDrivers] = useState<DriverProfile[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminRides, setAdminRides] = useState<Ride[]>([]);
  const [adminPayments, setAdminPayments] = useState<Payment[]>([]);

  const isAdminEmail = firebaseUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const isVerifiedAdmin = Boolean(firebaseUser && isAdminEmail && firebaseUser.emailVerified);
  const uid = firebaseUser?.uid;

  useEffect(() => {
    if (!authReady || !uid || !isVerifiedAdmin) return;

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
        (err) => handleFirestoreError(err, OperationType.GET, 'config/tariffs')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'driver_documents'), limit(50)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as DriverDocument);
          rows.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setAdminDocs(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'driver_documents')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'identity_verifications'), limit(50)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as IdentityVerification);
          rows.sort((a, b) => tsMillis(b.updatedAt) - tsMillis(a.updatedAt));
          setAdminIdentityQueue(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'identity_verifications')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'driver_profiles'), limit(50)),
        (snap) => setAdminDrivers(snap.docs.map((d) => d.data() as DriverProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'driver_profiles')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users'), limit(50)),
        (snap) => setAdminUsers(snap.docs.map((d) => d.data() as UserProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'rides'), limit(50)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as Ride);
          rows.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setAdminRides(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'rides')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'payments'), limit(50)),
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as Payment);
          rows.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          setAdminPayments(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, isVerifiedAdmin, verifiedTick]);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail !== ADMIN_EMAIL.toLowerCase()) {
      setError(`Access restricted. Only ${ADMIN_EMAIL} is authorized for the Admin Portal.`);
      return;
    }
    if (!password) {
      setError('Enter the admin password.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const cred = await registerAdminWithEmail(normalizedEmail, password);
        await sendVerificationToUser(cred.user);
        setNotice(
          `Admin account created and verification email sent to ${ADMIN_EMAIL}. Verify your email link, then click Refresh status.`
        );
      } else {
        await signInAdminWithEmail(normalizedEmail, password);
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const cred = await signInWithGoogle();
      if (cred.user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        await logOut();
        setError(`Signed-in Google account must be ${ADMIN_EMAIL}.`);
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendVerification = async () => {
    if (!firebaseUser) return;
    setSubmitting(true);
    setError(null);
    try {
      await sendVerificationToUser(firebaseUser);
      setNotice(`Verification link sent to ${firebaseUser.email}. Open it and click Refresh status.`);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!firebaseUser) return;
    setSubmitting(true);
    setError(null);
    try {
      await firebaseUser.reload();
      await firebaseUser.getIdToken(true);
      setVerifiedTick((v) => v + 1);
      if (!firebaseUser.emailVerified) {
        setNotice('Email is not verified yet. Please click the link sent to your inbox first.');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading Admin Portal...</div>
      </div>
    );
  }

  // Case 1: Not signed in -> Admin Email/Password login screen
  if (!firebaseUser) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              Pragia Riders Admin
            </span>
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Rider &amp; Driver App
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Administrator Sign In
              </h1>
              <p className="text-sm text-slate-600">
                Restricted operations portal for platform tariffs, rides, drivers, and compliance
                reviews.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  mode === 'signin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                First-time setup
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="text-xs font-semibold text-slate-700">
                  Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={ADMIN_EMAIL}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-700 leading-relaxed" role="alert">
                  {error}
                </p>
              )}

              {notice && (
                <p className="text-xs font-medium text-emerald-700 leading-relaxed" role="status">
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Authenticating...'
                    : mode === 'register'
                    ? 'Create Admin Login'
                    : 'Sign in to Admin Portal'}
                </span>
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleAdminSignIn}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                Sign in with Google ({ADMIN_EMAIL})
              </button>
            </div>
          </div>
        </main>
        <OfflineIndicator />
      </div>
    );
  }

  // Case 2: Signed in as rider/driver (non-admin email)
  if (!isAdminEmail) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900">Admin Access Restricted</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Signed in as <strong className="text-slate-900">{firebaseUser.email}</strong>. This
              portal is only accessible to the authorized administrator account.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              Return to Pragia Riders
            </button>
            <button
              type="button"
              onClick={() => logOut()}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Sign out &amp; switch account
            </button>
          </div>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  // Case 3: Signed in as admin email, awaiting email verification
  if (!firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <MailCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900">Verify Admin Email</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your account <strong className="text-slate-900">{firebaseUser.email}</strong> must
              verify its email address before Firestore security rules allow administrative edits.
            </p>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-700" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="text-xs font-medium text-emerald-700" role="status">
              {notice}
            </p>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleRefreshVerification}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh verification status
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSendVerification}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              Send verification email
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleAdminSignIn}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-60 transition-colors"
            >
              Or verify immediately with Google ({ADMIN_EMAIL})
            </button>
            <button
              type="button"
              onClick={() => logOut()}
              className="w-full px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Sign out
            </button>
          </div>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  // Case 4: Verified Administrator Session
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Pragia Riders Admin
          </span>

          <div className="flex items-center gap-6 text-xs font-medium text-slate-600">
            <span className="hidden sm:inline">{firebaseUser.email}</span>
            <button
              type="button"
              onClick={onNavigateHome}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Rider &amp; Driver App
            </button>
          </div>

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
        <AdminWorkspace
          adminEmail={firebaseUser.email || ADMIN_EMAIL}
          tariffs={tariffs}
          documents={adminDocs}
          identityVerifications={adminIdentityQueue}
          drivers={adminDrivers}
          users={adminUsers}
          rides={adminRides}
          payments={adminPayments}
        />
      </main>

      <OfflineIndicator />
    </div>
  );
}
