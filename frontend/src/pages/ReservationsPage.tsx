import { Clock, Eye, FileUp } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch, apiFetchBlob } from '../api/client.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { StatusLabel } from '../components/StatusLabel.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import type { Reservation } from '../types/index.ts';

interface ReservationsPageProps {
  onNavigate: (path: string) => void;
}

const FILTER_TABS = ['ALL', 'PENDING', 'CONFIRMED', 'READY_FOR_PICKUP', 'PICKED_UP', 'CANCELLED', 'EXPIRED'];

export function ReservationsPage({ onNavigate }: ReservationsPageProps) {
  const { user, refreshUnreadCount } = useAuth();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Reservation | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadReservations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter !== 'ALL' ? `?status=${statusFilter}` : '';
      const res = await apiFetch<{ reservations: Reservation[] }>(`/api/reservations${qs}`);
      setReservations(res.reservations);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load reservations');
    } finally {
      setLoading(false);
      setInitialized(true);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (user?.role === 'CUSTOMER') {
      void loadReservations();
    }
  }, [user, loadReservations]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setBusyAction(true);
    try {
      await apiFetch(`/api/reservations/${cancelTarget.id}/cancel`, { method: 'POST' });
      setCancelTarget(null);
      setFeedback(`Reservation ${cancelTarget.reservationCode} cancelled and stock released.`);
      await loadReservations();
      await refreshUnreadCount();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to cancel reservation');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReplaceDocument = async (reservationItemId: number, file: File | null) => {
    if (!file) return;
    setBusyAction(true);
    setError(null);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('reservationItemId', String(reservationItemId));
      fd.append('file', file);
      await apiFetch('/api/prescriptions/upload', { method: 'POST', body: fd });
      setFeedback('Replacement prescription uploaded and queued for pharmacist review.');
      await loadReservations();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to upload replacement document');
    } finally {
      setBusyAction(false);
    }
  };

  const handleViewDocument = async (docId: number) => {
    try {
      const { blob } = await apiFetchBlob(`/api/prescriptions/${docId}/download`);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not open document');
    }
  };

  if (!user || user.role !== 'CUSTOMER') {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 text-center">
        <p className="text-slate-600">Sign in as a customer to view your pickup reservations.</p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="mt-4 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg"
        >
          Go to Sign In
        </button>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">My Pickup Reservations</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track stock holds, prescription verification results, and pickup readiness codes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          Browse Medicines
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === tab
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          {error}
        </div>
      )}

      {loading && !initialized ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl h-40 animate-pulse" />
          ))}
        </div>
      ) : reservations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h2 className="text-base font-semibold text-slate-900">No reservations found</h2>
          <p className="mt-1 text-sm text-slate-600">
            Search for a medicine or choose an approved pharmacy on the map to reserve for pickup.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {reservations.map((res) => {
            const canCancel = ['PENDING', 'CONFIRMED', 'READY_FOR_PICKUP'].includes(res.status);
            return (
              <article
                key={res.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono-num text-base font-bold text-slate-900">
                        {res.reservationCode}
                      </span>
                      <StatusLabel status={res.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {res.pharmacy?.name} · {res.pharmacy?.city} · {res.pharmacy?.phone}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="text-lg font-bold text-slate-900 font-mono-num">
                      ${res.totalAmount.toFixed(2)}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center sm:justify-end gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Expires {new Date(res.expiresAt).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {res.rejectionReason && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                    Pharmacy Reason: {res.rejectionReason}
                  </div>
                )}

                {/* Items & Documents */}
                <div className="divide-y divide-slate-100">
                  {res.items.map((item) => {
                    const currentDoc =
                      item.documents.find((d) => d.isCurrent) ?? item.documents[0] ?? null;
                    const canReplace =
                      canCancel &&
                      item.requiresDocument &&
                      currentDoc?.verificationStatus === 'REJECTED';

                    return (
                      <div key={item.id} className="py-3.5 flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {item.brandName} {item.strength}{' '}
                              <span className="text-slate-500 font-normal">× {item.quantity}</span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {item.genericName} · Snapshot Price: $
                              {Number(item.unitPrice).toFixed(2)}
                            </div>
                          </div>

                          {item.requiresDocument && currentDoc && (
                            <div className="flex items-center gap-3">
                              <StatusLabel status={currentDoc.verificationStatus} />
                              <button
                                type="button"
                                onClick={() => handleViewDocument(currentDoc.id)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>View Upload</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {currentDoc?.reviewNotes && (
                          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                            Pharmacist Review Note: {currentDoc.reviewNotes}
                          </div>
                        )}

                        {canReplace && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg cursor-pointer hover:bg-teal-100">
                              <FileUp className="w-4 h-4" />
                              <span>Upload Replacement Document</span>
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                                className="sr-only"
                                onChange={(e) =>
                                  handleReplaceDocument(item.id, e.target.files?.[0] ?? null)
                                }
                              />
                            </label>
                            <span className="text-xs text-slate-500">
                              Previous rejected document history is preserved.
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/pharmacies/${res.pharmacyId}`)}
                    className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                  >
                    View Pharmacy Details
                  </button>

                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(res)}
                      className="px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
                    >
                      Cancel Reservation
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Pickup Reservation?"
        message={`Cancelling ${cancelTarget?.reservationCode} will release the reserved stock back to ${cancelTarget?.pharmacy?.name}. This cannot be undone.`}
        confirmLabel="Cancel Reservation"
        danger
        busy={busyAction}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </main>
  );
}
