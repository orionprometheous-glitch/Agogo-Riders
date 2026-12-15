import { useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Car,
  CheckCircle2,
  Clock,
  FileCheck2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  registerAdminWithEmail,
  sendVerificationToUser,
  signInAdminWithEmail,
  signInWithGoogle,
  updateUserDisplayName,
} from '../lib/firebase';
import { normalizePhone, rememberRegistrationChoice } from '../lib/rideService';
import { CITIES } from '../lib/fare';
import type { CityKey, Role } from '../types/rideapp';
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

type AuthMode = 'rider' | 'driver' | 'signin';

export function authModeFromPath(pathname: string): AuthMode {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/register/driver' || clean === '/drive') return 'driver';
  if (clean === '/signin' || clean === '/login') return 'signin';
  return 'rider';
}

const MODE_PATH: Record<AuthMode, string> = {
  rider: '/register/rider',
  driver: '/register/driver',
  signin: '/signin',
};

const DRIVER_CITY_OPTIONS: CityKey[] = ['accra', 'lagos', 'nyc', 'default'];

const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2';

interface AuthGateProps {
  pathname: string;
  onNavigate: (path: string) => void;
}

export function AuthGate({ pathname, onNavigate }: AuthGateProps) {
  const mode = authModeFromPath(pathname);
  const isDriver = mode === 'driver';
  const isRegister = mode !== 'signin';
  const registerRole: Role = isDriver ? 'driver' : 'rider';

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [driverCity, setDriverCity] = useState<CityKey>('accra');
  const [hasLicense, setHasLicense] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accent = isDriver
    ? {
        ring: 'focus:ring-amber-500/25 focus:border-amber-500',
        button: 'bg-amber-500 text-slate-950 hover:bg-amber-400',
        text: 'text-amber-700',
        soft: 'bg-amber-50 border-amber-200',
      }
    : {
        ring: 'focus:ring-teal-700/20 focus:border-teal-700',
        button: 'bg-teal-700 text-white hover:bg-teal-800',
        text: 'text-teal-700',
        soft: 'bg-teal-50 border-teal-200',
      };

  const goTo = (next: AuthMode) => {
    setError(null);
    onNavigate(MODE_PATH[next]);
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    if (isRegister) {
      if (isDriver && !hasLicense) {
        setError('Confirm that you hold a valid driver’s licence before registering as a driver.');
        setLoading(false);
        return;
      }
      rememberRegistrationChoice(registerRole, isDriver ? driverCity : null);
    }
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

    if (isRegister) {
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
      if (isDriver && !hasLicense) {
        setError('Confirm that you hold a valid driver’s licence before registering as a driver.');
        return;
      }

      setLoading(true);
      rememberRegistrationChoice(registerRole, isDriver ? driverCity : null);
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

  const hero = isDriver ? (
    <>
      <p className="text-xs font-semibold tracking-wide text-amber-700">Driver registration</p>
      <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
        Drive on your schedule and keep 80% of every fare.
      </h1>
      <p className="text-base text-slate-600 leading-relaxed max-w-xl">
        Create your driver account, confirm your email, then upload your documents. Once an
        administrator approves them you can go online and accept trip requests.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <Banknote className="w-4 h-4 text-amber-600" />
          <div className="text-xs font-bold text-slate-900">80% payout</div>
          <p className="text-[11px] text-slate-500">Earnings tracked after every trip.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <Clock className="w-4 h-4 text-amber-600" />
          <div className="text-xs font-bold text-slate-900">Go online anytime</div>
          <p className="text-[11px] text-slate-500">Accept nearby requests when you want.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <div className="text-xs font-bold text-slate-900">Verified riders</div>
          <p className="text-[11px] text-slate-500">Every rider confirms phone &amp; email.</p>
        </div>
      </div>
      <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-2 max-w-xl">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
          <FileCheck2 className="w-4 h-4 text-amber-600" />
          Documents you’ll upload after sign-up
        </div>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[12px] text-slate-600">
          <li>Driver’s licence</li>
          <li>Vehicle registration</li>
          <li>Insurance certificate</li>
          <li>Selfie for identity check</li>
        </ul>
      </div>
    </>
  ) : (
    <>
      <p className="text-xs font-semibold tracking-wide text-teal-700">
        {isRegister ? 'Rider registration' : 'Welcome back'}
      </p>
      <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
        Book a verified ride across the city in minutes.
      </h1>
      <p className="text-base text-slate-600 leading-relaxed max-w-xl">
        Register with your mobile number and a confirmed email address. Pin your pickup and
        drop-off, see the fare up front and pay in GH₵.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <MapPin className="w-4 h-4 text-teal-700" />
          <div className="text-xs font-bold text-slate-900">Pin your route</div>
          <p className="text-[11px] text-slate-500">Pickup &amp; drop-off on the map.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <Wallet className="w-4 h-4 text-teal-700" />
          <div className="text-xs font-bold text-slate-900">Upfront fares</div>
          <p className="text-[11px] text-slate-500">Know the price before you book.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <div className="text-xs font-bold text-slate-900">Approved drivers</div>
          <p className="text-[11px] text-slate-500">Licence &amp; documents checked.</p>
        </div>
      </div>
      {isRegister && (
        <button
          type="button"
          onClick={() => goTo('driver')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-amber-700 hover:text-amber-800"
        >
          <Car className="w-4 h-4" />
          Want to drive instead? Register as a driver
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </>
  );

  const title = mode === 'signin' ? 'Sign in' : isDriver ? 'Create your driver account' : 'Create your rider account';
  const subtitle =
    mode === 'signin'
      ? 'Use the email and password you registered with. Riders and drivers sign in here.'
      : isDriver
      ? 'Step 1 of 3: account details. Next you confirm your email and upload documents.'
      : 'Enter your mobile number and email address for account verification.';

  return (
    <div className={`min-h-screen flex flex-col ${isDriver ? 'bg-amber-50/40' : 'bg-slate-50'}`}>
      <header className="max-w-7xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-4 border-b border-slate-200/80">
        <span className="text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          RideApp
        </span>
        <nav className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl" aria-label="Account">
          {(
            [
              ['rider', 'Ride'],
              ['driver', 'Drive'],
              ['signin', 'Sign in'],
            ] as [AuthMode, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => goTo(key)}
              aria-current={mode === key ? 'page' : undefined}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === key
                  ? key === 'driver'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          {hero}
          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton />
          </div>
        </div>

        <div className="lg:col-span-6">
          <div
            className={`bg-white border rounded-2xl p-6 sm:p-8 max-w-lg w-full mx-auto space-y-5 ${
              isDriver ? 'border-amber-200' : 'border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-center gap-2">
                {isDriver ? (
                  <Car className="w-5 h-5 text-amber-600" />
                ) : isRegister ? (
                  <MapPin className="w-5 h-5 text-teal-700" />
                ) : null}
                <h2 className="text-xl font-bold text-slate-900">{title}</h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3.5" noValidate>
              {isRegister && (
                <>
                  <div className="space-y-1">
                    <label htmlFor="reg-name" className="text-xs font-semibold text-slate-700">
                      {isDriver ? 'Full name (as on your licence)' : 'Full Name'}
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Kwame Mensah"
                      className={`${inputClass} ${accent.ring}`}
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
                        autoComplete="tel"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+233 24 123 4567"
                        className={`${inputClass} pl-10 font-mono-nums ${accent.ring}`}
                      />
                    </div>
                  </div>

                  {isDriver && (
                    <div className="space-y-1">
                      <label htmlFor="reg-city" className="text-xs font-semibold text-slate-700">
                        City you’ll drive in
                      </label>
                      <select
                        id="reg-city"
                        value={driverCity}
                        onChange={(e) => setDriverCity(e.target.value as CityKey)}
                        className={`${inputClass} bg-white ${accent.ring}`}
                      >
                        {DRIVER_CITY_OPTIONS.map((key) => (
                          <option key={key} value={key}>
                            {CITIES[key].name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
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
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="kwame@example.com"
                    className={`${inputClass} pl-10 ${accent.ring}`}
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
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isRegister ? 'Minimum 6 characters' : 'Your password'}
                  className={`${inputClass} ${accent.ring}`}
                />
              </div>

              {isDriver && (
                <label
                  htmlFor="reg-license"
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs text-slate-700 cursor-pointer ${accent.soft}`}
                >
                  <input
                    id="reg-license"
                    type="checkbox"
                    checked={hasLicense}
                    onChange={(e) => setHasLicense(e.target.checked)}
                    className="mt-0.5 accent-amber-500"
                  />
                  <span>
                    I hold a valid driver’s licence and agree to upload my licence, vehicle
                    registration, insurance and a selfie for review before driving.
                  </span>
                </label>
              )}

              {error && (
                <p className="text-xs font-medium text-rose-700 leading-relaxed" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold disabled:opacity-60 transition-colors ${
                  mode === 'signin' ? 'bg-slate-900 text-white hover:bg-slate-800' : accent.button
                }`}
              >
                {isRegister ? <UserPlus className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                <span>
                  {loading
                    ? 'Processing...'
                    : isDriver
                    ? 'Register as Driver'
                    : isRegister
                    ? 'Register as Rider'
                    : 'Sign in'}
                </span>
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                {isDriver
                  ? 'Register as driver with Google'
                  : isRegister
                  ? 'Register as rider with Google'
                  : 'Continue with Google'}
              </button>
              <p className="text-center text-xs text-slate-500">
                {isRegister ? (
                  <>
                    Already have an account?{' '}
                    <button type="button" onClick={() => goTo('signin')} className={`font-semibold ${accent.text}`}>
                      Sign in
                    </button>
                  </>
                ) : (
                  <>
                    New here?{' '}
                    <button type="button" onClick={() => goTo('rider')} className="font-semibold text-teal-700">
                      Register as a rider
                    </button>{' '}
                    or{' '}
                    <button type="button" onClick={() => goTo('driver')} className="font-semibold text-amber-700">
                      as a driver
                    </button>
                  </>
                )}
              </p>
              {isDriver && (
                <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  You can still book rides from the same account later.
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
}
