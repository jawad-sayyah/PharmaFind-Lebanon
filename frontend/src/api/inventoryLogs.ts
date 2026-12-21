import api from "./axios";
import type { InventoryLog } from "../types/inventoryLog";

interface ApiLog {
  id: number;
  brandName: string;
  strength: string;
  actionType: string;
  quantityChange: number;
  quantityBefore: number;
  quantityAfter: number;
  notes: string | null;
  createdAt: string;
}

export async function getMyInventoryLogs(): Promise<InventoryLog[]> {
  const res = await api.get("/inventory-logs");
  const list = res.data?.logs;
  if (!Array.isArray(list)) throw new Error("Invalid response");
  return (list as ApiLog[]).map((l) => ({
    id: l.id,
    brand_name: l.brandName,
    strength: l.strength,
    action_type: l.actionType,
    quantity_change: l.quantityChange,
    quantity_before: l.quantityBefore,
    quantity_after: l.quantityAfter,
    notes: l.notes,
    created_at: l.createdAt,
  }));
}