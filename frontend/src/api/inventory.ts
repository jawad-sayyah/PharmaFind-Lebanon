import api from "./axios";
import type { InventoryInput, InventoryItem, Medicine } from "../types/inventory";

export async function getMedicines(): Promise<Medicine[]> {
  const res = await api.get("/medicines");
  if (!Array.isArray(res.data)) throw new Error("Invalid response");
  return res.data;
}

export async function getMyInventory(): Promise<InventoryItem[]> {
  const res = await api.get("/pharmacies/me/inventory");
  if (!Array.isArray(res.data)) throw new Error("Invalid response");
  return res.data;
}

export async function addInventoryItem(data: InventoryInput) {
  const res = await api.post("/pharmacies/me/inventory", data);
  return res.data;
}

export async function updateInventoryItem(
  id: number,
  data: { quantity: number; unit_price: number }
) {
  const res = await api.put(`/pharmacies/me/inventory/${id}`, data);
  return res.data;
}

export async function deleteInventoryItem(id: number) {
  const res = await api.delete(`/pharmacies/me/inventory/${id}`);
  return res.data;
}