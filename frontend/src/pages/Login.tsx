import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { isAxiosError } from "axios";
import { login, registerManager } from "../api/auth";

type Mode = "login" | "signup";

interface Values {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  licenseNumber: string;
}

const empty: Values = {
  email: "",
  password: "",
  fullName: "",
  phone: "",
  licenseNumber: "",
};

export default function Login() {
  const [mode, setMode] = useState<Mode>("login");
  const [values, setValues] = useState<Values>(empty);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    setValues({ ...values, [e.target.name]: e.target.value });
  }

  function validate(): string {
    if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) return "Enter a valid email";
    if (mode === "login") {
      return values.password ? "" : "Enter your password";
    }
    if (values.password.length < 8) return "Password must be at least 8 characters";
    if (values.fullName.trim().length < 2) return "Enter your full name";
    if (!/^(\+961|0)?\d{7,8}$/.test(values.phone.replace(/[\s-]/g, "")))
      return "Enter a valid Lebanese phone number";
    if (values.licenseNumber.trim().length < 3) return "Enter your license number";
    return "";
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = validate();
    setError(problem);
    if (problem) return;

    setLoading(true);
    try {
      if (mode === "login") {
        const user = await login(values.email.trim(), values.password);
        window.location.assign(
          user.role === "PHARMACY_MANAGER" ? "/manage/profile" : "/"
        );
      } else {
        await registerManager({
          email: values.email.trim(),
          password: values.password,
          fullName: values.fullName.trim(),
          phone: values.phone.trim(),
          licenseNumber: values.licenseNumber.trim(),
        });
        window.location.assign("/register-pharmacy");
      }
    } catch (err) {
      setError(
        isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : "Something went wrong. Please try again."
      );
      setLoading(false);
    }
  }

  return (
    <section>
      <h1>{mode === "login" ? "Log in" : "Create a manager account"}</h1>
      <form className="form" onSubmit={handleSubmit} noValidate>
        {mode === "signup" && (
          <div className="field">
            <label htmlFor="fullName">Full name</label>
            <input
              id="fullName"
              name="fullName"
              value={values.fullName}
              onChange={handleChange}
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            value={values.email}
            onChange={handleChange}
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            value={values.password}
            onChange={handleChange}
          />
        </div>

        {mode === "signup" && (
          <>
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
            </div>
            <div className="field">
              <label htmlFor="licenseNumber">License number</label>
              <input
                id="licenseNumber"
                name="licenseNumber"
                value={values.licenseNumber}
                onChange={handleChange}
              />
            </div>
          </>
        )}

        {error && <div className="error-box" role="alert">{error}</div>}

        <button className="btn" type="submit" disabled={loading}>
          {loading
            ? "Please wait..."
            : mode === "login"
            ? "Log in"
            : "Create account"}
        </button>

        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setError("");
          }}
        >
          {mode === "login"
            ? "New pharmacy manager? Create an account"
            : "Already have an account? Log in"}
        </button>
      </form>
    </section>
  );
}