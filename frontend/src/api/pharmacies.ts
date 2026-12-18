import api from "./axios";
import type {
  NewPharmacy,
  Pharmacy,
  PharmacyHour,
  PharmacyRegistration,
} from "../types/pharmacy";

export async function registerPharmacy(data: NewPharmacy) {
  const res = await api.post("/pharmacies", data);
  return res.data;
}

export async function getMyPharmacy(): Promise<Pharmacy> {
  const res = await api.get("/pharmacies/me");
  if (!res.data || typeof res.data !== "object" || Array.isArray(res.data))
    throw new Error("Invalid response");
  return res.data;
}

export async function updateMyPharmacy(data: PharmacyRegistration) {
  const res = await api.put("/pharmacies/me", data);
  return res.data;
}

export async function getMyHours(): Promise<PharmacyHour[]> {
  const res = await api.get("/pharmacies/me/hours");
  if (!Array.isArray(res.data)) throw new Error("Invalid response");
  return res.data;
}

export async function saveMyHours(hours: PharmacyHour[]) {
  const res = await api.put("/pharmacies/me/hours", hours);
  return res.data;
}