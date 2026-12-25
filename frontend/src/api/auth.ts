import api from "./axios";

export interface SessionUser {
  id: number;
  role: "CUSTOMER" | "PHARMACY_MANAGER" | "ADMIN";
  email: string;
  fullName: string;
}

interface AuthResult {
  token: string;
  user: SessionUser;
}

function saveSession(result: AuthResult) {
  localStorage.setItem("token", result.token);
  localStorage.setItem("user", JSON.stringify(result.user));
}


export async function login(email: string, password: string) {
  const res = await api.post("/auth/login", { email, password });
  saveSession(res.data);
  return res.data.user as SessionUser;
}

export async function registerManager(data: {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  licenseNumber: string;
}) {
  const res = await api.post("/auth/register", {
    role: "PHARMACY_MANAGER",
    ...data,
  });
  saveSession(res.data);
  return res.data.user as SessionUser;
}

export async function logout() {
  try {
    await api.post("/auth/logout");
  } catch {
    // the local session is removed below even if the request fails
  }
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

export function getStoredUser(): SessionUser | null {
  try {
    const raw = localStorage.getItem("user");
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}