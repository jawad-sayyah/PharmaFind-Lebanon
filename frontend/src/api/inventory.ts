import api from "./axios";
import type { InventoryInput, InventoryItem, Medicine } from "../types/inventory";

interface ApiMedicine {
  id: number;
  brandName: string;
  genericName: string;
  strength: string;
}

interface ApiInventoryItem {
  id: number;
  medicineId: number;
  brandName: string;
  strength: string;
  quantity: number;
  reservedQuantity: number;
  unitPrice: string;
}

export async function getMedicines(): Promise<Medicine[]> {
  const all: Medicine[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const res = await api.get("/medicines", { params: { page, pageSize: 50 } });
    const list = res.data?.medicines;
    if (!Array.isArray(list)) throw new Error("Invalid response");
    for (const m of list as ApiMedicine[]) {
      all.push({
        id: m.id,
        brand_name: m.brandName,
        generic_name: m.genericName,
        strength: m.strength,
      });
    }
    totalPages = res.data?.pagination?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages && page <= 20);
  return all;
}

export async function getMyInventory(): Promise<InventoryItem[]> {
  const res = await api.get("/inventory");
  const list = res.data?.items;
  if (!Array.isArray(list)) throw new Error("Invalid response");
  return (list as ApiInventoryItem[]).map((i) => ({
    id: i.id,
    medicine_id: i.medicineId,
    brand_name: i.brandName,
    strength: i.strength,
    quantity: i.quantity,
    reserved_quantity: i.reservedQuantity,
    unit_price: Number(i.unitPrice),
  }));
}

async function getInventoryPharmacyId(): Promise<number> {
  const res = await api.get("/inventory");
  const id = res.data?.pharmacy?.id;
  if (typeof id !== "number") throw new Error("No pharmacy found");
  return id;
}

export async function addInventoryItem(data: InventoryInput) {
  const pharmacyId = await getInventoryPharmacyId();
  const res = await api.post("/inventory", {
    pharmacyId,
    medicineId: data.medicine_id,
    quantity: data.quantity,
    unitPrice: data.unit_price,
    isAvailable: true,
  });
  return res.data.item;
}

export async function updateInventoryItem(
  id: number,
  data: { quantity: number; unit_price: number }
) {
  const res = await api.put(`/inventory/${id}`, {
    quantity: data.quantity,
    unitPrice: data.unit_price,
    isAvailable: data.quantity > 0,
  });
  return res.data.item;
}

export async function deleteInventoryItem(id: number) {
  const res = await api.put(`/inventory/${id}`, {
    quantity: 0,
    isAvailable: false,
    notes: "Removed from listing",
  });
  return res.data.item;
}