import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { isAxiosError } from "axios";
import { registerPharmacy } from "../api/pharmacies";
import type { PharmacyRegistration } from "../types/pharmacy";

const CITIES = [
  "Beirut", "Tripoli", "Sidon", "Tyre", "Zahle", "Jounieh",
  "Baabda", "Nabatieh", "Byblos", "Aley",
];

type Errors = Partial<Record<keyof PharmacyRegistration, string>>;

const empty: PharmacyRegistration = {
  name: "",
  license_number: "",
  phone: "",
  city: "",
  address: "",
};

function validate(v: PharmacyRegistration): Errors {
  const e: Errors = {};
  if (v.name.trim().length < 3) e.name = "Name must be at least 3 characters";
  if (!v.license_number.trim()) e.license_number = "License number is required";
  if (!/^(\+961|0)?\d{7,8}$/.test(v.phone.replace(/[\s-]/g, "")))
    e.phone = "Enter a valid Lebanese phone number";
  if (!v.city) e.city = "Select a city";
  if (v.address.trim().length < 5) e.address = "Enter the full address";
  return e;
}

export default function RegisterPharmacy() {
  const [values, setValues] = useState<PharmacyRegistration>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [success, setSuccess] = useState(false);

  function handleChange(
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    setValues({ ...values, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError("");
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      await registerPharmacy(values);
      setSuccess(true);
      setValues(empty);
    } catch (err) {
      const msg =
        isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : "Could not submit. Please try again.";
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="center-box">
        <h1>Request sent</h1>
        <p>
          Your pharmacy is waiting for admin approval. You will be able to
          manage stock once it is approved.
        </p>
      </div>
    );
  }

  return (
    <section>
      <h1>Register your pharmacy</h1>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="name">Pharmacy name</label>
          <input id="name" name="name" value={values.name} onChange={handleChange} />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </div>

        <div className="field">
          <label htmlFor="license_number">License number</label>
          <input
            id="license_number"
            name="license_number"
            value={values.license_number}
            onChange={handleChange}
          />
          {errors.license_number && (
            <span className="field-error">{errors.license_number}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor="phone">Phone</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            placeholder="03 123 456"
            value={values.phone}
            onChange={handleChange}
          />
          {errors.phone && <span className="field-error">{errors.phone}</span>}
        </div>

        <div className="field">
          <label htmlFor="city">City</label>
          <select id="city" name="city" value={values.city} onChange={handleChange}>
            <option value="">Select a city</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          {errors.city && <span className="field-error">{errors.city}</span>}
        </div>

        <div className="field">
          <label htmlFor="address">Address</label>
          <textarea
            id="address"
            name="address"
            rows={3}
            value={values.address}
            onChange={handleChange}
          />
          {errors.address && <span className="field-error">{errors.address}</span>}
        </div>

        {serverError && <div className="error-box" role="alert">{serverError}</div>}

        <button className="btn" type="submit" disabled={loading}>
          {loading ? "Submitting..." : "Submit for approval"}
        </button>
      </form>
    </section>
  );
}