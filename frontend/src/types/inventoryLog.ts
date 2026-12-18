export interface InventoryLog {
  id: number;
  medicine_name: string;
  change_type: string;
  quantity_before: number;
  quantity_after: number;
  price_before: number | null;
  price_after: number | null;
  created_at: string;
}