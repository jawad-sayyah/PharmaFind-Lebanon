import { Compass, ExternalLink, MapPin, Navigation, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client.ts';
import { PharmacyMap } from '../components/PharmacyMap.tsx';
import type { MedicineSummary, Pharmacy } from '../types/index.ts';

interface MapExplorerPageProps {
  initialMedicineId?: number | null;
  onNavigate: (path: string) => void;
}

const LEBANON_HUBS = [
  { label: 'All Lebanon', lat: null, lng: null },
  { label: 'Beirut Center', lat: 33.8938, lng: 35.5018 },
  { label: 'Jounieh', lat: 33.9808, lng: 35.6178 },
  { label: 'Tripoli', lat: 34.4367, lng: 35.8497 },
  { label: 'Zahle', lat: 33.8467, lng: 35.902 },
];

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function MapExplorerPage({ initialMedicineId = null, onNavigate }: MapExplorerPageProps) {
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [medicines, setMedicines] = useState<MedicineSummary[]>([]);
  const [selectedMedicineId, setSelectedMedicineId] = useState<string>(
    initialMedicineId ? String(initialMedicineId) : '',
  );
  const [cityFilter, setCityFilter] = useState('');
  const [radiusKm, setRadiusKm] = useState('50');
  const [userCenter, setUserCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedPharmacy, setSelectedPharmacy] = useState<Pharmacy | null>(null);
  const [loading, setLoading] = useState(true);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ medicines: MedicineSummary[] }>('/api/medicines?pageSize=50')
      .then((res) => setMedicines(res.medicines))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const params = new URLSearchParams();
    if (selectedMedicineId) params.set('medicineId', selectedMedicineId);
    if (cityFilter.trim()) params.set('q', cityFilter.trim());
    if (userCenter) {
      params.set('lat', String(userCenter.lat));
      params.set('lng', String(userCenter.lng));
      if (radiusKm) params.set('radiusKm', radiusKm);
    }

    apiFetch<{ pharmacies: Pharmacy[] }>(`/api/pharmacies?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setPharmacies(res.pharmacies);
        if (res.pharmacies.length > 0) {
          setSelectedPharmacy((prev) =>
            prev && res.pharmacies.some((p) => p.id === prev.id) ? prev : res.pharmacies[0],
          );
        } else {
          setSelectedPharmacy(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedMedicineId, cityFilter, userCenter, radiusKm]);

  const handleUseBrowserLocation = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Browser geolocation is unavailable. Select a Lebanese city hub instead.');
      return;
    }
    setGeoMessage('Locating your position...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoMessage('Sorted by distance from your current location.');
      },
      () => {
        setGeoMessage('Location permission denied. Use a Lebanese city hub button to test nearby search.');
      },
      { timeout: 6000 },
    );
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Interactive Pharmacy Discovery Map
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Filter approved pharmacies across Lebanon by medicine availability, city, and proximity.
          </p>
        </div>

        <button
          type="button"
          onClick={handleUseBrowserLocation}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Navigation className="w-4 h-4" aria-hidden="true" />
          <span>Use My Location</span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="map-medicine-filter" className="block text-xs font-medium text-slate-600 mb-1">
              Filter by Medicine Availability
            </label>
            <select
              id="map-medicine-filter"
              value={selectedMedicineId}
              onChange={(e) => setSelectedMedicineId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="">All Approved Pharmacies</option>
              {medicines.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.brandName} ({m.strength})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="map-city-search" className="block text-xs font-medium text-slate-600 mb-1">
              Search Name, Street, or City
            </label>
            <input
              id="map-city-search"
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="e.g., Hamra, Achrafieh, Jounieh..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label htmlFor="map-radius" className="block text-xs font-medium text-slate-600 mb-1">
              Nearby Radius (when hub selected)
            </label>
            <select
              id="map-radius"
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="10">Within 10 km</option>
              <option value="25">Within 25 km</option>
              <option value="50">Within 50 km</option>
              <option value="150">All Lebanon (150 km)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-medium text-slate-500 mr-1">Reference Hub:</span>
          {LEBANON_HUBS.map((hub) => {
            const active =
              (hub.lat === null && userCenter === null) ||
              (hub.lat !== null &&
                userCenter?.lat === hub.lat &&
                userCenter?.lng === hub.lng);
            return (
              <button
                key={hub.label}
                type="button"
                onClick={() => {
                  setUserCenter(hub.lat && hub.lng ? { lat: hub.lat, lng: hub.lng } : null);
                  setGeoMessage(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {hub.label}
              </button>
            );
          })}
          {geoMessage && <span className="text-xs text-slate-600 ml-2">{geoMessage}</span>}
        </div>
      </div>

      {/* Split Map & Selected Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <PharmacyMap
            pharmacies={pharmacies}
            selectedId={selectedPharmacy?.id ?? null}
            userCenter={userCenter}
            onSelectPharmacy={(p) => setSelectedPharmacy(p)}
          />
        </div>

        <div className="lg:col-span-4 space-y-4">
          {selectedPharmacy ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <div className="text-xs font-medium text-teal-700">
                  {selectedPharmacy.governorate} · {selectedPharmacy.city}
                </div>
                <h2 className="mt-1 text-xl font-bold text-slate-900">{selectedPharmacy.name}</h2>
                <p className="mt-1 text-sm text-slate-600">{selectedPharmacy.address}</p>
              </div>

              <div className="space-y-1.5 text-sm text-slate-700 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  <span>{selectedPharmacy.phone}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  <span className="font-mono-num text-xs text-slate-500">
                    {selectedPharmacy.latitude.toFixed(4)}, {selectedPharmacy.longitude.toFixed(4)}
                  </span>
                  {selectedPharmacy.distanceKm !== null &&
                    selectedPharmacy.distanceKm !== undefined && (
                      <span className="text-xs font-semibold text-teal-700 ml-auto">
                        {selectedPharmacy.distanceKm} km
                      </span>
                    )}
                </div>
              </div>

              {selectedPharmacy.medicineStock && (
                <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-sm">
                  <div className="font-semibold text-teal-900">
                    Selected Medicine Available: {selectedPharmacy.medicineStock.availableQuantity}{' '}
                    units
                  </div>
                  <div className="text-xs text-teal-800 font-mono-num mt-0.5">
                    Unit Price: ${Number(selectedPharmacy.medicineStock.unitPrice).toFixed(2)}
                  </div>
                </div>
              )}

              {selectedPharmacy.hours && selectedPharmacy.hours.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-700 mb-2">Working Hours</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600">
                    {selectedPharmacy.hours.map((h) => (
                      <div key={h.dayOfWeek} className="flex justify-between">
                        <span className="font-medium">{DAY_NAMES[h.dayOfWeek]}</span>
                        <span className="font-mono-num">
                          {h.isClosed ? 'Closed' : `${h.openTime}–${h.closeTime}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-3 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate(`/pharmacies/${selectedPharmacy.id}`)}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                >
                  Open Pharmacy & Reserve
                </button>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${selectedPharmacy.latitude},${selectedPharmacy.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span>Directions</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
              {loading
                ? 'Loading approved pharmacies...'
                : 'No pharmacies match the current location or medicine filter.'}
            </div>
          )}

          {/* List of Matching Pharmacies */}
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {pharmacies.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPharmacy(p)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  selectedPharmacy?.id === p.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{p.name}</div>
                  <div className="text-xs text-slate-500 truncate flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{p.city}</span>
                  </div>
                </div>
                {p.distanceKm !== null && p.distanceKm !== undefined && (
                  <span className="text-xs font-mono-num text-slate-600 shrink-0">
                    {p.distanceKm} km
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
