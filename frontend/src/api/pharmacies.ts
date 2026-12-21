import api from "./axios";
import type {
  NewPharmacy,
  Pharmacy,
  PharmacyHour,
  PharmacyRegistration,
} from "../types/pharmacy";

interface ApiPharmacy {
  id: number;
  name: string;
  licenseNumber: string;
  phone: string;
  city: string;
  address: string;
}

interface ApiHour {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

function toPharmacy(p: ApiPharmacy): Pharmacy {
  return {
    id: p.id,
    name: p.name,
    license_number: p.licenseNumber,
    phone: p.phone,
    city: p.city,
    address: p.address,
  };
}

function toHour(h: ApiHour): PharmacyHour {
  return {
    day_of_week: h.dayOfWeek,
    open_time: h.openTime,
    close_time: h.closeTime,
    is_closed: h.isClosed,
  };
}

export async function registerPharmacy(data: NewPharmacy) {
  const res = await api.post("/pharmacies", {
    name: data.name,
    licenseNumber: data.license_number,
    phone: data.phone,
    email: data.email,
    governorate: data.governorate,
    city: data.city,
    address: data.address,
    latitude: data.latitude,
    longitude: data.longitude,
  });
  return res.data.pharmacy;
}

export async function getMyPharmacy(): Promise<Pharmacy> {
  const res = await api.get("/pharmacies", { params: { mine: true } });
  const list = res.data?.pharmacies;
  if (!Array.isArray(list) || list.length === 0)
    throw new Error("No pharmacy found");
  return toPharmacy(list[0]);
}

export async function updateMyPharmacy(data: PharmacyRegistration) {
  const pharmacy = await getMyPharmacy();
  const res = await api.put(`/pharmacies/${pharmacy.id}`, {
    name: data.name,
    phone: data.phone,
    city: data.city,
    address: data.address,
  });
  return res.data.pharmacy;
}

export async function getMyHours(): Promise<PharmacyHour[]> {
  const pharmacy = await getMyPharmacy();
  const res = await api.get(`/pharmacies/${pharmacy.id}/hours`);
  const list = res.data?.hours;
  if (!Array.isArray(list)) throw new Error("Invalid response");
  return list.map(toHour);
}

export async function saveMyHours(hours: PharmacyHour[]) {
  const pharmacy = await getMyPharmacy();
  const res = await api.put(`/pharmacies/${pharmacy.id}/hours`, {
    hours: hours.map((h) => ({
      dayOfWeek: h.day_of_week,
      openTime: h.open_time,
      closeTime: h.close_time,
      isClosed: h.is_closed,
    })),
  });
  return res.data.hours;
}