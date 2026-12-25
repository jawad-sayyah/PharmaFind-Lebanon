
import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { isAxiosError } from "axios";
import { registerPharmacy } from "../api/pharmacies";

const GOVERNORATES = [
  "Beirut",
  "Mount Lebanon",
  "North",
  "South",
  "Nabatieh",
  "Bekaa",
  "Baalbek-Hermel",
  "Akkar",
];

interface FormValues {
  name: string;
  license_number: string;
  phone: string;
  email: string;
  governorate: string;
  city: string;
  address: string;
  latitude: string;
  longitude: string;
}

type Errors = Partial<Record<keyof FormValues, string>>;

const empty: FormValues = {
  name: "",
  license_number: "",
  phone: "",
  email: "",
  governorate: "",
  city: "",
  address: "",
  latitude: "",
  longitude: "",
};

function validate(values: FormValues): Errors {
  const errors: Errors = {};

  if (values.name.trim().length < 3) {
    errors.name = "Name must be at least 3 characters";
  }

  if (values.license_number.trim().length < 3) {
    errors.license_number = "Enter a valid license number";
  }

  if (!/^(\+961|0)?\d{7,8}$/.test(values.phone.replace(/[\s-]/g, ""))) {
    errors.phone = "Enter a valid Lebanese phone number";
  }

  if (values.email.trim() && !/^\S+@\S+\.\S+$/.test(values.email.trim())) {
    errors.email = "Enter a valid email";
  }

  if (!values.governorate) {
    errors.governorate = "Select a governorate";
  }

  if (values.city.trim().length < 2) {
    errors.city = "Enter the city";
  }

  if (values.address.trim().length < 5) {
    errors.address = "Enter the full address";
  }

  const latitude = Number(values.latitude);
  const longitude = Number(values.longitude);

  if (
    !values.latitude.trim() ||
    !Number.isFinite(latitude) ||
    latitude < 33 ||
    latitude > 35
  ) {
    errors.latitude = "Enter a valid latitude (about 33 to 35)";
  }

  if (
    !values.longitude.trim() ||
    !Number.isFinite(longitude) ||
    longitude < 35 ||
    longitude > 37
  ) {
    errors.longitude = "Enter a valid longitude (about 35 to 37)";
  }

  return errors;
}

export default function RegisterPharmacy() {
  const [values, setValues] = useState<FormValues>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [success, setSuccess] = useState(false);

  function handleChange(
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const { name, value } = event.target;

    setValues((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function useMyLocation() {
    setLocationError("");

    if (!navigator.geolocation) {
      setLocationError("Your browser does not support location.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setValues((previous) => ({
          ...previous,
          latitude: position.coords.latitude.toFixed(6),
          longitude: position.coords.longitude.toFixed(6),
        }));
      },
      () => {
        setLocationError("Could not get your location. Enter it manually.");
      }
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError("");

    const validationErrors = validate(values);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setLoading(true);

    try {
      await registerPharmacy({
        name: values.name.trim(),
        license_number: values.license_number.trim(),
        phone: values.phone.trim(),
        email: values.email.trim() || undefined,
        governorate: values.governorate,
        city: values.city.trim(),
        address: values.address.trim(),
        latitude: Number(values.latitude),
        longitude: Number(values.longitude),
      });

      setSuccess(true);
      setValues(empty);
    } catch (error) {
      const message = isAxiosError(error)
        ? error.response?.data?.error ??
          error.response?.data?.message ??
          "Could not submit. Please try again."
        : "Could not submit. Please try again.";

      setServerError(message);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="center-box">
        <h1>Request sent</h1>
        <p>
          Your pharmacy registration request has been submitted.
          It is waiting for admin approval.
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
          <input
            id="name"
            name="name"
            value={values.name}
            onChange={handleChange}
          />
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
          <label htmlFor="email">Email (optional)</label>
          <input
            id="email"
            name="email"
            type="email"
            value={values.email}
            onChange={handleChange}
          />
          {errors.email && <span className="field-error">{errors.email}</span>}
        </div>

        <div className="field">
          <label htmlFor="governorate">Governorate</label>
          <select
            id="governorate"
            name="governorate"
            value={values.governorate}
            onChange={handleChange}
          >
            <option value="">Select a governorate</option>
            {GOVERNORATES.map((governorate) => (
              <option key={governorate} value={governorate}>
                {governorate}
              </option>
            ))}
          </select>
          {errors.governorate && (
            <span className="field-error">{errors.governorate}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor="city">City</label>
          <input
            id="city"
            name="city"
            value={values.city}
            onChange={handleChange}
          />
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
          {errors.address && (
            <span className="field-error">{errors.address}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor="latitude">Latitude</label>
          <input
            id="latitude"
            name="latitude"
            inputMode="decimal"
            placeholder="33.8938"
            value={values.latitude}
            onChange={handleChange}
          />
          {errors.latitude && (
            <span className="field-error">{errors.latitude}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor="longitude">Longitude</label>
          <input
            id="longitude"
            name="longitude"
            inputMode="decimal"
            placeholder="35.5018"
            value={values.longitude}
            onChange={handleChange}
          />
          {errors.longitude && (
            <span className="field-error">{errors.longitude}</span>
          )}
        </div>

        <button type="button" className="btn" onClick={useMyLocation}>
          Use my current location
        </button>

        {locationError && (
          <span className="field-error">{locationError}</span>
        )}

        {serverError && (
          <div className="error-box" role="alert">
            {serverError}
          </div>
        )}

        <button className="btn" type="submit" disabled={loading}>
          {loading ? "Submitting..." : "Submit for approval"}
        </button>
      </form>
    </section>
  );
}
