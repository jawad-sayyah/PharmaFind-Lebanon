import { Eye, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, apiFetchBlob } from '../api/client.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { StatusLabel } from '../components/StatusLabel.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import type {
  InventoryItem,
  InventoryLogRecord,
  MedicineSummary,
  Pharmacy,
  PharmacyHour,
  Reservation,
} from '../types/index.ts';

interface PharmacistDashboardProps {
  onNavigate: (path: string) => void;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function PharmacistDashboard({ onNavigate }: PharmacistDashboardProps) {
  const { user, refreshUnreadCount } = useAuth();
  const [tab, setTab] = useState<'overview' | 'profile' | 'inventory' | 'reservations' | 'logs'>(
    'overview',
  );
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<number | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [catalogMedicines, setCatalogMedicines] = useState<MedicineSummary[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [logs, setLogs] = useState<InventoryLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Pharmacy registration/profile form
  const [pName, setPName] = useState('');
  const [pLicense, setPLicense] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pGov, setPGov] = useState('Beirut');
  const [pCity, setPCity] = useState('Beirut');
  const [pAddr, setPAddr] = useState('');
  const [pLat, setPLat] = useState('33.8938');
  const [pLng, setPLng] = useState('35.5018');
  const [hoursForm, setHoursForm] = useState<PharmacyHour[]>(
    Array.from({ length: 7 }, (_, d) => ({
      dayOfWeek: d,
      openTime: '08:30',
      closeTime: '21:00',
      isClosed: false,
    })),
  );

  // Add inventory item form
  const [addMedId, setAddMedId] = useState('');
  const [addQty, setAddQty] = useState('15');
  const [addPrice, setAddPrice] = useState('10.00');

  // Inline inventory edits
  const [editValues, setEditValues] = useState<
    Record<number, { quantity: string; unitPrice: string; isAvailable: boolean }>
  >({});

  // Review / Reject modal states
  const [rxRejectDocId, setRxRejectDocId] = useState<number | null>(null);
  const [rxRejectNotes, setRxRejectNotes] = useState('');
  const [resRejectId, setResRejectId] = useState<number | null>(null);
  const [resRejectReason, setResRejectReason] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const selectedPharmacy = pharmacies.find((p) => p.id === selectedPharmacyId) ?? pharmacies[0] ?? null;
  const selectedPharmacyIdRef = useRef<number | null>(selectedPharmacyId);
  selectedPharmacyIdRef.current = selectedPharmacyId;

  const loadAll = useCallback(async (explicitPharmacyId?: number) => {
    setLoading(true);
    setError(null);
    try {
      const [myPharmRes, catRes, resRes] = await Promise.all([
        apiFetch<{ pharmacies: Pharmacy[] }>('/api/pharmacies?mine=true'),
        apiFetch<{ medicines: MedicineSummary[] }>('/api/medicines?pageSize=50'),
        apiFetch<{ reservations: Reservation[] }>('/api/reservations'),
      ]);

      setPharmacies(myPharmRes.pharmacies);
      setCatalogMedicines(catRes.medicines);
      setReservations(resRes.reservations);

      const targetId = explicitPharmacyId ?? selectedPharmacyIdRef.current;
      const activePharm =
        (targetId && myPharmRes.pharmacies.find((p) => p.id === targetId)) ||
        myPharmRes.pharmacies[0] ||
        null;

      if (activePharm) {
        setSelectedPharmacyId(activePharm.id);
        setPName(activePharm.name);
        setPLicense(activePharm.licenseNumber);
        setPPhone(activePharm.phone);
        setPEmail(activePharm.email || '');
        setPGov(activePharm.governorate);
        setPCity(activePharm.city);
        setPAddr(activePharm.address);
        setPLat(String(activePharm.latitude));
        setPLng(String(activePharm.longitude));
        if (activePharm.hours && activePharm.hours.length === 7) {
          setHoursForm(activePharm.hours);
        }

        const [invRes, logRes] = await Promise.all([
          apiFetch<{ items: InventoryItem[] }>(`/api/inventory?pharmacyId=${activePharm.id}`),
          apiFetch<{ logs: InventoryLogRecord[] }>(`/api/inventory-logs?pharmacyId=${activePharm.id}`),
        ]);
        setInventory(invRes.items);
        setLogs(logRes.logs);

        const edits: Record<number, { quantity: string; unitPrice: string; isAvailable: boolean }> = {};
        for (const item of invRes.items) {
          edits[item.id] = {
            quantity: String(item.quantity),
            unitPrice: String(Number(item.unitPrice).toFixed(2)),
            isAvailable: item.isAvailable,
          };
        }
        setEditValues(edits);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load pharmacist workspace');
    } finally {
      setLoading(false);
      setInitialized(true);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'PHARMACY_MANAGER') {
      void loadAll();
    }
  }, [user, loadAll]);

  const handleRegisterOrUpdatePharmacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBanner(null);
    setBusyAction(true);
    try {
      const payload = {
        name: pName,
        licenseNumber: pLicense,
        phone: pPhone,
        email: pEmail,
        governorate: pGov,
        city: pCity,
        address: pAddr,
        latitude: Number(pLat),
        longitude: Number(pLng),
      };

      if (!selectedPharmacy) {
        await apiFetch('/api/pharmacies', { method: 'POST', body: JSON.stringify(payload) });
        setBanner('Pharmacy submitted for administrator approval.');
      } else {
        await apiFetch(`/api/pharmacies/${selectedPharmacy.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setBanner('Pharmacy profile updated.');
      }
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save pharmacy');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPharmacy) return;
    setBusyAction(true);
    setError(null);
    setBanner(null);
    try {
      await apiFetch(`/api/pharmacies/${selectedPharmacy.id}/hours`, {
        method: 'PUT',
        body: JSON.stringify({
          hours: hoursForm.map((h) => ({
            dayOfWeek: h.dayOfWeek,
            openTime: h.openTime,
            closeTime: h.closeTime,
            isClosed: h.isClosed,
          })),
        }),
      });
      setBanner('Weekly working hours saved.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save hours');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPharmacy || !addMedId) return;
    setBusyAction(true);
    setError(null);
    setBanner(null);
    try {
      await apiFetch('/api/inventory', {
        method: 'POST',
        body: JSON.stringify({
          pharmacyId: selectedPharmacy.id,
          medicineId: Number(addMedId),
          quantity: Number(addQty),
          unitPrice: Number(addPrice),
          isAvailable: true,
        }),
      });
      setAddMedId('');
      setBanner('Medicine added to pharmacy inventory.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add medicine');
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateInventoryRow = async (invId: number) => {
    const val = editValues[invId];
    if (!val) return;
    setBusyAction(true);
    setError(null);
    setBanner(null);
    try {
      await apiFetch(`/api/inventory/${invId}`, {
        method: 'PUT',
        body: JSON.stringify({
          quantity: Number(val.quantity),
          unitPrice: Number(val.unitPrice),
          isAvailable: val.isAvailable,
        }),
      });
      setBanner('Inventory updated and logged.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update inventory item');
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
      setError(err instanceof Error ? err.message : 'Failed to load prescription document');
    }
  };

  const handleApproveDoc = async (docId: number) => {
    setBusyAction(true);
    setError(null);
    try {
      await apiFetch(`/api/prescriptions/${docId}/review`, {
        method: 'POST',
        body: JSON.stringify({ status: 'APPROVED', reviewNotes: 'Verified by pharmacist' }),
      });
      setBanner('Prescription document approved.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to approve document');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRejectDocSubmit = async () => {
    if (!rxRejectDocId) return;
    setBusyAction(true);
    setError(null);
    try {
      await apiFetch(`/api/prescriptions/${rxRejectDocId}/review`, {
        method: 'POST',
        body: JSON.stringify({ status: 'REJECTED', reviewNotes: rxRejectNotes }),
      });
      setRxRejectDocId(null);
      setRxRejectNotes('');
      setBanner('Prescription rejected and customer notified to upload replacement.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reject document');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReservationTransition = async (resId: number, action: 'confirm' | 'ready' | 'pickup') => {
    setBusyAction(true);
    setError(null);
    setBanner(null);
    try {
      await apiFetch(`/api/reservations/${resId}/${action}`, { method: 'POST' });
      setBanner(`Reservation updated (${action}).`);
      await loadAll();
      await refreshUnreadCount();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Failed to ${action} reservation`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRejectReservationSubmit = async () => {
    if (!resRejectId) return;
    setBusyAction(true);
    setError(null);
    try {
      await apiFetch(`/api/reservations/${resRejectId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: resRejectReason }),
      });
      setResRejectId(null);
      setResRejectReason('');
      setBanner('Reservation rejected and reserved stock released.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reject reservation');
    } finally {
      setBusyAction(false);
    }
  };

  if (!user || user.role !== 'PHARMACY_MANAGER') {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 text-center">
        <p className="text-slate-600">Sign in with a Pharmacy Manager account to access this workspace.</p>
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

  const availableToAdd = catalogMedicines.filter(
    (m) => !inventory.some((inv) => inv.medicineId === m.id),
  );
  const totalAvailableUnits = inventory.reduce((s, i) => s + i.availableQuantity, 0);
  const totalReservedUnits = inventory.reduce((s, i) => s + i.reservedQuantity, 0);
  const pendingReservationsCount = reservations.filter((r) => r.status === 'PENDING').length;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Pharmacy Operations Desk</h1>
          <p className="text-sm text-slate-600 mt-1">
            Manager: {user.fullName} · License {user.licenseNumber}
          </p>
        </div>

        {pharmacies.length > 0 && (
          <div className="flex items-center gap-3">
            {selectedPharmacy && <StatusLabel status={selectedPharmacy.approvalStatus} />}
            {pharmacies.length > 1 && (
              <select
                aria-label="Select managed pharmacy"
                value={selectedPharmacy?.id ?? ''}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setSelectedPharmacyId(nextId);
                  void loadAll(nextId);
                }}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {pharmacies.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {banner && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800">
          {banner}
        </div>
      )}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Workspace Tabs */}
      {selectedPharmacy && (
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
          {(
            [
              ['overview', 'Overview'],
              ['profile', 'Profile & Hours'],
              ['inventory', 'Inventory'],
              ['reservations', `Reservations (${reservations.length})`],
              ['logs', 'Inventory Logs'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {loading && !initialized ? (
        <div className="bg-white border border-slate-200 rounded-xl h-64 animate-pulse" />
      ) : !selectedPharmacy || tab === 'profile' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleRegisterOrUpdatePharmacy}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900">
              {selectedPharmacy ? 'Pharmacy Profile & Coordinates' : 'Register Your Pharmacy for Approval'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ph-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Pharmacy Name
                </label>
                <input
                  id="ph-name"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ph-lic" className="block text-xs font-medium text-slate-700 mb-1">
                  Pharmacy License #
                </label>
                <input
                  id="ph-lic"
                  required
                  disabled={Boolean(selectedPharmacy)}
                  value={pLicense}
                  onChange={(e) => setPLicense(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>
              <div>
                <label htmlFor="ph-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Phone
                </label>
                <input
                  id="ph-phone"
                  required
                  value={pPhone}
                  onChange={(e) => setPPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ph-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Public Contact Email
                </label>
                <input
                  id="ph-email"
                  type="email"
                  value={pEmail}
                  onChange={(e) => setPEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ph-gov" className="block text-xs font-medium text-slate-700 mb-1">
                  Governorate
                </label>
                <select
                  id="ph-gov"
                  value={pGov}
                  onChange={(e) => setPGov(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Beirut">Beirut</option>
                  <option value="Mount Lebanon">Mount Lebanon</option>
                  <option value="North Lebanon">North Lebanon</option>
                  <option value="South Lebanon">South Lebanon</option>
                  <option value="Bekaa">Bekaa</option>
                  <option value="Nabatieh">Nabatieh</option>
                </select>
              </div>
              <div>
                <label htmlFor="ph-city" className="block text-xs font-medium text-slate-700 mb-1">
                  City / District
                </label>
                <input
                  id="ph-city"
                  required
                  value={pCity}
                  onChange={(e) => setPCity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="ph-addr" className="block text-xs font-medium text-slate-700 mb-1">
                Street Address
              </label>
              <input
                id="ph-addr"
                required
                value={pAddr}
                onChange={(e) => setPAddr(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="ph-lat" className="block text-xs font-medium text-slate-700 mb-1">
                  Latitude
                </label>
                <input
                  id="ph-lat"
                  type="number"
                  step="any"
                  required
                  value={pLat}
                  onChange={(e) => setPLat(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ph-lng" className="block text-xs font-medium text-slate-700 mb-1">
                  Longitude
                </label>
                <input
                  id="ph-lng"
                  type="number"
                  step="any"
                  required
                  value={pLng}
                  onChange={(e) => setPLng(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busyAction}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              {selectedPharmacy ? 'Save Pharmacy Profile' : 'Submit Pharmacy Registration'}
            </button>
          </form>

          {selectedPharmacy && (
            <form
              onSubmit={handleSaveHours}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-slate-900">Weekly Working Hours</h2>
              <div className="space-y-2.5">
                {hoursForm.map((h, idx) => (
                  <div
                    key={h.dayOfWeek}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100"
                  >
                    <span className="w-20 font-medium text-slate-800">{DAY_NAMES[h.dayOfWeek]}</span>
                    <input
                      type="time"
                      disabled={h.isClosed}
                      value={h.openTime}
                      aria-label={`${DAY_NAMES[h.dayOfWeek]} opening time`}
                      onChange={(e) => {
                        const copy = [...hoursForm];
                        copy[idx] = { ...copy[idx], openTime: e.target.value };
                        setHoursForm(copy);
                      }}
                      className="px-2 py-1 border border-slate-300 rounded disabled:opacity-40 font-mono-num"
                    />
                    <span className="text-slate-400">–</span>
                    <input
                      type="time"
                      disabled={h.isClosed}
                      value={h.closeTime}
                      aria-label={`${DAY_NAMES[h.dayOfWeek]} closing time`}
                      onChange={(e) => {
                        const copy = [...hoursForm];
                        copy[idx] = { ...copy[idx], closeTime: e.target.value };
                        setHoursForm(copy);
                      }}
                      className="px-2 py-1 border border-slate-300 rounded disabled:opacity-40 font-mono-num"
                    />
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={h.isClosed}
                        onChange={(e) => {
                          const copy = [...hoursForm];
                          copy[idx] = { ...copy[idx], isClosed: e.target.checked };
                          setHoursForm(copy);
                        }}
                      />
                      <span>Closed</span>
                    </label>
                  </div>
                ))}
              </div>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                Save Schedule
              </button>
            </form>
          )}
        </div>
      ) : tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Listed Medicines</p>
              <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-num">
                {inventory.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Available Units</p>
              <p className="mt-2 text-2xl font-bold text-emerald-700 font-mono-num">
                {totalAvailableUnits}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Reserved Units</p>
              <p className="mt-2 text-2xl font-bold text-amber-700 font-mono-num">
                {totalReservedUnits}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Pending Reservations</p>
              <p className="mt-2 text-2xl font-bold text-teal-700 font-mono-num">
                {pendingReservationsCount}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{selectedPharmacy.name}</h2>
              <p className="text-sm text-slate-600">
                {selectedPharmacy.address}, {selectedPharmacy.city} ({selectedPharmacy.governorate})
              </p>
              {selectedPharmacy.approvalStatus === 'PENDING' && (
                <p className="mt-2 text-xs text-amber-800">
                  Your pharmacy registration is pending administrator approval before appearing to
                  customers.
                </p>
              )}
              {selectedPharmacy.rejectionReason && (
                <p className="mt-2 text-xs text-red-700">
                  Admin Note: {selectedPharmacy.rejectionReason}
                </p>
              )}
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setTab('inventory')}
                className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
              >
                Manage Stock
              </button>
              <button
                type="button"
                onClick={() => setTab('reservations')}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Review Reservations
              </button>
            </div>
          </div>
        </div>
      ) : tab === 'inventory' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleAddInventory}
            className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
          >
            <div className="sm:col-span-2">
              <label htmlFor="add-med" className="block text-xs font-medium text-slate-600 mb-1">
                Add Medicine from Central Catalog
              </label>
              <select
                id="add-med"
                required
                value={addMedId}
                onChange={(e) => setAddMedId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Select medicine to list...</option>
                {availableToAdd.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.brandName} ({m.strength}) — {m.genericName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="add-qty" className="block text-xs font-medium text-slate-600 mb-1">
                Physical Stock
              </label>
              <input
                id="add-qty"
                type="number"
                min={0}
                required
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label htmlFor="add-price" className="block text-xs font-medium text-slate-600 mb-1">
                  Price ($)
                </label>
                <input
                  id="add-price"
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={addPrice}
                  onChange={(e) => setAddPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction || !addMedId}
                className="inline-flex items-center gap-1 px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-5">Medicine</th>
                  <th className="py-3.5 px-4 text-right">Physical</th>
                  <th className="py-3.5 px-4 text-right">Reserved</th>
                  <th className="py-3.5 px-4 text-right">Available</th>
                  <th className="py-3.5 px-4 text-right">Unit Price ($)</th>
                  <th className="py-3.5 px-4 text-center">Listed</th>
                  <th className="py-3.5 px-5 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {inventory.map((item) => {
                  const edit = editValues[item.id] ?? {
                    quantity: String(item.quantity),
                    unitPrice: String(Number(item.unitPrice).toFixed(2)),
                    isAvailable: item.isAvailable,
                  };
                  return (
                    <tr key={item.id}>
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-slate-900">
                          {item.brandName} {item.strength}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.genericName} · {item.documentRequirement}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <input
                          type="number"
                          min={item.reservedQuantity}
                          aria-label={`Physical quantity for ${item.brandName}`}
                          value={edit.quantity}
                          onChange={(e) =>
                            setEditValues((p) => ({
                              ...p,
                              [item.id]: { ...edit, quantity: e.target.value },
                            }))
                          }
                          className="w-20 px-2 py-1 text-right font-mono-num border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-amber-700 font-medium">
                        {item.reservedQuantity}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-emerald-700">
                        {item.availableQuantity}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          aria-label={`Unit price for ${item.brandName}`}
                          value={edit.unitPrice}
                          onChange={(e) =>
                            setEditValues((p) => ({
                              ...p,
                              [item.id]: { ...edit, unitPrice: e.target.value },
                            }))
                          }
                          className="w-24 px-2 py-1 text-right font-mono-num border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Enable listing for ${item.brandName}`}
                          checked={edit.isAvailable}
                          onChange={(e) =>
                            setEditValues((p) => ({
                              ...p,
                              [item.id]: { ...edit, isAvailable: e.target.checked },
                            }))
                          }
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleUpdateInventoryRow(item.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                        >
                          Update
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'reservations' ? (
        <div className="space-y-4">
          {reservations.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              No incoming reservations yet.
            </div>
          ) : (
            reservations.map((res) => (
              <div
                key={res.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num font-bold text-slate-900">
                        {res.reservationCode}
                      </span>
                      <StatusLabel status={res.status} />
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Customer: {res.customer?.fullName} ({res.customer?.email}
                      {res.customer?.phone ? ` · ${res.customer.phone}` : ''})
                    </p>
                  </div>
                  <div className="text-right font-mono-num font-bold text-slate-900">
                    ${res.totalAmount.toFixed(2)}
                  </div>
                </div>

                {res.customerNotes && (
                  <p className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-lg">
                    Customer Note: {res.customerNotes}
                  </p>
                )}

                <div className="divide-y divide-slate-100">
                  {res.items.map((item) => {
                    const currentDoc =
                      item.documents.find((d) => d.isCurrent) ?? item.documents[0] ?? null;
                    return (
                      <div
                        key={item.id}
                        className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {item.brandName} {item.strength} × {item.quantity}
                          </div>
                          <div className="text-xs text-slate-500">
                            ${Number(item.unitPrice).toFixed(2)} each ·{' '}
                            {item.requiresDocument
                              ? `Document: ${item.documentRequirement}`
                              : 'No document required'}
                          </div>
                        </div>

                        {item.requiresDocument && currentDoc && (
                          <div className="flex flex-wrap items-center gap-2.5">
                            <StatusLabel status={currentDoc.verificationStatus} />
                            <button
                              type="button"
                              onClick={() => handleViewDocument(currentDoc.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Inspect Rx</span>
                            </button>
                            {currentDoc.verificationStatus !== 'APPROVED' &&
                              res.status === 'PENDING' && (
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => handleApproveDoc(currentDoc.id)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                                >
                                  Approve Doc
                                </button>
                              )}
                            {currentDoc.verificationStatus !== 'REJECTED' &&
                              res.status === 'PENDING' && (
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => {
                                    setRxRejectDocId(currentDoc.id);
                                    setRxRejectNotes('');
                                  }}
                                  className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
                                >
                                  Reject Doc
                                </button>
                              )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Reservation State Transitions */}
                <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
                  {res.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => {
                          setResRejectId(res.id);
                          setResRejectReason('');
                        }}
                        className="px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                      >
                        Reject Reservation
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleReservationTransition(res.id, 'confirm')}
                        className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                      >
                        Confirm Reservation
                      </button>
                    </>
                  )}
                  {res.status === 'CONFIRMED' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleReservationTransition(res.id, 'ready')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                    >
                      Mark Ready for Pickup
                    </button>
                  )}
                  {res.status === 'READY_FOR_PICKUP' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleReservationTransition(res.id, 'pickup')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      Confirm Customer Pickup
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-5">Timestamp</th>
                <th className="py-3.5 px-4">Medicine</th>
                <th className="py-3.5 px-4">Operation</th>
                <th className="py-3.5 px-4 text-right">Physical Δ</th>
                <th className="py-3.5 px-4 text-right">Reserved Δ</th>
                <th className="py-3.5 px-5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-3 px-5 font-mono-num text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    {log.brandName} {log.strength}
                  </td>
                  <td className="py-3 px-4 font-mono-num font-semibold text-slate-700">
                    {log.actionType}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {log.quantityBefore} → {log.quantityAfter}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {log.reservedBefore} → {log.reservedAfter}
                  </td>
                  <td className="py-3 px-5 text-slate-600">{log.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Reject Document Dialog */}
      {rxRejectDocId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Reject Prescription Document</h3>
            <div>
              <label htmlFor="rx-rej-note" className="block text-xs font-medium text-slate-700 mb-1">
                Review Notes (Visible to Customer)
              </label>
              <textarea
                id="rx-rej-note"
                rows={3}
                required
                value={rxRejectNotes}
                onChange={(e) => setRxRejectNotes(e.target.value)}
                placeholder="e.g., Image is blurry or missing physician stamp"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setRxRejectDocId(null)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction || rxRejectNotes.trim().length < 3}
                onClick={handleRejectDocSubmit}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-lg"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reservation Dialog */}
      {resRejectId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Reject Reservation</h3>
            <p className="text-xs text-slate-600">
              Rejecting releases all reserved stock back to available inventory.
            </p>
            <div>
              <label htmlFor="res-rej-reason" className="block text-xs font-medium text-slate-700 mb-1">
                Reason
              </label>
              <input
                id="res-rej-reason"
                value={resRejectReason}
                onChange={(e) => setResRejectReason(e.target.value)}
                placeholder="e.g., Batch recall or invalid authorization"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setResRejectId(null)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction || resRejectReason.trim().length < 3}
                onClick={handleRejectReservationSubmit}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-lg"
              >
                Reject Reservation
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={false}
        title=""
        message=""
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />
    </main>
  );
}
