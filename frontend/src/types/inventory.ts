export interface Medicine {
  id: number;
  name: string;
}

export interface InventoryItem {
  id: number;
  medicine_id: number;
  medicine_name: string;
  quantity: number;
  price: number;
}

export interface InventoryInput {
  medicine_id: number;
  quantity: number;
  price: number;
}
