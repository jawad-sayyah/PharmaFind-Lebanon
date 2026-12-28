import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../api/client.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { StatusLabel } from '../components/StatusLabel.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import type { MedicineCategory, MedicineSummary, Pharmacy, Reservation } from '../types/index.ts';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

interface AdminReports {
  summary: {
    totalCustomers: number;
    totalManagers: number;
    totalMedicines: number;
    pharmaciesByStatus: Array<{ approvalStatus: string; count: number }>;
    reservationsByStatus: Array<{ status: string; count: number }>;
    inventory: { totalListings: number; totalPhysicalUnits: number; totalReservedUnits: number };
  };
  recentActivity: Array<{
    id: number;
    actionType: string;
    quantityChange: number;
    reservedChange: number;
    actorRole: string;
    notes: string | null;
    createdAt: string;
    pharmacyName: string;
    brandName: string;
  }>;
}

interface AdminAccounts {
  customers: Array<{
    id: number;
    email: string;
    fullName: string;
    phone: string | null;
    city: string | null;
    isActive: boolean;
  }>;
  managers: Array<{
    id: number;
    email: string;
    fullName: string;
    phone: string;
    licenseNumber: string;
    isActive: boolean;
  }>;
}

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const { user } = useAuth();
  const [tab, setTab] = useState<'reports' | 'pharmacies' | 'accounts' | 'catalog' | 'reservations'>(
    'reports',
  );
  const [reports, setReports] = useState<AdminReports | null>(null);
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [accounts, setAccounts] = useState<AdminAccounts>({ customers: [], managers: [] });
  const [categories, setCategories] = useState<MedicineCategory[]>([]);
  const [medicines, setMedicines] = useState<MedicineSummary[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Category & Medicine creation forms
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [medCategoryId, setMedCategoryId] = useState('');
  const [medBrand, setMedBrand] = useState('');
  const [medGeneric, setMedGeneric] = useState('');
  const [medStrength, setMedStrength] = useState('');
  const [medForm, setMedForm] = useState('Tablet');
  const [medMfg, setMedMfg] = useState('');
  const [medDocReq, setMedDocReq] = useState<'NONE' | 'PRESCRIPTION' | 'CONTROLLED_AUTH'>('NONE');

  // Pharmacy moderation confirm
  const [suspendTarget, setSuspendTarget] = useState<Pharmacy | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Pharmacy | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [repRes, phRes, accRes, catRes, medRes, resRes] = await Promise.all([
        apiFetch<AdminReports>('/api/admin/reports'),
        apiFetch<{ pharmacies: Pharmacy[] }>('/api/admin/pharmacies'),
        apiFetch<AdminAccounts>('/api/admin/users'),
        apiFetch<{ categories: MedicineCategory[] }>('/api/medicine-categories?includeAll=true'),
        apiFetch<{ medicines: MedicineSummary[] }>('/api/medicines?includeAll=true&pageSize=50'),
        apiFetch<{ reservations: Reservation[] }>('/api/reservations'),
      ]);
      setReports(repRes);
      setPharmacies(phRes.pharmacies);
      setAccounts(accRes);
      setCategories(catRes.categories);
      setMedicines(medRes.medicines);
      setReservations(resRes.reservations);
      if (!medCategoryId && catRes.categories[0]) {
        setMedCategoryId(String(catRes.categories[0].id));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console');
    } finally {
      setLoading(false);
      setInitialized(true);
    }
  }, [medCategoryId]);

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      void loadAll();
    }
  }, [user, loadAll]);

  const handleApprovePharmacy = async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/pharmacies/${id}/approve`, { method: 'POST' });
      setBanner('Pharmacy approved and listed publicly.');
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRejectPharmacy = async () => {
    if (!rejectTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/pharmacies/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason }),
      });
      setRejectTarget(null);
      setRejectReason('');
      setBanner('Pharmacy registration rejected.');
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Rejection failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSuspendPharmacy = async () => {
    if (!suspendTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/pharmacies/${suspendTarget.id}/suspend`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Suspended by platform administrator' }),
      });
      setSuspendTarget(null);
      setBanner('Pharmacy suspended.');
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Suspension failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAccount = async (role: 'CUSTOMER' | 'PHARMACY_MANAGER', id: number, nextActive: boolean) => {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/accounts/${role}/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setBanner(`Account ${nextActive ? 'activated' : 'deactivated'}.`);
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update account');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/medicine-categories', {
        method: 'POST',
        body: JSON.stringify({ name: catName, description: catDesc }),
      });
      setCatName('');
      setCatDesc('');
      setBanner('Medicine category created.');
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create category');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/medicines', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: Number(medCategoryId),
          brandName: medBrand,
          genericName: medGeneric,
          strength: medStrength,
          dosageForm: medForm,
          manufacturer: medMfg,
          documentRequirement: medDocReq,
        }),
      });
      setMedBrand('');
      setMedGeneric('');
      setMedStrength('');
      setMedMfg('');
      setBanner('Medicine added to central catalog.');
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create medicine');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMedicine = async (med: MedicineSummary) => {
    setBusy(true);
    try {
      await apiFetch(`/api/medicines/${med.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !med.isActive }),
      });
      setBanner(`${med.brandName} ${med.isActive ? 'deactivated' : 'activated'}.`);
      await loadAll();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update medicine');
    } finally {
      setBusy(false);
    }
  };

  if (!user || user.role !== 'ADMIN') {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 text-center">
        <p className="text-slate-600">Administrator access required.</p>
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
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Platform Administration</h1>
        <p className="text-sm text-slate-600 mt-1">
          Supervise pharmacy onboarding, central medicine catalog, user accounts, and platform
          activity.
        </p>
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

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {(
          [
            ['reports', 'Overview & Reports'],
            ['pharmacies', `Pharmacies (${pharmacies.length})`],
            ['accounts', 'Accounts'],
            ['catalog', 'Medicine Catalog'],
            ['reservations', `Reservations (${reservations.length})`],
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

      {loading && !initialized ? (
        <div className="bg-white border border-slate-200 rounded-xl h-64 animate-pulse" />
      ) : tab === 'reports' && reports ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Registered Customers</p>
              <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900">
                {reports.summary.totalCustomers}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Pharmacy Managers</p>
              <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900">
                {reports.summary.totalManagers}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Catalog Medicines</p>
              <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900">
                {reports.summary.totalMedicines}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Network Stock Units</p>
              <p className="mt-2 text-2xl font-bold font-mono-num text-teal-700">
                {reports.summary.inventory.totalPhysicalUnits}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({reports.summary.inventory.totalReservedUnits} reserved)
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-bold text-slate-900 mb-4">Pharmacies by Status</h2>
              <div className="space-y-2.5">
                {reports.summary.pharmaciesByStatus.map((row) => (
                  <div key={row.approvalStatus} className="flex items-center justify-between text-sm">
                    <StatusLabel status={row.approvalStatus} />
                    <span className="font-mono-num font-semibold text-slate-900">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-bold text-slate-900 mb-4">Reservations by Status</h2>
              {reports.summary.reservationsByStatus.length === 0 ? (
                <p className="text-sm text-slate-500">No reservations recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {reports.summary.reservationsByStatus.map((row) => (
                    <div key={row.status} className="flex items-center justify-between text-sm">
                      <StatusLabel status={row.status} />
                      <span className="font-mono-num font-semibold text-slate-900">{row.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">Recent Inventory & Stock Activity</h2>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-5">Time</th>
                  <th className="py-3 px-4">Pharmacy</th>
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.recentActivity.map((act) => (
                  <tr key={act.id}>
                    <td className="py-3 px-5 font-mono-num text-slate-500">
                      {new Date(act.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{act.pharmacyName}</td>
                    <td className="py-3 px-4 text-slate-700">{act.brandName}</td>
                    <td className="py-3 px-4 font-mono-num font-semibold">{act.actionType}</td>
                    <td className="py-3 px-5 text-slate-600">{act.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'pharmacies' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-5">Pharmacy</th>
                <th className="py-3.5 px-4">Manager</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pharmacies.map((p) => (
                <tr key={p.id}>
                  <td className="py-4 px-5">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500 font-mono-num">{p.licenseNumber}</div>
                  </td>
                  <td className="py-4 px-4">
                    <div className="text-slate-900">{p.managerName}</div>
                    <div className="text-xs text-slate-500">{p.managerEmail}</div>
                  </td>
                  <td className="py-4 px-4 text-xs text-slate-600">
                    {p.city} ({p.governorate})
                  </td>
                  <td className="py-4 px-4">
                    <StatusLabel status={p.approvalStatus} />
                  </td>
                  <td className="py-4 px-5 text-right space-x-2">
                    {p.approvalStatus !== 'APPROVED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApprovePharmacy(p.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    {p.approvalStatus === 'PENDING' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejectTarget(p);
                          setRejectReason('');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                    {p.approvalStatus === 'APPROVED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setSuspendTarget(p)}
                        className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg cursor-pointer"
                      >
                        Suspend
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'accounts' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 font-bold text-slate-900">
              Customer Accounts ({accounts.customers.length})
            </div>
            <div className="divide-y divide-slate-100">
              {accounts.customers.map((c) => (
                <div key={c.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{c.fullName}</div>
                    <div className="text-xs text-slate-500">{c.email}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleAccount('CUSTOMER', c.id, !c.isActive)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                      c.isActive
                        ? 'text-red-700 bg-red-50 border-red-200'
                        : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    {c.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 font-bold text-slate-900">
              Pharmacy Managers ({accounts.managers.length})
            </div>
            <div className="divide-y divide-slate-100">
              {accounts.managers.map((m) => (
                <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{m.fullName}</div>
                    <div className="text-xs text-slate-500">
                      {m.email} · {m.licenseNumber}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleAccount('PHARMACY_MANAGER', m.id, !m.isActive)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                      m.isActive
                        ? 'text-red-700 bg-red-50 border-red-200'
                        : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    {m.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : tab === 'catalog' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateCategory}
              className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h2 className="text-base font-bold text-slate-900">New Category</h2>
              <input
                required
                placeholder="Category name"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                placeholder="Description (optional)"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
              >
                Add Category
              </button>
            </form>

            <form
              onSubmit={handleCreateMedicine}
              className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h2 className="text-base font-bold text-slate-900">Add Medicine to Central Catalog</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  required
                  value={medCategoryId}
                  onChange={(e) => setMedCategoryId(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Brand name"
                  value={medBrand}
                  onChange={(e) => setMedBrand(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  required
                  placeholder="Generic name"
                  value={medGeneric}
                  onChange={(e) => setMedGeneric(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  required
                  placeholder="Strength (e.g., 500 mg)"
                  value={medStrength}
                  onChange={(e) => setMedStrength(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  required
                  placeholder="Dosage form"
                  value={medForm}
                  onChange={(e) => setMedForm(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  required
                  placeholder="Manufacturer"
                  value={medMfg}
                  onChange={(e) => setMedMfg(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <select
                  value={medDocReq}
                  onChange={(e) =>
                    setMedDocReq(e.target.value as 'NONE' | 'PRESCRIPTION' | 'CONTROLLED_AUTH')
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="NONE">No Document Required</option>
                  <option value="PRESCRIPTION">Prescription Required</option>
                  <option value="CONTROLLED_AUTH">Controlled Authorization</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
                >
                  Create Catalog Medicine
                </button>
              </div>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Medicine</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Document Req.</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {medicines.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-5">
                      <div className="font-semibold text-slate-900">
                        {m.brandName} {m.strength}
                      </div>
                      <div className="text-xs text-slate-500">
                        {m.genericName} · {m.manufacturer}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{m.categoryName}</td>
                    <td className="py-3 px-4 text-xs font-mono-num">{m.documentRequirement}</td>
                    <td className="py-3 px-4 text-xs">
                      {m.isActive ? 'Active' : 'Inactive'}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleMedicine(m)}
                        className="px-3 py-1 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        {m.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Code</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Pharmacy</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reservations.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-5 font-mono-num font-semibold text-slate-900">
                    {r.reservationCode}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{r.customer?.fullName}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{r.pharmacy?.name}</td>
                  <td className="py-3 px-4">
                    <StatusLabel status={r.status} />
                  </td>
                  <td className="py-3 px-5 text-right font-mono-num font-semibold">
                    ${r.totalAmount.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title="Suspend Pharmacy?"
        message={`Suspending ${suspendTarget?.name} hides it from public customer search and blocks new reservations.`}
        confirmLabel="Suspend Pharmacy"
        danger
        busy={busy}
        onConfirm={handleSuspendPharmacy}
        onCancel={() => setSuspendTarget(null)}
      />

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">
              Reject {rejectTarget.name}
            </h3>
            <input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || rejectReason.trim().length < 3}
                onClick={handleRejectPharmacy}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg"
              >
                Reject Registration
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
