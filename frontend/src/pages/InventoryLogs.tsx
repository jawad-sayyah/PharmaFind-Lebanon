import { useEffect, useState } from "react";
import { getMyInventoryLogs } from "../api/inventoryLogs";
import type { InventoryLog } from "../types/inventoryLog";
import Spinner from "../components/ui/Spinner";
import ErrorMessage from "../components/ui/ErrorMessage";

function formatDate(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

function label(type: string) {
  return type.charAt(0).toUpperCase() + type.slice(1).toLowerCase().replace(/_/g, " ");
}

export default function InventoryLogs() {
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setLogs(await getMyInventoryLogs());
    } catch {
      setError("Could not load the stock history.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Spinner text="Loading stock history..." />;
  if (error) return <ErrorMessage message={error} onRetry={load} />;

  return (
    <section>
      <h1>Stock history</h1>
      {logs.length === 0 ? (
        <p>No stock changes yet.</p>
      ) : (
        <div className="log-list">
          {logs.map((log) => (
            <div className="log-row" key={log.id}>
              <div className="log-top">
                <strong>
                  {log.brand_name} {log.strength}
                </strong>
                <span className="log-type">{label(log.action_type)}</span>
              </div>
              <div className="log-detail">
                Quantity: {log.quantity_before} → {log.quantity_after} (
                {log.quantity_change > 0 ? "+" : ""}
                {log.quantity_change})
              </div>
              {log.notes && <div className="log-detail">Note: {log.notes}</div>}
              <div className="log-date">{formatDate(log.created_at)}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
