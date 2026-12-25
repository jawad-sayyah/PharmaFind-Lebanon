
import api from "./axios";

export interface CatalogMedicine {
  id: number;
  categoryId: number;
  categoryName: string;
  brandName: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  description: string | null;
  documentRequirement: "NONE" | "PRESCRIPTION" | "CONTROLLED_AUTH";
  isActive: boolean;
}

export interface MedicineCategory {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface MedicineInput {
  categoryId: number;
  brandName: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  description?: string;
  documentRequirement: "NONE" | "PRESCRIPTION" | "CONTROLLED_AUTH";
  isActive: boolean;
}

export interface CategoryInput {
  name: string;
  description?: string;
  isActive: boolean;
}

export async function getCatalogMedicines(): Promise<CatalogMedicine[]> {
  const all: CatalogMedicine[] = [];
  let page = 1;
  let totalPages: number;

  do {
    const response = await api.get("/medicines", {
      params: {
        page,
        pageSize: 50,
        includeAll: true,
      },
    });

    const medicines = response.data?.medicines;

    if (!Array.isArray(medicines)) {
      throw new Error("Invalid medicines response");
    }

    all.push(...medicines);
    totalPages = response.data?.pagination?.totalPages ?? 1;
    page++;
  } while (page <= totalPages);

  return all;
}

export async function getCatalogCategories(): Promise<MedicineCategory[]> {
  const response = await api.get("/medicine-categories", {
    params: { includeAll: true },
  });

  if (!Array.isArray(response.data?.categories)) {
    throw new Error("Invalid categories response");
  }

  return response.data.categories;
}

export async function createMedicine(data: MedicineInput) {
  const response = await api.post("/medicines", data);
  return response.data.medicine;
}

export async function updateMedicine(
  id: number,
  data: MedicineInput
) {
  const response = await api.put(`/medicines/${id}`, data);
  return response.data.medicine;
}

export async function createCategory(data: CategoryInput) {
  const response = await api.post("/medicine-categories", data);
  return response.data.category;
}

export async function updateCategory(
  id: number,
  data: CategoryInput
) {
  const response = await api.put(`/medicine-categories/${id}`, data);
  return response.data.category;
}
