import { useState } from 'react';
import { ArrowRight, Car, Mail, MapPin, Phone, ShieldCheck, UserPlus } from 'lucide-react';
import {
  registerAdminWithEmail,
  sendVerificationToUser,
  signInAdminWithEmail,
  signInWithGoogle,
  updateUserDisplayName,
} from '../lib/firebase';
import { normalizePhone } from '../lib/rideService';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable Email/Password in Authentication → Sign-in method or continue with Google.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to "Sign in" to log in.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/unauthorized-domain':
      return `This site (${window.location.hostname}) is not an authorized domain for Firebase sign-in. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-blocked':
      return 'The sign-in popup was blocked by the browser. Allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled before it finished.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

export function AuthGate() {
  const [authTab, setAuthTab] = useState<'register' | 'signin'>('register');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(mapAuthError(e));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Enter your email address.');
      return;
    }

    if (authTab === 'register') {
      const cleanName = fullName.trim();
      const validPhone = normalizePhone(phoneNumber);
      if (cleanName.length < 2) {
        setError('Enter your full name.');
        return;
      }
      if (!validPhone) {
        setError('Enter a valid mobile phone number (7 to 25 digits, e.g. +233 24 123 4567).');
        return;
      }
      if (password.length < 6) {
        setError('Choose a password with at least 6 characters.');
        return;
      }

      setLoading(true);
      try {
        const cred = await registerAdminWithEmail(cleanEmail, password);
        window.localStorage.setItem(`rideapp_pending_phone_${cred.user.uid}`, validPhone);
        await updateUserDisplayName(cred.user, cleanName);
        await sendVerificationToUser(cred.user);
      } catch (err) {
        setError(mapAuthError(err));
      } finally {
        setLoading(false);
      }
    } else {
      if (!password) {
        setError('Enter your password.');
        return;
      }
      setLoading(true);
      try {
        await signInAdminWithEmail(cleanEmail, password);
      } catch (err) {
        setError(mapAuthError(err));
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="max-w-7xl w-full mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-200/80">
        <span className="text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Pragia Riders
        </span>
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? 'Signing in...' : 'Sign in with Google'}
        </button>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <p className="text-xs font-semibold tracking-wide text-teal-700">
            Dual-role mobility platform
          </p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
            Request rides or drive on one unified dispatch network.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Register with your mobile phone number, confirmed email address, and photo or valid ID
            so every rider and driver on the road is verified.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <MapPin className="w-4 h-4 text-teal-700" />
              <div className="text-xs font-bold text-slate-900">Ride as passenger</div>
              <p className="text-[11px] text-slate-500">Pin routes &amp; pay in GH₵.</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <Car className="w-4 h-4 text-amber-600" />
              <div className="text-xs font-bold text-slate-900">Drive &amp; earn</div>
              <p className="text-[11px] text-slate-500">Keep 80% of every completed fare.</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <div className="text-xs font-bold text-slate-900">Anti-fraud ID</div>
              <p className="text-[11px] text-slate-500">Phone, email &amp; photo/ID verified.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton />
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-lg w-full mx-auto space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {authTab === 'register' ? 'Rider & Driver Registration' : 'Welcome back'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {authTab === 'register'
                    ? 'Enter your mobile number and email address for account verification.'
                    : 'Sign in with your registered email and password.'}
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setError(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    authTab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signin');
                    setError(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    authTab === 'signin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Sign in
                </button>
              </div>
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3.5">
              {authTab === 'register' && (
                <>
                  <div className="space-y-1">
                    <label htmlFor="reg-name" className="text-xs font-semibold text-slate-700">
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Kwame Mensah"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="reg-phone" className="text-xs font-semibold text-slate-700">
                      Mobile Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-phone"
                        type="tel"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+233 24 123 4567"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1">
                <label htmlFor="auth-email" className="text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="kwame@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="auth-password" className="text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-700 leading-relaxed" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-60 transition-colors"
              >
                {authTab === 'register' ? (
                  <UserPlus className="w-4 h-4" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )}
                <span>
                  {loading
                    ? 'Processing...'
                    : authTab === 'register'
                    ? 'Register & Verify Email'
                    : 'Sign in'}
                </span>
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                Continue with Google instead
              </button>
            </div>
          </div>
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
}
