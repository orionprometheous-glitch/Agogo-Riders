import { useState, type ChangeEvent } from 'react';
import { CheckCircle2, Clock, FileCheck2, Upload, XCircle } from 'lucide-react';
import { submitDriverDocument } from '../lib/rideService';
import type { DocumentKind, DriverDocument } from '../types/rideapp';

interface DriverDocumentsPanelProps {
  driverId: string;
  driverName: string;
  verified: boolean;
  documents: DriverDocument[];
  onBack?: () => void;
}

const REQUIRED_KINDS: { kind: DocumentKind; label: string; hint: string }[] = [
  { kind: 'license', label: 'Driver License', hint: 'Front & back government ID' },
  { kind: 'registration', label: 'Vehicle Registration', hint: 'Current state registration card' },
  { kind: 'insurance', label: 'Commercial Insurance', hint: 'Active liability certificate' },
  { kind: 'selfie', label: 'Identity Selfie', hint: 'Clear live portrait matching ID' },
];

export function DriverDocumentsPanel({
  driverId,
  driverName,
  verified,
  documents,
  onBack,
}: DriverDocumentsPanelProps) {
  const [uploadingKind, setUploadingKind] = useState<DocumentKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (kind: DocumentKind, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingKind(kind);
    setError(null);
    try {
      await submitDriverDocument(driverId, driverName, kind, file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploadingKind(null);
      e.target.value = '';
    }
  };

  const handleQuickSubmit = async (kind: DocumentKind) => {
    setUploadingKind(kind);
    setError(null);
    try {
      await submitDriverDocument(driverId, driverName, kind, `${kind}_verified_scan.jpg`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploadingKind(null);
    }
  };

  const latestByKind = (kind: DocumentKind): DriverDocument | undefined =>
    documents.find((d) => d.kind === kind);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-900">Driver Verification Documents</h2>
            <span className="text-xs font-medium text-slate-500">
              {verified ? 'Verified' : '4 documents required'}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Upload your compliance packet for admin review before going online.
          </p>
        </div>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Back to dispatch
          </button>
        )}
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-700" role="alert">
          {error}
        </p>
      )}

      <div className="divide-y divide-slate-100">
        {REQUIRED_KINDS.map(({ kind, label, hint }) => {
          const docItem = latestByKind(kind);
          const isUploading = uploadingKind === kind;

          return (
            <div
              key={kind}
              className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-0.5 min-w-[200px]">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-slate-400" />
                  <span className="text-sm font-semibold text-slate-900">{label}</span>
                  {docItem && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold capitalize ${
                          docItem.status === 'approved'
                            ? 'text-emerald-700'
                            : docItem.status === 'rejected'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {docItem.status === 'approved' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {docItem.status === 'rejected' && <XCircle className="w-3.5 h-3.5" />}
                        {docItem.status === 'pending' && <Clock className="w-3.5 h-3.5" />}
                        {docItem.status}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  {docItem
                    ? `${docItem.fileName}${docItem.reviewerNote ? ` · Note: ${docItem.reviewerNote}` : ''}`
                    : hint}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploading ? 'Uploading...' : 'Choose file'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={isUploading}
                    onChange={(e) => handleFileChange(kind, e)}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => handleQuickSubmit(kind)}
                  className="px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  Submit sample
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
