import { useState } from 'react';
import { CITIES, formatCents } from '../lib/fare';
import type { Payment, Ride } from '../types/rideapp';

interface TripsHistoryViewProps {
  rides: Ride[];
  payments: Payment[];
  onBookRide: () => void;
}

export function TripsHistoryView({ rides, payments, onBookRide }: TripsHistoryViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'cancelled'>('all');

  const filtered = rides.filter((r) =>
    statusFilter === 'all' ? true : r.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Trip &amp; Payment History
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {rides.length} total trips · {payments.length} settled receipts
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {(['all', 'completed', 'cancelled'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === f ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        {filtered.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">No trips match this filter</p>
            <p className="text-xs text-slate-500">
              Request your first ride in Rider Mode to see live route history and itemized
              receipts here.
            </p>
            <button
              type="button"
              onClick={onBookRide}
              className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors"
            >
              Request a ride
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Trip ID</th>
                  <th className="py-2.5 pr-4">City</th>
                  <th className="py-2.5 pr-4">Route</th>
                  <th className="py-2.5 pr-4 text-right">Distance</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4 text-right">Fare</th>
                  <th className="py-2.5 text-right">Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((ride) => (
                  <tr key={ride.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono-nums text-xs text-slate-500">
                      {ride.id.slice(0, 8)}
                    </td>
                    <td className="py-3 pr-4 text-slate-700 whitespace-nowrap">
                      {CITIES[ride.city].name}
                    </td>
                    <td className="py-3 pr-4 text-slate-900 max-w-[300px] truncate">
                      {ride.pickup} → {ride.dropoff}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-nums text-slate-600 whitespace-nowrap">
                      {ride.distanceKm.toFixed(2)} km
                    </td>
                    <td className="py-3 pr-4 capitalize text-slate-700 whitespace-nowrap">
                      {ride.status.replace('_', ' ')}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatCents(ride.fareCents)}
                    </td>
                    <td className="py-3 text-right capitalize text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {ride.paymentStatus}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
