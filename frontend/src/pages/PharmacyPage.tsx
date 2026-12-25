import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Link, useParams } from "react-router-dom";
import { getPublicPharmacyInventory } from "../api/inventory";
import { getPharmacyDetails } from "../api/pharmacies";
import type { PharmacyDetails } from "../types/pharmacy";
import type { PharmacyInventoryListing } from "../types/inventory";
import ErrorMessage from "../components/ui/ErrorMessage";
import Spinner from "../components/ui/Spinner";
import { DAYS } from "../types/pharmacy";

interface PharmacyPageData {
  key: string;
  pharmacy: PharmacyDetails;
  inventory: PharmacyInventoryListing[];
}

interface PharmacyPageError {
  key: string;
  message: string;
}

function getErrorMessage(error: unknown) {
  if (isAxiosError(error)) {
    const message = error.response?.data?.message ?? error.response?.data?.error;
    if (typeof message === "string") return message;
  }
  return error instanceof Error ? error.message : "Could not load this pharmacy.";
}

function formatTime(value: string) {
  return value.slice(0, 5);
}

export default function PharmacyPage() {
  const { id } = useParams();
  const pharmacyId = Number(id);
  const isValidPharmacyId = Number.isSafeInteger(pharmacyId) && pharmacyId > 0;
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${id ?? ""}:${retryCount}`;
  const [data, setData] = useState<PharmacyPageData | null>(null);
  const [requestError, setRequestError] = useState<PharmacyPageError | null>(null);

  useEffect(() => {
    if (!isValidPharmacyId) return;

    let active = true;
    Promise.all([
      getPharmacyDetails(pharmacyId),
      getPublicPharmacyInventory(pharmacyId),
    ])
      .then(([pharmacy, inventory]) => {
        if (active) {
          setData({ key: requestKey, pharmacy, inventory });
          setRequestError(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setRequestError({ key: requestKey, message: getErrorMessage(error) });
        }
      });

    return () => {
      active = false;
    };
  }, [isValidPharmacyId, pharmacyId, requestKey]);

  if (!isValidPharmacyId) {
    return <ErrorMessage message="Invalid pharmacy ID." />;
  }

  const currentError =
    requestError?.key === requestKey ? requestError.message : null;
  if (currentError) {
    return (
      <ErrorMessage
        message={currentError}
        onRetry={() => setRetryCount((count) => count + 1)}
      />
    );
  }

  const currentData = data?.key === requestKey ? data : null;
  if (!currentData) return <Spinner text="Loading pharmacy details..." />;

  const { pharmacy, inventory } = currentData;

  return (
    <section className="pharmacy-page">
      <header className="pharmacy-detail-header">
        <div>
          <h1>{pharmacy.name}</h1>
          <p>
            {pharmacy.city}, {pharmacy.governorate}
          </p>
        </div>
        <Link className="btn btn-secondary" to="/search">
          Search medicines
        </Link>
      </header>

      <div className="pharmacy-detail-grid">
        <section className="pharmacy-panel" aria-labelledby="pharmacy-contact-title">
          <h2 id="pharmacy-contact-title">Contact and location</h2>
          <p>{pharmacy.address}</p>
          <p>
            {pharmacy.city}, {pharmacy.governorate}
          </p>
          <a className="pharmacy-phone" href={`tel:${pharmacy.phone}`}>
            {pharmacy.phone}
          </a>
        </section>

        <section className="pharmacy-panel" aria-labelledby="pharmacy-hours-title">
          <h2 id="pharmacy-hours-title">Opening hours</h2>
          {pharmacy.hours.length === 0 ? (
            <p>Opening hours are not available.</p>
          ) : (
            <dl className="pharmacy-hours-list">
              {DAYS.map((day, dayOfWeek) => {
                const hours = pharmacy.hours.find(
                  (entry) => entry.day_of_week === dayOfWeek,
                );
                return (
                  <div className="pharmacy-hours-row" key={day}>
                    <dt>{day}</dt>
                    <dd>
                      {!hours
                        ? "Not listed"
                        : hours.is_closed
                          ? "Closed"
                          : `${formatTime(hours.open_time)}–${formatTime(hours.close_time)}`}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </section>
      </div>

      <section className="pharmacy-inventory-section" aria-labelledby="pharmacy-inventory-title">
        <h2 id="pharmacy-inventory-title">Medicine availability</h2>
        {inventory.length === 0 ? (
          <p className="pharmacy-empty-inventory">
            No medicines are currently listed by this pharmacy.
          </p>
        ) : (
          <div className="pharmacy-inventory-list">
            {inventory.map((item) => {
              const inStock = item.is_available && item.available_quantity > 0;
              return (
                <article className="pharmacy-inventory-card" key={item.id}>
                  <div>
                    <h3>{item.brand_name}</h3>
                    <p>
                      {item.generic_name} · {item.strength}
                    </p>
                    <p>
                      {item.category_name} · {item.dosage_form}
                    </p>
                  </div>
                  <div className="pharmacy-inventory-meta">
                    <strong>Price: {item.unit_price.toFixed(2)}</strong>
                    <span className={inStock ? "catalog-status active" : "catalog-status inactive"}>
                      {inStock
                        ? `${item.available_quantity} available`
                        : "Currently unavailable"}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
