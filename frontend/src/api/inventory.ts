import api from "./axios";
import type {
  InventoryInput,
  InventoryItem,
  Medicine,
  PharmacyInventoryListing,
} from "../types/inventory";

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

interface ApiPharmacyInventoryListing extends ApiInventoryItem {
  genericName: string;
  dosageForm: string;
  manufacturer: string;
  categoryName: string;
  availableQuantity: number;
  isAvailable: boolean;
}

export async function getMedicines(): Promise<Medicine[]> {
  const all: Medicine[] = [];
  let page = 1;
  let totalPages: number;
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

export async function getPublicPharmacyInventory(
  pharmacyId: number
): Promise<PharmacyInventoryListing[]> {
  const res = await api.get(`/inventory/pharmacy/${pharmacyId}`);
  const list = res.data?.items;
  if (!Array.isArray(list)) throw new Error("Invalid pharmacy inventory response");

  return (list as ApiPharmacyInventoryListing[]).map((item) => ({
    id: item.id,
    medicine_id: item.medicineId,
    brand_name: item.brandName,
    generic_name: item.genericName,
    strength: item.strength,
    dosage_form: item.dosageForm,
    manufacturer: item.manufacturer,
    category_name: item.categoryName,
    quantity: item.quantity,
    reserved_quantity: item.reservedQuantity,
    available_quantity: item.availableQuantity,
    unit_price: Number(item.unitPrice),
    is_available: item.isAvailable,
  }));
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