export interface PharmacyRegistration {
  name: string;
  license_number: string;
  phone: string;
  city: string;
  address: string;
}

export interface NewPharmacy extends PharmacyRegistration {
  email?: string;
  governorate: string;
  latitude: number;
  longitude: number;
}

export interface Pharmacy extends PharmacyRegistration {
  id: number;
}

export interface PharmacyHour {
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
}

export const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];