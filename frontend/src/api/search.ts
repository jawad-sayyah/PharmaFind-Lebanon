import api from "./axios";

export type SearchSort = "name" | "price_asc" | "price_desc" | "availability";
export type SearchDocumentRequirement = "NONE" | "PRESCRIPTION" | "CONTROLLED_AUTH";

export interface MedicineSearchQuery {
  q?: string;
  categoryId?: number;
  dosageForm?: string;
  strength?: string;
  documentRequirement?: SearchDocumentRequirement;
  inStock?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort: SearchSort;
  page: number;
  pageSize: number;
}

export interface SearchMedicine {
  id: number;
  categoryId: number;
  categoryName: string;
  brandName: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  description: string | null;
  documentRequirement: SearchDocumentRequirement;
  isActive: boolean;
  pharmacyCount: number;
  inStockCount: number;
  totalAvailableUnits: number;
  minPrice: number | null;
  maxPrice: number | null;
}

export interface MedicineSearchResponse {
  medicines: SearchMedicine[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export async function searchMedicines(
  query: MedicineSearchQuery,
): Promise<MedicineSearchResponse> {
  const response = await api.get<MedicineSearchResponse>("/medicines", {
    params: {
      ...query,
      inStock: query.inStock ? true : undefined,
    },
  });

  if (!Array.isArray(response.data?.medicines) || !response.data?.pagination) {
    throw new Error("Invalid medicine search response");
  }

  return response.data;
}
