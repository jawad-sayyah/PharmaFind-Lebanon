import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { isAxiosError } from "axios";
import {
  getMyPharmacy,
  getMyHours,
  updateMyPharmacy,
  saveMyHours,
} from "../api/pharmacies";
import { DAYS } from "../types/pharmacy";
import type { PharmacyHour, PharmacyRegistration } from "../types/pharmacy";
import Spinner from "../components/ui/Spinner";
import ErrorMessage from "../components/ui/ErrorMessage";

const CITIES = [
  "Beirut", "Tripoli", "Sidon", "Tyre", "Zahle", "Jounieh",
  "Baabda", "Nabatieh", "Byblos", "Aley",
];

const defaultHours: PharmacyHour[] = DAYS.map((_, i) => ({
  day_of_week: i,
  open_time: "09:00",
  close_time: "21:00",
  is_closed: false,
}));

export default function ManageProfile() {
  const [profile, setProfile] = useState<PharmacyRegistration | null>(null);
  const [hours, setHours] = useState<PharmacyHour[]>(defaultHours);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  function retryLoad() {
    setLoading(true);
    setLoadError("");
    setReloadKey((value) => value + 1);
  }

  useEffect(() => {
    let active = true;

    Promise.all([getMyPharmacy(), getMyHours()])
      .then(([pharmacy, pharmacyHours]) => {
        if (!active) return;

        setProfile({
          name: pharmacy.name,
          license_number: pharmacy.license_number,
          phone: pharmacy.phone,
          city: pharmacy.city,
          address: pharmacy.address,
        });
        if (pharmacyHours.length > 0) {
          const sorted = [...pharmacyHours].sort(
            (a, b) => a.day_of_week - b.day_of_week,
          );
          setHours(
            sorted.map((hour) => ({
              ...hour,
              open_time: hour.open_time.slice(0, 5),
              close_time: hour.close_time.slice(0, 5),
            })),
          );
        }
        setLoadError("");
      })
      .catch(() => {
        if (active) setLoadError("Could not load your pharmacy.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  function handleProfile(
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    if (!profile) return;
    setProfile({ ...profile, [e.target.name]: e.target.value });
  }

  function updateHour(index: number, change: Partial<PharmacyHour>) {
    setHours(hours.map((h, i) => (i === index ? { ...h, ...change } : h)));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setMessage("");
    setSaveError("");

    if (profile.name.trim().length < 3 || profile.address.trim().length < 5) {
      setSaveError("Please fill in the name and address.");
      return;
    }
    const badDay = hours.find((h) => !h.is_closed && h.open_time >= h.close_time);
    if (badDay) {
      setSaveError(
        `${DAYS[badDay.day_of_week]}: closing time must be after opening time.`
      );
      return;
    }

    setSaving(true);
    try {
      await updateMyPharmacy(profile);
      await saveMyHours(hours);
      setMessage("Saved successfully.");
    } catch (err) {
      setSaveError(
        isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : "Could not save. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Spinner text="Loading your pharmacy..." />;
  if (loadError || !profile)
    return <ErrorMessage message={loadError} onRetry={retryLoad} />;

  return (
    <section>
      <h1>Pharmacy profile and hours</h1>
      <form className="form" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="name">Pharmacy name</label>
          <input id="name" name="name" value={profile.name} onChange={handleProfile} />
        </div>
        <div className="field">
          <label htmlFor="phone">Phone</label>
          <input id="phone" name="phone" value={profile.phone} onChange={handleProfile} />
        </div>
        <div className="field">
          <label htmlFor="city">City</label>
          <select id="city" name="city" value={profile.city} onChange={handleProfile}>
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="address">Address</label>
          <textarea
            id="address"
            name="address"
            rows={3}
            value={profile.address}
            onChange={handleProfile}
          />
        </div>

        <h2>Opening hours</h2>
        <div className="hours">
          {hours.map((h, i) => (
            <div className="hours-row" key={h.day_of_week}>
              <strong>{DAYS[h.day_of_week]}</strong>
              <label className="closed-check">
                <input
                  type="checkbox"
                  checked={h.is_closed}
                  onChange={(e) => updateHour(i, { is_closed: e.target.checked })}
                />
                Closed
              </label>
              {!h.is_closed && (
                <div className="hours-times">
                  <input
                    type="time"
                    value={h.open_time}
                    onChange={(e) => updateHour(i, { open_time: e.target.value })}
                  />
                  <span>to</span>
                  <input
                    type="time"
                    value={h.close_time}
                    onChange={(e) => updateHour(i, { close_time: e.target.value })}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        {saveError && <div className="error-box" role="alert">{saveError}</div>}
        {message && <div className="success-box">{message}</div>}

        <button className="btn" type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save changes"}
        </button>
      </form>
    </section>
  );
}