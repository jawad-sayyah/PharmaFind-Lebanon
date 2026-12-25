import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { getCatalogCategories } from "../api/catalog";
import type { MedicineCategory } from "../api/catalog";
import {
  searchMedicines,
  type MedicineSearchQuery,
  type MedicineSearchResponse,
  type SearchDocumentRequirement,
  type SearchSort,
} from "../api/search";
import ErrorMessage from "../components/ui/ErrorMessage";
import Spinner from "../components/ui/Spinner";

const PAGE_SIZE = 12;

interface SearchFormValues {
  q: string;
  categoryId: string;
  dosageForm: string;
  strength: string;
  documentRequirement: "" | SearchDocumentRequirement;
  inStock: boolean;
  minPrice: string;
  maxPrice: string;
  sort: SearchSort;
}

const emptyFilters: SearchFormValues = {
  q: "",
  categoryId: "",
  dosageForm: "",
  strength: "",
  documentRequirement: "",
  inStock: false,
  minPrice: "",
  maxPrice: "",
  sort: "name",
};

function getErrorMessage(error: unknown, fallback: string) {
  if (isAxiosError(error) && typeof error.response?.data?.message === "string") {
    return error.response.data.message;
  }
  return error instanceof Error ? error.message : fallback;
}

function getDocumentRequirementLabel(requirement: SearchDocumentRequirement) {
  switch (requirement) {
    case "PRESCRIPTION":
      return "Prescription required";
    case "CONTROLLED_AUTH":
      return "Controlled authorization required";
    default:
      return "No document required";
  }
}

