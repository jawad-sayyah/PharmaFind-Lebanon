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

export interface InventoryInput {
  medicine_id: number;
  quantity: number;
  unit_price: number;
}