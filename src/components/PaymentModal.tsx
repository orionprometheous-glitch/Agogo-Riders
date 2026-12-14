import { useState } from 'react';
import { CheckCircle2, CreditCard, Lock, X } from 'lucide-react';
import { formatCents } from '../lib/fare';
import { checkDriverStripeStatus, settleRidePayment } from '../lib/rideService';
import type { Ride } from '../types/rideapp';

interface PaymentModalProps {
  ride: Ride;
  onClose: () => void;
  onPaid: () => void;
}

export function PaymentModal({ ride, onClose, onPaid }: PaymentModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const driverConnected = ride.driverId ? await checkDriverStripeStatus(ride.driverId) : false;
      await settleRidePayment(ride, driverConnected);
      setConfirmed(true);
      setTimeout(() => {
        onPaid();
      }, 750);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment settlement failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-sheet-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="payment-sheet-title" className="text-lg font-bold text-slate-900">
              Trip Checkout
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {ride.pickup} · {ride.dropoff}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="border-t border-b border-slate-100 py-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between text-slate-600">
            <span>Base fare</span>
            <span className="font-mono-nums">{formatCents(ride.fareBreakdown.base)}</span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>Distance ({ride.distanceKm.toFixed(2)} km)</span>
            <span className="font-mono-nums">{formatCents(ride.fareBreakdown.distance)}</span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>Duration ({ride.durationMin} min)</span>
            <span className="font-mono-nums">{formatCents(ride.fareBreakdown.time)}</span>
          </div>
          {ride.surge > 1 && (
            <div className="flex items-center justify-between text-amber-700">
              <span>Demand multiplier</span>
              <span className="font-mono-nums">{ride.surge.toFixed(2)}x</span>
            </div>
          )}
          <div className="flex items-center justify-between text-slate-600">
            <span>Booking fee</span>
            <span className="font-mono-nums">{formatCents(ride.fareBreakdown.bookingFee)}</span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between font-bold text-slate-900 text-base">
            <span>Total due</span>
            <span className="font-mono-nums">{formatCents(ride.fareCents)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
            <CreditCard className="w-4 h-4 text-teal-700" />
            GHS Card / MoMo ···· 4242
          </span>
          <span className="font-mono-nums">
            Driver payout: {formatCents(ride.driverPayoutCents)}
          </span>
        </div>

        {error && (
          <p className="text-xs text-rose-700 font-medium" role="alert">
            {error}
          </p>
        )}

        {confirmed ? (
          <div className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-50 text-emerald-800 text-sm font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            Payment confirmed
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              {submitting ? 'Processing...' : `Pay ${formatCents(ride.fareCents)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
