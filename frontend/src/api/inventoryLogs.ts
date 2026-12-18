import api from "./axios";
import type { InventoryLog } from "../types/inventoryLog";

export async function getMyInventoryLogs(): Promise<InventoryLog[]> {
  const res = await api.get("/pharmacies/me/inventory-logs");
  if (!Array.isArray(res.data)) throw new Error("Invalid response");
  return res.data;
}