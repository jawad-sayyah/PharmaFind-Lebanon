
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";

import {
  getCatalogMedicines,
  getCatalogCategories,
  createMedicine,
  updateMedicine,
  createCategory,
  updateCategory,
} from "../api/catalog";

import type {
  CatalogMedicine,
  MedicineCategory,
  MedicineInput,
  CategoryInput,
} from "../api/catalog";

import Spinner from "../components/ui/Spinner";
import ErrorMessage from "../components/ui/ErrorMessage";

type Tab = "medicines" | "categories";

const emptyMedicine: MedicineInput = {
  categoryId: 0,
  brandName: "",
  genericName: "",
  strength: "",
  dosageForm: "",
  manufacturer: "",
  description: "",
  documentRequirement: "NONE",
  isActive: true,
};

const emptyCategory: CategoryInput = {
  name: "",
  description: "",
  isActive: true,
};

function getErrorMessage(error: unknown) {
  return isAxiosError(error) && error.response?.data?.message
    ? error.response.data.message
    : "Something went wrong. Please try again.";
}

export default function ManageCatalog() {
  const [tab, setTab] = useState<Tab>("medicines");

  const [medicines, setMedicines] = useState<CatalogMedicine[]>([]);
  const [categories, setCategories] = useState<MedicineCategory[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [medicineForm, setMedicineForm] =
    useState<MedicineInput>(emptyMedicine);
  const [categoryForm, setCategoryForm] =
    useState<CategoryInput>(emptyCategory);

  const [editingMedicine, setEditingMedicine] =
    useState<number | null>(null);
  const [editingCategory, setEditingCategory] =
    useState<number | null>(null);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState("");

  function refreshCatalog() {
    setLoading(true);
    setLoadError("");
    setReloadKey((value) => value + 1);
  }

  useEffect(() => {
    let active = true;

    Promise.all([getCatalogMedicines(), getCatalogCategories()])
      .then(([medicineData, categoryData]) => {
        if (active) {
          setMedicines(medicineData);
          setCategories(categoryData);
          setLoadError("");
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  function resetMedicineForm() {
    setMedicineForm(emptyMedicine);
    setEditingMedicine(null);
    setFormError("");
  }

  function resetCategoryForm() {
    setCategoryForm(emptyCategory);
    setEditingCategory(null);
    setFormError("");
  }

  function startEditMedicine(medicine: CatalogMedicine) {
    setMedicineForm({
      categoryId: medicine.categoryId,
      brandName: medicine.brandName,
      genericName: medicine.genericName,
      strength: medicine.strength,
      dosageForm: medicine.dosageForm,
      manufacturer: medicine.manufacturer,
      description: medicine.description ?? "",
      documentRequirement: medicine.documentRequirement,
      isActive: medicine.isActive,
    });

    setEditingMedicine(medicine.id);
    setFormError("");
    setMessage("");
    setTab("medicines");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startEditCategory(category: MedicineCategory) {
    setCategoryForm({
      name: category.name,
      description: category.description ?? "",
      isActive: category.isActive,
    });

    setEditingCategory(category.id);
    setFormError("");
    setMessage("");
    setTab("categories");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleMedicineSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setMessage("");

    if (medicineForm.categoryId <= 0) {
      setFormError("Please select a category.");
      return;
    }

    if (
      !medicineForm.brandName.trim() ||
      !medicineForm.genericName.trim() ||
      !medicineForm.strength.trim() ||
      !medicineForm.dosageForm.trim() ||
      !medicineForm.manufacturer.trim()
    ) {
      setFormError("Please complete all required fields.");
      return;
    }

    setSaving(true);

    try {
      const data: MedicineInput = {
        ...medicineForm,
        brandName: medicineForm.brandName.trim(),
        genericName: medicineForm.genericName.trim(),
        strength: medicineForm.strength.trim(),
        dosageForm: medicineForm.dosageForm.trim(),
        manufacturer: medicineForm.manufacturer.trim(),
        description: medicineForm.description?.trim() ?? "",
      };

      if (editingMedicine !== null) {
        await updateMedicine(editingMedicine, data);
        setMessage("Medicine updated successfully.");
      } else {
        await createMedicine(data);
        setMessage("Medicine added successfully.");
      }

      resetMedicineForm();
      refreshCatalog();
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCategorySubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setMessage("");

    if (categoryForm.name.trim().length < 2) {
      setFormError("Category name must contain at least 2 characters.");
      return;
    }

    setSaving(true);

    try {
      const data: CategoryInput = {
        ...categoryForm,
        name: categoryForm.name.trim(),
        description: categoryForm.description?.trim() ?? "",
      };

      if (editingCategory !== null) {
        await updateCategory(editingCategory, data);
        setMessage("Category updated successfully.");
      } else {
        await createCategory(data);
        setMessage("Category added successfully.");
      }

      resetCategoryForm();
      refreshCatalog();
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <Spinner text="Loading medicine catalog..." />;
  }

  if (loadError) {
    return (
      <ErrorMessage
        message={loadError}
        onRetry={refreshCatalog}
      />
    );
  }

  const activeCategories = categories.filter(
    (category) => category.isActive
  );

  return (
    <section>
      <h1>Medicine Catalog Management</h1>
      <p>
        Manage the central medicine catalog and its categories.
      </p>

      <div className="catalog-tabs">
        <button
          type="button"
          className={`btn ${tab === "medicines" ? "" : "btn-secondary"}`}
          onClick={() => {
            setTab("medicines");
            setFormError("");
            setMessage("");
          }}
        >
          Medicines ({medicines.length})
        </button>

        <button
          type="button"
          className={`btn ${tab === "categories" ? "" : "btn-secondary"}`}
          onClick={() => {
            setTab("categories");
            setFormError("");
            setMessage("");
          }}
        >
          Categories ({categories.length})
        </button>
      </div>

      {formError && (
        <div className="error-box" role="alert">
          {formError}
        </div>
      )}

      {message && (
        <div className="success-box" role="status">
          {message}
        </div>
      )}

      {tab === "medicines" && (
        <>
          <form className="form catalog-form" onSubmit={handleMedicineSubmit}>
            <h2>
              {editingMedicine !== null
                ? "Edit medicine"
                : "Add a new medicine"}
            </h2>

            <div className="field">
              <label htmlFor="categoryId">Category *</label>
              <select
                id="categoryId"
                value={medicineForm.categoryId}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    categoryId: Number(event.target.value),
                  })
                }
                required
              >
                <option value={0}>Select category</option>
                {categories.map((category) => (
                  <option
                    key={category.id}
                    value={category.id}
                    disabled={!category.isActive}
                  >
                    {category.name}
                    {!category.isActive ? " (Inactive)" : ""}
                  </option>
                ))}
              </select>
              {activeCategories.length === 0 && (
                <small>Please create an active category first.</small>
              )}
            </div>

            <div className="field">
              <label htmlFor="brandName">Brand name *</label>
              <input
                id="brandName"
                value={medicineForm.brandName}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    brandName: event.target.value,
                  })
                }
                required
              />
            </div>

            <div className="field">
              <label htmlFor="genericName">Generic name *</label>
              <input
                id="genericName"
                value={medicineForm.genericName}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    genericName: event.target.value,
                  })
                }
                required
              />
            </div>

            <div className="field">
              <label htmlFor="strength">Strength *</label>
              <input
                id="strength"
                placeholder="Example: 500 mg"
                value={medicineForm.strength}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    strength: event.target.value,
                  })
                }
                required
              />
            </div>

            <div className="field">
              <label htmlFor="dosageForm">Dosage form *</label>
              <input
                id="dosageForm"
                placeholder="Example: Tablet"
                value={medicineForm.dosageForm}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    dosageForm: event.target.value,
                  })
                }
                required
              />
            </div>

            <div className="field">
              <label htmlFor="manufacturer">Manufacturer *</label>
              <input
                id="manufacturer"
                value={medicineForm.manufacturer}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    manufacturer: event.target.value,
                  })
                }
                required
              />
            </div>

            <div className="field">
              <label htmlFor="description">Description</label>
              <textarea
                id="description"
                rows={3}
                value={medicineForm.description}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    description: event.target.value,
                  })
                }
              />
            </div>

            <div className="field">
              <label htmlFor="documentRequirement">
                Document requirement
              </label>
              <select
                id="documentRequirement"
                value={medicineForm.documentRequirement}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    documentRequirement: event.target.value as MedicineInput["documentRequirement"],
                  })
                }
              >
                <option value="NONE">None</option>
                <option value="PRESCRIPTION">Prescription</option>
                <option value="CONTROLLED_AUTH">Controlled authorization</option>
              </select>
            </div>

            <label className="catalog-checkbox">
              <input
                type="checkbox"
                checked={medicineForm.isActive}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    isActive: event.target.checked,
                  })
                }
              />
              Active medicine
            </label>

            <div className="catalog-actions">
              <button
                className="btn"
                type="submit"
                disabled={saving || activeCategories.length === 0}
              >
                {saving
                  ? "Saving..."
                  : editingMedicine !== null
                    ? "Update medicine"
                    : "Add medicine"}
              </button>

              {editingMedicine !== null && (
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={resetMedicineForm}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <h2 className="stock-title">
            Medicines ({medicines.length})
          </h2>

          {medicines.length === 0 ? (
            <p>No medicines found. Add your first medicine above.</p>
          ) : (
            <div className="catalog-list">
              {medicines.map((medicine) => (
                <article className="catalog-card" key={medicine.id}>
                  <div>
                    <h3>{medicine.brandName}</h3>
                    <p>{medicine.genericName} · {medicine.strength}</p>
                    <p>Category: {medicine.categoryName}</p>
                    <p>Form: {medicine.dosageForm}</p>
                    <p>Manufacturer: {medicine.manufacturer}</p>
                    <p>
                      Document: {medicine.documentRequirement}
                    </p>
                    <span
                      className={
                        medicine.isActive
                          ? "catalog-status active"
                          : "catalog-status inactive"
                      }
                    >
                      {medicine.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn"
                    onClick={() => startEditMedicine(medicine)}
                  >
                    Edit
                  </button>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "categories" && (
        <>
          <form className="form catalog-form" onSubmit={handleCategorySubmit}>
            <h2>
              {editingCategory !== null
                ? "Edit category"
                : "Add a new category"}
            </h2>

            <div className="field">
              <label htmlFor="categoryName">Category name *</label>
              <input
                id="categoryName"
                value={categoryForm.name}
                onChange={(event) =>
                  setCategoryForm({
                    ...categoryForm,
                    name: event.target.value,
                  })
                }
                required
              />
            </div>

            <div className="field">
              <label htmlFor="categoryDescription">Description</label>
              <textarea
                id="categoryDescription"
                rows={3}
                value={categoryForm.description}
                onChange={(event) =>
                  setCategoryForm({
                    ...categoryForm,
                    description: event.target.value,
                  })
                }
              />
            </div>

            <label className="catalog-checkbox">
              <input
                type="checkbox"
                checked={categoryForm.isActive}
                onChange={(event) =>
                  setCategoryForm({
                    ...categoryForm,
                    isActive: event.target.checked,
                  })
                }
              />
              Active category
            </label>

            <div className="catalog-actions">
              <button className="btn" type="submit" disabled={saving}>
                {saving
                  ? "Saving..."
                  : editingCategory !== null
                    ? "Update category"
                    : "Add category"}
              </button>

              {editingCategory !== null && (
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={resetCategoryForm}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <h2 className="stock-title">
            Categories ({categories.length})
          </h2>

          {categories.length === 0 ? (
            <p>No categories found. Add your first category above.</p>
          ) : (
            <div className="catalog-list">
              {categories.map((category) => (
                <article className="catalog-card" key={category.id}>
                  <div>
                    <h3>{category.name}</h3>
                    <p>{category.description || "No description"}</p>
                    <span
                      className={
                        category.isActive
                          ? "catalog-status active"
                          : "catalog-status inactive"
                      }
                    >
                      {category.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn"
                    onClick={() => startEditCategory(category)}
                  >
                    Edit
                  </button>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
