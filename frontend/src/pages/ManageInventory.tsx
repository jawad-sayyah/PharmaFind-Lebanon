import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import {
  getMedicines,
  getMyInventory,
  addInventoryItem,
  updateInventoryItem,
  deleteInventoryItem,
} from "../api/inventory";
import type { InventoryItem, Medicine } from "../types/inventory";
import Spinner from "../components/ui/Spinner";
import ErrorMessage from "../components/ui/ErrorMessage";

function errorText(err: unknown, fallback: string) {
  return isAxiosError(err) && err.response?.data?.message
    ? err.response.data.message
    : fallback;
}

function Row({ item, onChanged }: { item: InventoryItem; onChanged: () => void }) {
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [price, setPrice] = useState(String(item.unit_price));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const changed =
    Number(quantity) !== item.quantity || Number(price) !== Number(item.unit_price);

  async function save() {
    const q = Number(quantity);
    const p = Number(price);
    if (!Number.isInteger(q) || q < 0 || Number.isNaN(p) || p < 0) {
      setError("Enter a valid quantity and price");
      return;
    }
    if (q < item.reserved_quantity) {
      setError(`Quantity cannot be below the reserved amount (${item.reserved_quantity})`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updateInventoryItem(item.id, { quantity: q, unit_price: p });
      onChanged();
    } catch (err) {
      setError(errorText(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove ${item.brand_name} from your stock?`)) return;
    setBusy(true);
    setError("");
    try {
      await deleteInventoryItem(item.id);
      onChanged();
    } catch (err) {
      setError(errorText(err, "Could not remove"));
      setBusy(false);
    }
  }

  return (
    <div className="stock-row">
      <div className="stock-name">
        <strong>{item.brand_name}</strong>
        <div className="stock-sub">
          {item.strength} · Reserved: {item.reserved_quantity}
        </div>
      </div>
      <div className="stock-fields">
        <label>
          Qty
          <input
            type="number"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>
        <label>
          Price
          <input
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
      </div>
      <div className="stock-actions">
        <button className="btn" onClick={save} disabled={busy || !changed}>
          Save
        </button>
        <button className="btn btn-danger" onClick={remove} disabled={busy}>
          Remove
        </button>
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

export default function ManageInventory() {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [medicineId, setMedicineId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");

  function refreshInventory(showSpinner: boolean) {
    if (showSpinner) setLoading(true);
    setLoadError("");
    setReloadKey((value) => value + 1);
  }

  useEffect(() => {
    let active = true;

    Promise.all([getMedicines(), getMyInventory()])
      .then(([medicineData, inventoryData]) => {
        if (active) {
          setMedicines(medicineData);
          setItems(inventoryData);
          setLoadError("");
        }
      })
      .catch(() => {
        if (active) setLoadError("Could not load your stock.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  const available = medicines.filter(
    (m) => !items.some((i) => i.medicine_id === m.id)
  );

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setAddError("");
    const q = Number(quantity);
    const p = Number(price);
    if (!medicineId) return setAddError("Select a medicine");
    if (!Number.isInteger(q) || q < 0) return setAddError("Enter a valid quantity");
    if (price === "" || Number.isNaN(p) || p < 0) return setAddError("Enter a valid price");

    setAdding(true);
    try {
      await addInventoryItem({
        medicine_id: Number(medicineId),
        quantity: q,
        unit_price: p,
      });
      setMedicineId("");
      setQuantity("");
      setPrice("");
      refreshInventory(false);
    } catch (err) {
      setAddError(errorText(err, "Could not add the medicine"));
    } finally {
      setAdding(false);
    }
  }

  if (loading) return <Spinner text="Loading your stock..." />;
  if (loadError)
    return (
      <ErrorMessage
        message={loadError}
        onRetry={() => refreshInventory(true)}
      />
    );

  return (
    <section>
      <h1>Stock and prices</h1>

      <form className="form" onSubmit={handleAdd}>
        <h2>Add a medicine</h2>
        <div className="field">
          <label htmlFor="medicine">Medicine</label>
          <select
            id="medicine"
            value={medicineId}
            onChange={(e) => setMedicineId(e.target.value)}
          >
            <option value="">Select a medicine</option>
            {available.map((m) => (
              <option key={m.id} value={m.id}>
                {m.brand_name} {m.strength}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="qty">Quantity</label>
          <input
            id="qty"
            type="number"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="price">Price</label>
          <input
            id="price"
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        {addError && <div className="error-box" role="alert">{addError}</div>}
        <button className="btn" type="submit" disabled={adding}>
          {adding ? "Adding..." : "Add to stock"}
        </button>
      </form>

      <h2 className="stock-title">Your stock ({items.length})</h2>
      {items.length === 0 ? (
        <p>No medicines in stock yet.</p>
      ) : (
        <div className="stock-list">
          {items.map((item) => (
            <Row key={item.id} item={item} onChanged={() => refreshInventory(false)} />
          ))}
        </div>
      )}
    </section>
  );
}
