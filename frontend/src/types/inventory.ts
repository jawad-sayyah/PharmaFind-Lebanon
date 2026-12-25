export interface Medicine {
  id: number;
  brand_name: string;
  generic_name: string;
  strength: string;
}

export interface InventoryItem {
  id: number;
  medicine_id: number;
  brand_name: string;
  strength: string;
  quantity: number;
  reserved_quantity: number;
  unit_price: number;
}

export interface PharmacyInventoryListing extends InventoryItem {
  generic_name: string;
  dosage_form: string;
  manufacturer: string;
  category_name: string;
  available_quantity: number;
  is_available: boolean;
}

export interface InventoryInput {
  medicine_id: number;
  quantity: number;
  unit_price: number;
}