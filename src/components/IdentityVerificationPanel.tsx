import { useState, type ChangeEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Mail,
  Phone,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { normalizePhone, submitIdentityVerification } from '../lib/rideService';
import type {
  GovernmentIdKind,
  IdentityVerification,
  IdentityVerificationMethod,
  Role,
  UserProfile,
} from '../types/rideapp';

interface IdentityVerificationPanelProps {
  profile: UserProfile;
  role: Role;
  verification: IdentityVerification | null;
  onBack?: () => void;
}

const ID_KIND_LABELS: { value: GovernmentIdKind; label: string }[] = [
  { value: 'ghana_card', label: 'Ghana Card (National ID)' },
  { value: 'passport', label: 'Passport' },
  { value: 'drivers_license', label: "Driver's License" },
  { value: 'voters_id', label: 'Voter ID Card' },
];

async function compressImageFile(
  file: File,
  maxDimension: number,
  maxLength: number
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image format.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas compression unavailable in this browser.');
  ctx.drawImage(img, 0, 0, width, height);

  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const output = canvas.toDataURL('image/jpeg', quality);
    if (output.length <= maxLength) {
      return output;
    }
  }

  throw new Error('Image is still too large after compression. Choose a smaller photo.');
}

export function IdentityVerificationPanel({
  profile,
  role,
  verification,
  onBack,
}: IdentityVerificationPanelProps) {
  const [method, setMethod] = useState<IdentityVerificationMethod>(
    verification?.verificationType ?? 'both'
  );
  const [phoneNumber, setPhoneNumber] = useState<string>(
    verification?.phoneNumber ?? profile.phoneNumber ?? ''
  );
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string>(
    verification?.profilePhotoUrl ?? profile.profilePhotoUrl ?? ''
  );
  const [idKind, setIdKind] = useState<GovernmentIdKind>(
    verification?.idKind ?? 'ghana_card'
  );
  const [idNumber, setIdNumber] = useState<string>(verification?.idNumber ?? '');
  const [idDocumentUrl, setIdDocumentUrl] = useState<string>(
    verification?.idDocumentUrl ?? ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const needsPhoto = method === 'profile_photo' || method === 'both';
  const needsId = method === 'valid_id' || method === 'both';

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file, 320, 95000);
      setProfilePhotoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process profile photo.');
    }
  };

  const handleIdUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file, 560, 125000);
      setIdDocumentUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process ID document.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) {
      setError('Enter a valid mobile phone number (e.g. +233 24 123 4567).');
      return;
    }

    if (needsPhoto && !profilePhotoUrl) {
      setError('Upload or capture a clear profile photo.');
      return;
    }
    if (needsId) {
      if (idNumber.trim().length < 4) {
        setError('Enter your valid government ID number (at least 4 characters).');
        return;
      }
      if (!idDocumentUrl) {
        setError('Upload or capture a clear photo of your valid ID.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await submitIdentityVerification({
        uid: profile.uid,
        userName: profile.name,
        userEmail: profile.email,
        phoneNumber: cleanPhone,
        roleAtSubmission: role,
        verificationType: method,
        idKind: needsId ? idKind : null,
        idNumber: needsId ? idNumber.trim() : null,
        profilePhotoUrl: needsPhoto ? profilePhotoUrl : profilePhotoUrl || null,
        idDocumentUrl: needsId ? idDocumentUrl : null,
      });
      setSuccess(
        'Submitted for anti-fraud review. Your phone number, email, and photo/ID will be confirmed by an administrator.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit verification.');
    } finally {
      setSubmitting(false);
    }
  };

  const status = profile.identityStatus ?? (profile.identityVerified ? 'approved' : 'unverified');

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-900">
              Anti-Fraud Identity &amp; Photo Verification
            </h2>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold capitalize ${
                status === 'approved'
                  ? 'text-emerald-700'
                  : status === 'rejected'
                  ? 'text-rose-700'
                  : status === 'pending'
                  ? 'text-amber-700'
                  : 'text-slate-500'
              }`}
            >
              {status === 'approved' && <CheckCircle2 className="w-3.5 h-3.5" />}
              {status === 'rejected' && <XCircle className="w-3.5 h-3.5" />}
              {status === 'pending' && <Clock className="w-3.5 h-3.5" />}
              {status === 'unverified' && <ShieldCheck className="w-3.5 h-3.5" />}
              {status}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Both drivers and riders confirm their mobile phone number, verified email address, and
            profile picture or valid government ID before requesting or accepting trips.
          </p>
        </div>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Back to {role === 'driver' ? 'dispatch' : 'rides'}
          </button>
        )}
      </div>

      {verification?.status === 'rejected' && verification.reviewerNote && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          <strong>Rejection note:</strong> {verification.reviewerNote}. Update your photo or ID
          below and resubmit.
        </div>
      )}

      {status === 'pending' && !success && (
        <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900">
          Your verification submission is pending administrator review. You may update your
          submission below if needed.
        </div>
      )}

      {status === 'approved' && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>
            Identity verified. You are cleared to{' '}
            {role === 'driver' ? 'go online and accept rides' : 'request rides'} on Pragia Riders.
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Contact Details Confirmation */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="space-y-1.5">
            <label
              htmlFor="verify-phone"
              className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5 text-slate-500" />
              <span>Mobile Phone Number</span>
            </label>
            <input
              id="verify-phone"
              type="tel"
              required
              maxLength={25}
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+233 24 123 4567"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
            <p className="text-[11px] text-slate-500">
              Used to confirm rider &amp; driver identity and active trip contact.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                <span>Email Address</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Email confirmed
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 truncate">
              {profile.email}
            </div>
            <p className="text-[11px] text-slate-500">
              Matched against your verified login email during approval.
            </p>
          </div>
        </div>

        {/* Method Selection */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-700">Verification method</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  key: 'both',
                  title: 'Photo + Valid ID',
                  sub: 'Fastest approval',
                },
                {
                  key: 'profile_photo',
                  title: 'Profile Picture',
                  sub: 'Clear live face portrait',
                },
                {
                  key: 'valid_id',
                  title: 'Valid Government ID',
                  sub: 'Ghana Card, Passport, License',
                },
              ] as { key: IdentityVerificationMethod; title: string; sub: string }[]
            ).map((opt) => {
              const active = method === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setMethod(opt.key)}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    active
                      ? 'border-teal-700 bg-teal-50/50 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.sub}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Profile Photo Section */}
          {needsPhoto && (
            <div className="border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Profile Picture</h3>
                  <p className="text-xs text-slate-500">Clear front-facing portrait</p>
                </div>
                <Camera className="w-4 h-4 text-slate-400" />
              </div>

              <div className="flex items-center gap-4">
                {profilePhotoUrl ? (
                  <img
                    src={profilePhotoUrl}
                    alt={`${profile.name} profile preview`}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                    <Camera className="w-6 h-6" />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{profilePhotoUrl ? 'Replace photo' : 'Upload or take photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Shown to your matched {role === 'driver' ? 'rider' : 'driver'} on active
                    trips.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Valid ID Section */}
          {needsId && (
            <div className="border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Valid Government ID</h3>
                  <p className="text-xs text-slate-500">Private — admin review only</p>
                </div>
                <CreditCard className="w-4 h-4 text-slate-400" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="id-kind" className="text-xs font-semibold text-slate-700">
                    ID Type
                  </label>
                  <select
                    id="id-kind"
                    value={idKind}
                    onChange={(e) => setIdKind(e.target.value as GovernmentIdKind)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white"
                  >
                    {ID_KIND_LABELS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="id-number" className="text-xs font-semibold text-slate-700">
                    ID Number
                  </label>
                  <input
                    id="id-number"
                    type="text"
                    maxLength={40}
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    placeholder="e.g. GHA-721904112-4"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono-nums text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4">
                {idDocumentUrl ? (
                  <img
                    src={idDocumentUrl}
                    alt="Uploaded ID preview"
                    referrerPolicy="no-referrer"
                    className="w-28 h-18 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                ) : (
                  <div className="w-28 h-18 rounded-lg bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                    <CreditCard className="w-5 h-5" />
                  </div>
                )}

                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{idDocumentUrl ? 'Replace ID image' : 'Upload ID photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleIdUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-700" role="alert">
            {error}
          </p>
        )}

        {success && (
          <p className="text-xs font-medium text-emerald-700" role="status">
            {success}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {submitting
                ? 'Submitting...'
                : status === 'pending'
                ? 'Update verification submission'
                : 'Submit for verification'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