export default function Search() {
  const [form, setForm] = useState<SearchFormValues>(emptyFilters);
  const [filters, setFilters] = useState<Omit<MedicineSearchQuery, "page" | "pageSize">>({
    sort: "name",
  });
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<MedicineSearchResponse | null>(null);
  const [categories, setCategories] = useState<MedicineCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryError, setCategoryError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [retrySearch, setRetrySearch] = useState(0);
  const [retryCategories, setRetryCategories] = useState(0);

  useEffect(() => {
    let cancelled = false;

    getCatalogCategories()
      .then((categoryData) => {
        if (!cancelled) setCategories(categoryData.filter((category) => category.isActive));
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setCategoryError(getErrorMessage(error, "Could not load medicine categories."));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [retryCategories]);

  useEffect(() => {
    let cancelled = false;

    searchMedicines({ ...filters, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (!cancelled) setResults(data);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSearchError(getErrorMessage(error, "Could not search medicines."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters, page, retrySearch]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError("");

    const minPrice = form.minPrice.trim() ? Number(form.minPrice) : undefined;
    const maxPrice = form.maxPrice.trim() ? Number(form.maxPrice) : undefined;

    if (
      (minPrice !== undefined && (!Number.isFinite(minPrice) || minPrice < 0)) ||
      (maxPrice !== undefined && (!Number.isFinite(maxPrice) || maxPrice < 0))
    ) {
      setValidationError("Enter valid non-negative prices.");
      return;
    }

    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      setValidationError("Minimum price cannot be greater than maximum price.");
      return;
    }

    setLoading(true);
    setSearchError("");
    setPage(1);
    setFilters({
      q: form.q.trim() || undefined,
      categoryId: form.categoryId ? Number(form.categoryId) : undefined,
      dosageForm: form.dosageForm.trim() || undefined,
      strength: form.strength.trim() || undefined,
      documentRequirement: form.documentRequirement || undefined,
      inStock: form.inStock,
      minPrice,
      maxPrice,
      sort: form.sort,
    });
  }

  function clearFilters() {
    setLoading(true);
    setSearchError("");
    setForm(emptyFilters);
    setFilters({ sort: "name" });
    setPage(1);
    setValidationError("");
  }

  function navigateToPage(nextPage: number) {
    setLoading(true);
    setSearchError("");
    setPage(nextPage);
  }

  return (
    <section className="search-page">
      <h1>Search medicines</h1>
      <p>Search the medicine catalog and compare availability and prices.</p>

      {categoryError && (
        <ErrorMessage
          message={categoryError}
          onRetry={() => {
            setCategoryError("");
            setRetryCategories((value) => value + 1);
          }}
        />
      )}

      <form className="form search-filters" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="medicine-query">Medicine name or manufacturer</label>
          <input
            id="medicine-query"
            type="search"
            value={form.q}
            onChange={(event) => setForm({ ...form, q: event.target.value })}
            placeholder="Search medicines"
          />
        </div>

        <div className="field">
          <label htmlFor="category-filter">Category</label>
          <select
            id="category-filter"
            value={form.categoryId}
            onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="dosage-form-filter">Dosage form</label>
          <input
            id="dosage-form-filter"
            value={form.dosageForm}
            onChange={(event) => setForm({ ...form, dosageForm: event.target.value })}
            placeholder="Tablet, capsule, etc."
          />
        </div>

        <div className="field">
          <label htmlFor="strength-filter">Strength</label>
          <input
            id="strength-filter"
            value={form.strength}
            onChange={(event) => setForm({ ...form, strength: event.target.value })}
            placeholder="e.g. 500 mg"
          />
        </div>

        <div className="field">
          <label htmlFor="document-filter">Document requirement</label>
          <select
            id="document-filter"
            value={form.documentRequirement}
            onChange={(event) =>
              setForm({
                ...form,
                documentRequirement: event.target.value as SearchFormValues["documentRequirement"],
              })
            }
          >
            <option value="">Any requirement</option>
            <option value="NONE">No document required</option>
            <option value="PRESCRIPTION">Prescription</option>
            <option value="CONTROLLED_AUTH">Controlled authorization</option>
          </select>
        </div>

        <div className="search-price-fields">
          <div className="field">
            <label htmlFor="min-price-filter">Minimum price</label>
            <input
              id="min-price-filter"
              type="number"
              min="0"
              step="0.01"
              value={form.minPrice}
              onChange={(event) => setForm({ ...form, minPrice: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="max-price-filter">Maximum price</label>
            <input
              id="max-price-filter"
              type="number"
              min="0"
              step="0.01"
              value={form.maxPrice}
              onChange={(event) => setForm({ ...form, maxPrice: event.target.value })}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="sort-filter">Sort by</label>
          <select
            id="sort-filter"
            value={form.sort}
            onChange={(event) => setForm({ ...form, sort: event.target.value as SearchSort })}
          >
            <option value="name">Name</option>
            <option value="price_asc">Lowest price</option>
            <option value="price_desc">Highest price</option>
            <option value="availability">Availability</option>
          </select>
        </div>

        <label className="search-stock-filter">
          <input
            type="checkbox"
            checked={form.inStock}
            onChange={(event) => setForm({ ...form, inStock: event.target.checked })}
          />
          Only show medicines in stock
        </label>

        {validationError && (
          <div className="field-error search-validation-error" role="alert">
            {validationError}
          </div>
        )}

        <div className="search-filter-actions">
          <button className="btn" type="submit" disabled={loading}>
            {loading ? "Searching..." : "Search"}
          </button>
          <button className="btn btn-secondary" type="button" onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      </form>

      {searchError ? (
        <ErrorMessage
          message={searchError}
          onRetry={() => {
            setLoading(true);
            setSearchError("");
            setRetrySearch((value) => value + 1);
          }}
        />
      ) : loading ? (
        <Spinner text="Searching medicines..." />
      ) : results ? (
        <>
          <p className="search-summary" role="status">
            {results.pagination.total} medicine{results.pagination.total === 1 ? "" : "s"} found
          </p>

          {results.medicines.length === 0 ? (
            <p className="search-empty">No medicines match these filters.</p>
          ) : (
            <div className="search-results">
              {results.medicines.map((medicine) => (
                <article className="search-result-card" key={medicine.id}>
                  <div className="search-result-heading">
                    <h2>{medicine.brandName}</h2>
                    <span
                      className={
                        medicine.totalAvailableUnits > 0
                          ? "catalog-status active"
                          : "catalog-status inactive"
                      }
                    >
                      {medicine.totalAvailableUnits > 0 ? "In stock" : "Currently unavailable"}
                    </span>
                  </div>
                  <p>{medicine.genericName} · {medicine.strength}</p>
                  <p>{medicine.categoryName} · {medicine.dosageForm}</p>
                  <p>Manufacturer: {medicine.manufacturer}</p>
                  <p>{getDocumentRequirementLabel(medicine.documentRequirement)}</p>
                  <p>
                    {medicine.inStockCount}{" "}
                    {medicine.inStockCount === 1 ? "pharmacy" : "pharmacies"} in stock ·{" "}
                    {medicine.totalAvailableUnits} available unit
                    {medicine.totalAvailableUnits === 1 ? "" : "s"}
                  </p>
                  <p>
                    {medicine.minPrice === null
                      ? "No listed price"
                      : `Lowest listed price: ${medicine.minPrice.toFixed(2)}`}
                  </p>
                </article>
              ))}
            </div>
          )}

          {results.pagination.totalPages > 1 && (
            <nav className="search-pagination" aria-label="Search result pages">
              <button
                className="btn btn-secondary"
                type="button"
                disabled={page <= 1}
                onClick={() => navigateToPage(Math.max(1, page - 1))}
              >
                Previous
              </button>
              <span>
                Page {results.pagination.page} of {results.pagination.totalPages}
              </span>
              <button
                className="btn btn-secondary"
                type="button"
                disabled={page >= results.pagination.totalPages}
                onClick={() =>
                  navigateToPage(Math.min(results.pagination.totalPages, page + 1))
                }
              >
                Next
              </button>
            </nav>
          )}
        </>
      ) : null}
    </section>
  );
}