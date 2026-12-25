export interface InventoryLog {
  id: number;
  brand_name: string;
  strength: string;
  action_type: string;
  quantity_change: number;
  quantity_before: number;
  quantity_after: number;
  notes: string | null;
  created_at: string;
}
