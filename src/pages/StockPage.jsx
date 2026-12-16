import { useEffect, useMemo, useRef, useState } from "react";
import api from "../api/axios";
import SectionTitle from "../components/ui/SectionTitle";
import DateRangeFields from "../components/ui/DateRangeFields";
import TableCard from "../components/ui/TableCard";
import { saveBlobResponse } from "../utils/fileDownload";

const allowedUnits = ["g", "kg", "ml", "l", "unit", "piece"];

const entryLineInitial = {
  id: 0,
  product_id: "",
  quantity: "",
  quantity_unit: "kg",
  stock_form: "bulk",
  package_size: "",
  package_unit: "unit",
  unit_cost: ""
};

function todayInLubumbashi() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Lubumbashi" }).format(new Date());
}

const emptyPeriod = { start_date: "", end_date: "", supplier_id: "" };

const entryInitial = {
  warehouse_id: "",
  supplier_id: "",
  movement_date: "",
  reference_type: "manual",
  notes: "",
  items: [entryLineInitial]
};

const entryInputClass = "mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-brand-500";

const exitInitial = {
  warehouse_id: "",
  movement_date: "",
  product_id: "",
  quantity: "",
  stock_form: "",
  package_size: "",
  package_unit: "unit",
  unit_cost: "",
  reference_type: "manual",
  notes: ""
};

const adjustmentInitial = {
  warehouse_id: "",
  product_id: "",
  new_quantity: "",
  stock_form: "bulk",
  package_size: "",
  package_unit: "unit",
  unit_cost: "",
  reference_type: "manual",
  notes: ""
};

const transferItemInitial = {
  product_id: "",
  quantity: "",
  quantity_unit: "kg",
  stock_form: "bulk",
  package_size: "",
  package_unit: "unit",
  unit_cost: "",
  notes: ""
};

const transferInitial = {
  source_warehouse_id: "",
  destination_warehouse_id: "",
  transfer_date: new Date().toISOString().split("T")[0],
  notes: "",
  items: [{ ...transferItemInitial }]
};

const packageTransformInitial = {
  warehouse_id: "",
  source_product_id: "",
  target_product_id: "",
  source_quantity: "",
  target_quantity: "",
  package_size: "",
  package_unit: "unit",
  unit_cost: "",
  notes: ""
};

const mixtureItemInitial = {
  product_id: "",
  quantity: "",
  unit_cost: ""
};

const mixtureInitial = {
  warehouse_id: "",
  target_product_id: "",
  create_target_product: false,
  target_product_name: "",
  target_product_sku: "",
  target_product_category: "",
  target_product_unit: "piece",
  target_product_selling_price: "",
  target_product_alert_threshold: "",
  target_product_description: "",
  target_quantity: "",
  target_stock_form: "bulk",
  package_size: "",
  package_unit: "unit",
  unit_cost: "",
  notes: "",
  components: [{ ...mixtureItemInitial }]
};

const today = new Date().toISOString().split("T")[0];
const bulkReportInitial = {
  warehouse_id: "",
  product_id: "",
  start_date: `${today.slice(0, 7)}-01`,
  end_date: today,
  unit: ""
};

function normalizeUnit(value, fallback = "unit") {
  const unit = String(value || fallback).trim().toLowerCase();
  return unit || fallback;
}

function compatibleUnits(unit) {
  if (unit === "g" || unit === "kg") return ["g", "kg"];
  if (unit === "ml" || unit === "l") return ["ml", "l"];
  return ["unit"];
}

function getProductLabel(product) {
  if (!product) return "";
  return `${product.name} (${product.sku})`;
}

function getVariantLabel(row) {
  if (!row) return "-";

  if (row.stock_form === "package") {
    const size = row.package_size ? Number(row.package_size) : null;
    const unit = row.package_unit || "unit";

    if (size) {
      return `Paquet - ${size} ${unit}`;
    }

    return "Paquet";
  }

  return "Vrac";
}

function getStockDisplay(row) {
  const quantity = Number(row.quantity || 0);

  if (row.stock_form === "package") {
    return `${quantity} paquet(s)`;
  }

  return `${quantity} ${row.stock_unit || row.unit || "unit"}`;
}

function getMovementQuantityDisplay(row) {
  const quantity = Number(row.quantity || 0);

  if (row.stock_form === "package") {
    const details =
      row.package_size && row.package_unit
        ? ` (${row.package_size} ${row.package_unit} / paquet)`
        : "";
    return `${quantity} paquet(s)${details}`;
  }

  return `${quantity} ${row.stock_unit || row.unit || "unit"}`;
}

function formatStockQuantity(value, unit) {
  return `${Number(value || 0).toLocaleString("fr-FR", {
    maximumFractionDigits: 6
  })} ${unit || ""}`.trim();
}

function buildSkuSuggestion(value) {
  const normalized = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 18);

  return normalized ? `MIX-${normalized}` : "MIX-001";
}

function isPackageVariant(form) {
  return form.stock_form === "package" || form.target_stock_form === "package";
}

function renderStockFormFields(form, onChange, formKey = "stock_form") {
  const currentFormValue = form[formKey];

  return (
    <>
      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Forme de stock *
        </label>
        <select
          name={formKey}
          value={currentFormValue}
          onChange={onChange}
          className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
        >
          <option value="bulk">Vrac</option>
          <option value="package">Paquet</option>
        </select>
      </div>

      {currentFormValue === "package" ? (
        <>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Taille du paquet *
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              name="package_size"
              value={form.package_size}
              onChange={onChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Ex: 25"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Unité du paquet *
            </label>
            <select
              name="package_unit"
              value={form.package_unit}
              onChange={onChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              {allowedUnits.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}
    </>
  );
}

export default function StockPage() {
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [stockRows, setStockRows] = useState([]);
  const [movements, setMovements] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [selectedTransfer, setSelectedTransfer] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [transferDetailsLoading, setTransferDetailsLoading] = useState(false);
  const [bulkReportLoading, setBulkReportLoading] = useState(false);
  const [bulkReportExporting, setBulkReportExporting] = useState(false);

  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [search, setSearch] = useState("");
  const [movementSearch, setMovementSearch] = useState("");
  const [supplierOptions, setSupplierOptions] = useState({ rows: [], loading: true, failed: false });
  const [movementPeriodDraft, setMovementPeriodDraft] = useState(emptyPeriod);
  const [movementPeriod, setMovementPeriod] = useState(emptyPeriod);
  const [transferSearch, setTransferSearch] = useState("");
  const [activeTab, setActiveTab] = useState("entry");
  const [bulkReportFilters, setBulkReportFilters] = useState(bulkReportInitial);
  const [bulkReport, setBulkReport] = useState({
    summary_by_unit: [],
    rows: []
  });

  const [entryForm, setEntryForm] = useState(() => ({ ...entryInitial, movement_date: todayInLubumbashi() }));
  const nextEntryLineId = useRef(1);
  const [exitForm, setExitForm] = useState(() => ({ ...exitInitial, movement_date: todayInLubumbashi() }));
  const [adjustmentForm, setAdjustmentForm] = useState(adjustmentInitial);
  const [transferForm, setTransferForm] = useState(transferInitial);
  const [transferSourceStock, setTransferSourceStock] = useState(null);
  const sourceWarehouseId = transferForm.source_warehouse_id;

  useEffect(() => {
    if (activeTab !== "transfer" || !sourceWarehouseId) return;
    const controller = new AbortController();
    api.get(`/stock/warehouse/${sourceWarehouseId}`, { signal: controller.signal })
      .then(({ data }) => setTransferSourceStock({
        warehouseId: sourceWarehouseId,
        rows: (data.data || []).filter((row) => Number(row.quantity) > 0)
      }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setTransferSourceStock({ warehouseId: sourceWarehouseId, rows: [], failed: true });
        }
      });
    return () => controller.abort();
  }, [activeTab, sourceWarehouseId]);

  const sourceRows = transferSourceStock?.warehouseId === sourceWarehouseId
    ? transferSourceStock.rows
    : [];

  const [packageTransformForm, setPackageTransformForm] = useState(
    packageTransformInitial
  );
  const [mixtureForm, setMixtureForm] = useState(mixtureInitial);

  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const activeProducts = useMemo(
    () => products.filter((product) => product.is_active !== false),
    [products]
  );

  const finishedProducts = useMemo(
    () =>
      activeProducts.filter(
        (product) => product.product_role === "finished_product"
      ),
    [activeProducts]
  );

  const packageSourceProducts = useMemo(
    () =>
      activeProducts.filter(
        (product) => product.product_role !== "packaging_material"
      ),
    [activeProducts]
  );

  const mixtureComponentProducts = useMemo(
    () =>
      activeProducts.filter(
        (product) => product.product_role !== "packaging_material"
      ),
    [activeProducts]
  );

  async function fetchInitialData() {
    try {
      setLoading(true);
      setError("");

      const [
        warehousesRes,
        productsRes,
        stockRes,
        movementsRes,
        transfersRes,
        bulkReportRes
      ] = await Promise.all([
        api.get("/warehouses"),
        api.get("/products"),
        api.get("/stock"),
        api.get("/stock/movements"),
        api.get("/stock/transfers"),
        api.get("/stock/bulk-flow-report", { params: bulkReportInitial })
      ]);

      setWarehouses(warehousesRes.data.data || []);
      setProducts(productsRes.data.data || []);
      setStockRows(stockRes.data.data || []);
      setMovements(movementsRes.data.data || []);
      setTransfers(transfersRes.data.data || []);
      setBulkReport(
        bulkReportRes.data.data || { summary_by_unit: [], rows: [] }
      );
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger les données de stock."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.get("/suppliers", { signal: controller.signal })
      .then(({ data }) => setSupplierOptions({
        rows: data.data || [],
        loading: false,
        failed: false
      }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setSupplierOptions({ rows: [], loading: false, failed: true });
        }
      });
    return () => controller.abort();
  }, []);

  async function fetchStockByWarehouse(warehouseId) {
    try {
      if (!warehouseId) {
        const stockRes = await api.get("/stock");
        setStockRows(stockRes.data.data || []);
        return;
      }

      const response = await api.get(`/stock/warehouse/${warehouseId}`);
      setStockRows(response.data.data || []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger le stock du dépôt."
      );
    }
  }

  async function fetchMovements(period = movementPeriod) {
    try {
      const response = await api.get("/stock/movements", { params: period });
      setMovements(response.data.data || []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger les mouvements de stock."
      );
    }
  }

  async function fetchTransfers() {
    try {
      const response = await api.get("/stock/transfers");
      setTransfers(response.data.data || []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger les transferts."
      );
    }
  }

  async function fetchBulkReport(filters = bulkReportFilters) {
    try {
      setBulkReportLoading(true);
      setError("");

      const params = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value !== "")
      );
      const response = await api.get("/stock/bulk-flow-report", { params });
      setBulkReport(
        response.data.data || { summary_by_unit: [], rows: [] }
      );
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger le comparatif du stock en vrac."
      );
    } finally {
      setBulkReportLoading(false);
    }
  }

  function handleBulkReportFilterChange(event) {
    const { name, value } = event.target;
    setBulkReportFilters((prev) => ({ ...prev, [name]: value }));
  }

  function handleBulkReportSubmit(event) {
    event.preventDefault();
    fetchBulkReport();
  }

  async function handleBulkReportExport(format) {
    try {
      setBulkReportExporting(true);
      setError("");

      const params = Object.fromEntries(
        Object.entries(bulkReportFilters).filter(([, value]) => value !== "")
      );
      const response = await api.get(
        `/reports/bulk-stock-flow/export/${format}`,
        {
          params,
          responseType: "blob"
        }
      );

      saveBlobResponse(
        response,
        `stock-vrac.${format === "xlsx" ? "xlsx" : "pdf"}`
      );
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de telecharger le rapport de stock."
      );
    } finally {
      setBulkReportExporting(false);
    }
  }

  async function handleLoadTransferDetails(transferId) {
    try {
      setTransferDetailsLoading(true);
      setError("");

      const response = await api.get(`/stock/transfers/${transferId}`);
      setSelectedTransfer(response.data.data || null);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger le détail du transfert."
      );
    } finally {
      setTransferDetailsLoading(false);
    }
  }

  function handleWarehouseFilterChange(value) {
    setSelectedWarehouse(value);
    fetchStockByWarehouse(value);
  }

  function handleEntryChange(event) {
    const { name, value } = event.target;
    setEntryForm((prev) => ({ ...prev, [name]: value }));
  }

  function updateEntryLine(id, field, value) {
    setEntryForm((prev) => ({
      ...prev,
      items: prev.items.map((line) => {
        if (line.id !== id) return line;
        if (field !== "product_id") return { ...line, [field]: value };

        const product = activeProducts.find((row) => String(row.id) === value);
        const [smallUnit, bulkUnit] = compatibleUnits(product?.stock_unit || product?.unit);
        return {
          ...line,
          product_id: value,
          quantity_unit: bulkUnit || smallUnit,
          package_size: product?.pack_size ?? "",
          package_unit: product?.pack_unit || "unit"
        };
      })
    }));
  }

  function addEntryLine() {
    const id = nextEntryLineId.current++;
    setEntryForm((prev) => ({
      ...prev,
      items: [...prev.items, { ...entryLineInitial, id }]
    }));
  }

  function removeEntryLine(id) {
    setEntryForm((prev) => ({
      ...prev,
      items: prev.items.filter((line) => line.id !== id)
    }));
  }

  function handleExitChange(event) {
    const { name, value } = event.target;
    setExitForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleAdjustmentChange(event) {
    const { name, value } = event.target;
    setAdjustmentForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleTransferChange(event) {
    const { name, value } = event.target;
    setTransferForm((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "source_warehouse_id" ? {
        items: [{ ...transferItemInitial }],
        destination_warehouse_id: prev.destination_warehouse_id === value
          ? ""
          : prev.destination_warehouse_id
      } : {})
    }));
  }

  function handleTransferItemChange(index, field, value) {
    setTransferForm((prev) => {
      const items = [...prev.items];
      items[index] = {
        ...items[index],
        [field]: value
      };

      if (field === "variant_id") {
        const variant = sourceRows.find((row) => String(row.id) === value);
        const [smallUnit, bulkUnit] = compatibleUnits(variant?.stock_unit || variant?.unit);
        Object.assign(items[index], {
          product_id: variant ? String(variant.product_id) : "",
          stock_form: variant?.stock_form || "bulk",
          package_size: variant?.package_size || "",
          package_unit: variant?.package_unit || "unit",
          quantity_unit: bulkUnit || smallUnit,
          quantity: ""
        });
      }

      return {
        ...prev,
        items
      };
    });
  }

  function addTransferItemRow() {
    setTransferForm((prev) => ({
      ...prev,
      items: [...prev.items, { ...transferItemInitial }]
    }));
  }

  function removeTransferItemRow(index) {
    setTransferForm((prev) => {
      if (prev.items.length === 1) {
        return prev;
      }

      return {
        ...prev,
        items: prev.items.filter((_, i) => i !== index)
      };
    });
  }

  function handlePackageTransformChange(event) {
    const { name, value } = event.target;
    setPackageTransformForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "target_product_id") {
        const product = finishedProducts.find((row) => String(row.id) === value);
        next.package_size = product?.pack_size ?? "";
        next.package_unit = product?.pack_unit || "unit";
      }
      if (name === "source_product_id") next.source_quantity = "";
      return next;
    });
  }

  function handleMixtureChange(event) {
    const { name, value, type, checked } = event.target;

    setMixtureForm((prev) => {
      const next = {
        ...prev,
        [name]: type === "checkbox" ? checked : value
      };

      if (name === "create_target_product" && checked) {
        next.target_product_id = "";
      }

      if (name === "target_product_name" && prev.create_target_product) {
        const currentSku = String(prev.target_product_sku || "").trim();

        if (!currentSku) {
          next.target_product_sku = buildSkuSuggestion(value);
        }
      }

      return next;
    });
  }

  function handleMixtureItemChange(index, field, value) {
    setMixtureForm((prev) => {
      const components = [...prev.components];
      components[index] = {
        ...components[index],
        [field]: value
      };

      return {
        ...prev,
        components
      };
    });
  }

  function addMixtureItemRow() {
    setMixtureForm((prev) => ({
      ...prev,
      components: [...prev.components, { ...mixtureItemInitial }]
    }));
  }

  function removeMixtureItemRow(index) {
    setMixtureForm((prev) => {
      if (prev.components.length === 1) {
        return prev;
      }

      return {
        ...prev,
        components: prev.components.filter((_, i) => i !== index)
      };
    });
  }

  function resetForms() {
    setEntryForm({ ...entryInitial, movement_date: todayInLubumbashi() });
    setExitForm({ ...exitInitial, movement_date: todayInLubumbashi() });
    setAdjustmentForm(adjustmentInitial);
    setTransferForm({
      ...transferInitial,
      transfer_date: new Date().toISOString().split("T")[0],
      items: [{ ...transferItemInitial }]
    });
    setPackageTransformForm(packageTransformInitial);
    setMixtureForm(mixtureInitial);
  }

  async function handleEntrySubmit(event) {
    event.preventDefault();

    try {
      setSubmitLoading(true);
      setError("");
      setSuccessMessage("");

      const { warehouse_id, supplier_id, movement_date, reference_type, notes, items } = entryForm;
      const response = await api.post("/stock/entries", {
        warehouse_id: Number(warehouse_id),
        supplier_id: supplier_id ? Number(supplier_id) : null,
        movement_date,
        reference_type,
        notes: notes.trim(),
        items: items.map((line) => {
          const packaged = line.stock_form === "package";
          return {
            product_id: Number(line.product_id),
            quantity: Number(line.quantity),
            stock_form: line.stock_form,
            quantity_unit: packaged ? undefined : normalizeUnit(line.quantity_unit),
            package_size: packaged ? Number(line.package_size) : undefined,
            package_unit: packaged ? normalizeUnit(line.package_unit) : undefined,
            unit_cost: Number(line.unit_cost || 0)
          };
        })
      });
      const savedItems = response.data.data.items;
      const accountingIssues = savedItems.filter(
        ({ accounting }) => accounting && accounting.status !== "posted"
      );
      const savedMessage = savedItems.length === 1
        ? "1 ligne ajoutée au stock."
        : `${savedItems.length} lignes ajoutées au stock.`;
      setSuccessMessage(savedMessage);
      setEntryForm({ ...entryInitial, warehouse_id, movement_date, reference_type });
      await Promise.all([
        fetchStockByWarehouse(selectedWarehouse),
        fetchMovements(),
        fetchBulkReport()
      ]);
      if (accountingIssues.length) {
        setError(`Comptabilisation à vérifier pour ${accountingIssues.length} ligne(s). ${accountingIssues[0].accounting.reason || ""}`);
      }
    } catch (err) {
      const detail = err?.response?.data;
      setError(detail?.errors?.join(" ") || detail?.message || err.message || "Erreur lors de l’entrée de stock.");
    } finally {
      setSubmitLoading(false);
    }
  }

  async function handleExitSubmit(event) {
    event.preventDefault();

    try {
      setSubmitLoading(true);
      setError("");
      setSuccessMessage("");

      const payload = {
        warehouse_id: Number(exitForm.warehouse_id),
        movement_date: exitForm.movement_date,
        product_id: Number(exitForm.product_id),
        quantity: Number(exitForm.quantity),
        stock_form: exitForm.stock_form || undefined,
        package_size:
          exitForm.stock_form === "package"
            ? Number(exitForm.package_size)
            : undefined,
        package_unit:
          exitForm.stock_form === "package"
            ? normalizeUnit(exitForm.package_unit)
            : undefined,
        unit_cost: exitForm.unit_cost === "" ? 0 : Number(exitForm.unit_cost),
        reference_type: exitForm.reference_type,
        notes: exitForm.notes.trim()
      };

      await api.post("/stock/exit", payload);
      setSuccessMessage("Sortie de stock enregistrée avec succès.");
      resetForms();
      await fetchStockByWarehouse(selectedWarehouse);
      await fetchMovements();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Erreur lors de la sortie de stock."
      );
    } finally {
      setSubmitLoading(false);
    }
  }

  async function handleAdjustmentSubmit(event) {
    event.preventDefault();

    if (adjustmentForm.new_quantity.trim() === "") {
      setSuccessMessage("");
      setError("Saisissez le stock compté dans le dépôt.");
      return;
    }

    try {
      setSubmitLoading(true);
      setError("");
      setSuccessMessage("");

      const payload = {
        warehouse_id: Number(adjustmentForm.warehouse_id),
        product_id: Number(adjustmentForm.product_id),
        new_quantity: Number(adjustmentForm.new_quantity),
        stock_form: adjustmentForm.stock_form,
        package_size:
          adjustmentForm.stock_form === "package"
            ? Number(adjustmentForm.package_size)
            : undefined,
        package_unit:
          adjustmentForm.stock_form === "package"
            ? normalizeUnit(adjustmentForm.package_unit)
            : undefined,
        unit_cost:
          adjustmentForm.unit_cost === ""
            ? 0
            : Number(adjustmentForm.unit_cost),
        reference_type: adjustmentForm.reference_type,
        notes: adjustmentForm.notes.trim()
      };

      await api.post("/stock/adjustment", payload);
      setSuccessMessage("Ajustement de stock enregistré avec succès.");
      resetForms();
      await fetchStockByWarehouse(selectedWarehouse);
      await fetchMovements();
    } catch (err) {
      setError(
        err?.response?.data?.errors?.[0] ||
          err?.response?.data?.message ||
          err?.message ||
          "Erreur lors de l’ajustement de stock."
      );
    } finally {
      setSubmitLoading(false);
    }
  }

  async function handleTransferSubmit(event) {
    event.preventDefault();

    try {
      setSubmitLoading(true);
      setError("");
      setSuccessMessage("");

      const normalizedItems = transferForm.items.map((item) => ({
        product_id: Number(item.product_id),
        quantity: Number(item.quantity),
        quantity_unit:
          item.stock_form === "bulk"
            ? normalizeUnit(item.quantity_unit)
            : undefined,
        stock_form: item.stock_form,
        package_size:
          item.stock_form === "package" ? Number(item.package_size) : undefined,
        package_unit:
          item.stock_form === "package"
            ? normalizeUnit(item.package_unit)
            : undefined,
        unit_cost: item.unit_cost === "" ? 0 : Number(item.unit_cost),
        notes: item.notes.trim()
      }));

      const invalidItem = normalizedItems.find(
        (item) =>
          !Number.isInteger(item.product_id) ||
          item.product_id <= 0 ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !item.stock_form ||
          (item.stock_form === "package" &&
            (!Number.isFinite(item.package_size) || item.package_size <= 0))
      );

      if (invalidItem) {
        setError(
          "Chaque ligne de transfert doit contenir un produit valide, une quantité positive et une variante correcte."
        );
        return;
      }

      const payload = {
        source_warehouse_id: Number(transferForm.source_warehouse_id),
        destination_warehouse_id: Number(transferForm.destination_warehouse_id),
        transfer_date: transferForm.transfer_date,
        notes: transferForm.notes.trim(),
        items: normalizedItems
      };

      const response = await api.post("/stock/transfer", payload);

      setSuccessMessage("Transfert inter-dépôts enregistré avec succès.");
      resetForms();
      await fetchStockByWarehouse(selectedWarehouse);
      await fetchMovements();
      await fetchTransfers();
      await fetchBulkReport();

      if (response?.data?.data?.id) {
        await handleLoadTransferDetails(response.data.data.id);
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Erreur lors du transfert inter-dépôts."
      );
    } finally {
      setSubmitLoading(false);
    }
  }

  async function handlePackageTransformSubmit(event) {
    event.preventDefault();

    try {
      setSubmitLoading(true);
      setError("");
      setSuccessMessage("");

      const payload = {
        warehouse_id: Number(packageTransformForm.warehouse_id),
        source_product_id: Number(packageTransformForm.source_product_id),
        target_product_id: Number(packageTransformForm.target_product_id),
        source_quantity: packageTransformForm.source_quantity === ""
          ? null
          : Number(packageTransformForm.source_quantity),
        target_quantity: Number(packageTransformForm.target_quantity),
        package_size: Number(packageTransformForm.package_size),
        package_unit: normalizeUnit(packageTransformForm.package_unit),
        unit_cost:
          packageTransformForm.unit_cost === ""
            ? 0
            : Number(packageTransformForm.unit_cost),
        notes: packageTransformForm.notes.trim()
      };

      await api.post("/stock/transform/package", payload);
      setSuccessMessage("Conditionnement enregistré.");
      resetForms();
      await fetchStockByWarehouse(selectedWarehouse);
      await fetchMovements();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Erreur lors de la transformation du produit fini."
      );
    } finally {
      setSubmitLoading(false);
    }
  }

  async function handleMixtureSubmit(event) {
    event.preventDefault();

    try {
      setSubmitLoading(true);
      setError("");
      setSuccessMessage("");

      if (mixtureForm.create_target_product) {
        if (!mixtureForm.target_product_name.trim()) {
          setError("Le nom du nouveau produit mixture est obligatoire.");
          return;
        }

        if (!mixtureForm.target_product_sku.trim()) {
          setError("Le SKU du nouveau produit mixture est obligatoire.");
          return;
        }
      } else if (!Number(mixtureForm.target_product_id)) {
        setError("Selectionne un produit fini cible ou cree-en un nouveau.");
        return;
      }

      const components = mixtureForm.components.map((item) => ({
        product_id: Number(item.product_id),
        quantity: Number(item.quantity),
        unit_cost: item.unit_cost === "" ? 0 : Number(item.unit_cost)
      }));

      const invalidItem = components.find(
        (item) =>
          !Number.isInteger(item.product_id) ||
          item.product_id <= 0 ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0
      );

      if (invalidItem) {
        setError(
          "Chaque composant du mélange doit contenir un produit valide et une quantité positive."
        );
        return;
      }

      const componentIds = components.map((item) => item.product_id);
      if (new Set(componentIds).size !== componentIds.length) {
        setError(
          "Chaque composant doit apparaitre une seule fois dans la mixture. Regroupe les quantites sur une seule ligne."
        );
        return;
      }

      const payload = {
        warehouse_id: Number(mixtureForm.warehouse_id),
        target_product_id: mixtureForm.create_target_product
          ? undefined
          : Number(mixtureForm.target_product_id),
        target_product: mixtureForm.create_target_product
          ? {
              name: mixtureForm.target_product_name.trim(),
              sku: mixtureForm.target_product_sku.trim(),
              category: mixtureForm.target_product_category.trim(),
              unit: mixtureForm.target_product_unit.trim() || "piece",
              selling_price:
                mixtureForm.target_product_selling_price === ""
                  ? 0
                  : Number(mixtureForm.target_product_selling_price),
              alert_threshold:
                mixtureForm.target_product_alert_threshold === ""
                  ? 0
                  : Number(mixtureForm.target_product_alert_threshold),
              description: mixtureForm.target_product_description.trim()
            }
          : undefined,
        target_quantity: Number(mixtureForm.target_quantity),
        target_stock_form: mixtureForm.target_stock_form,
        package_size:
          mixtureForm.target_stock_form === "package"
            ? Number(mixtureForm.package_size)
            : undefined,
        package_unit:
          mixtureForm.target_stock_form === "package"
            ? normalizeUnit(mixtureForm.package_unit)
            : undefined,
        unit_cost:
          mixtureForm.unit_cost === "" ? 0 : Number(mixtureForm.unit_cost),
        notes: mixtureForm.notes.trim(),
        components
      };

      await api.post("/stock/transform/mixture", payload);
      setSuccessMessage("Produit mixture enregistré avec succès.");
      resetForms();
      await fetchStockByWarehouse(selectedWarehouse);
      await fetchMovements();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Erreur lors de la création du produit mixture."
      );
    } finally {
      setSubmitLoading(false);
    }
  }

  const filteredStockRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) {
      return stockRows;
    }

    return stockRows.filter((row) =>
      [
        row.product_name,
        row.sku,
        row.category,
        row.warehouse_name,
        row.warehouse_city,
        row.stock_form,
        row.package_unit
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [stockRows, search]);

  const filteredMovements = useMemo(() => {
    const keyword = movementSearch.trim().toLowerCase();

    if (!keyword) {
      return movements;
    }

    return movements.filter((row) =>
      [
        row.product_name,
        row.sku,
        row.warehouse_name,
        row.supplier_name,
        row.warehouse_city,
        row.movement_type,
        row.reference_type,
        row.notes,
        row.stock_form,
        row.package_unit
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [movements, movementSearch]);

  const filteredTransfers = useMemo(() => {
    const keyword = transferSearch.trim().toLowerCase();

    if (!keyword) {
      return transfers;
    }

    return transfers.filter((row) =>
      [
        row.transfer_number,
        row.source_warehouse_name,
        row.source_warehouse_city,
        row.destination_warehouse_name,
        row.destination_warehouse_city,
        row.status,
        row.notes
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [transfers, transferSearch]);

  function getMovementBadge(type) {
    const map = {
      IN: "bg-green-100 text-green-700",
      OUT: "bg-red-100 text-red-700",
      ADJUSTMENT: "bg-blue-100 text-blue-700",
      TRANSFER_IN: "bg-emerald-100 text-emerald-700",
      TRANSFER_OUT: "bg-orange-100 text-orange-700",
      PRODUCTION_CONSUME: "bg-amber-100 text-amber-700",
      PRODUCTION_OUTPUT: "bg-emerald-100 text-emerald-700",
      TRANSFORM_IN: "bg-cyan-100 text-cyan-700",
      TRANSFORM_OUT: "bg-yellow-100 text-yellow-700",
      MIXTURE_IN: "bg-violet-100 text-violet-700",
      MIXTURE_OUT: "bg-rose-100 text-rose-700"
    };

    return map[type] || "bg-slate-100 text-slate-700";
  }

  function getTransferStatusBadge(status) {
    const map = {
      completed: "bg-green-100 text-green-700",
      cancelled: "bg-red-100 text-red-700"
    };

    return map[status] || "bg-slate-100 text-slate-700";
  }

  function renderStockForm() {
    if (activeTab === "entry") {
      return (
        <form onSubmit={handleEntrySubmit} className="space-y-5">
          <fieldset disabled={submitLoading} className="space-y-5">
            <div className="grid gap-4 rounded-2xl bg-slate-50 p-4 md:grid-cols-2 xl:grid-cols-3">
              <label className="text-sm font-medium text-slate-700">
                Dépôt de réception *
                <select className={entryInputClass} name="warehouse_id" value={entryForm.warehouse_id} onChange={handleEntryChange} required>
                  <option value="">Sélectionner un dépôt</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name} - {warehouse.city}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">
                Date d’entrée *
                <input className={entryInputClass} type="date" name="movement_date"
                  value={entryForm.movement_date} onChange={handleEntryChange} required />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Motif de l’entrée
                <select className={entryInputClass} name="reference_type" value={entryForm.reference_type} onChange={handleEntryChange}>
                  <option value="manual">Autre entrée</option>
                  <option value="purchase">Achat fournisseur</option>
                  <option value="supply">Réapprovisionnement</option>
                  <option value="initial_stock">Stock de départ</option>
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">
                Fournisseur (facultatif)
                <select className={entryInputClass} name="supplier_id" value={entryForm.supplier_id}
                  onChange={handleEntryChange} aria-describedby="stock-entry-supplier-help">
                  <option value="">Non renseigné</option>
                  {supplierOptions.rows.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.business_name}{supplier.is_active === false ? " (inactif)" : ""}
                    </option>
                  ))}
                </select>
                <span id="stock-entry-supplier-help" className="mt-1 block text-xs font-normal text-slate-600">
                  {supplierOptions.loading
                    ? "Chargement des fournisseurs…"
                    : supplierOptions.failed
                    ? "Liste indisponible. Vous pouvez enregistrer une entrée sans fournisseur."
                    : "Ce fournisseur s’applique à tous les produits. Laissez vide pour un stock de départ."}
                </span>
              </label>
              <label className="text-sm font-medium text-slate-700">
                Note ou n° de document (facultatif)
                <input className={entryInputClass} name="notes" value={entryForm.notes} onChange={handleEntryChange} placeholder="Ex. bon de livraison BL-024" />
              </label>
            </div>

            <p className="text-sm text-slate-600">
              Pour un achat en sac ou en bidon, saisissez le poids ou le volume total.
              Pour des paquets ou flacons déjà prêts à vendre, saisissez leur nombre et le contenu de chacun.
            </p>

            <div className="space-y-3">
              {entryForm.items.map((line, index) => {
                const product = activeProducts.find((row) => String(row.id) === line.product_id);
                const baseUnit = product?.stock_unit || product?.unit;
                const units = compatibleUnits(baseUnit || line.quantity_unit);
                const packaged = line.stock_form === "package";
                const update = (event) => updateEntryLine(line.id, event.target.name, event.target.value);
                return (
                  <fieldset key={line.id} className="rounded-2xl border border-slate-200 p-4">
                    <legend className="px-2 text-sm font-semibold text-slate-900">Produit {index + 1}</legend>
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                      <label className="text-sm font-medium text-slate-700 xl:col-span-2">
                        Produit *
                        <select className={entryInputClass} name="product_id" value={line.product_id} onChange={update} required>
                          <option value="">Sélectionner un produit</option>
                          {activeProducts.map((item) => (
                            <option key={item.id} value={item.id}>{getProductLabel(item)}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        Reçu sous quelle forme ?
                        <select className={entryInputClass} name="stock_form" value={line.stock_form} onChange={update}>
                          <option value="bulk">{units.length === 1 ? "À l’unité" : "En vrac (poids ou volume)"}</option>
                          <option value="package">Déjà en paquets ou flacons</option>
                        </select>
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        {packaged ? "Nombre de paquets ou flacons *" : "Quantité reçue *"}
                        <input className={entryInputClass} type="number" name="quantity" value={line.quantity} onChange={update}
                          min={packaged ? "1" : "0.000001"} step={packaged ? "1" : "0.000001"} required />
                      </label>
                      {packaged ? (
                        <>
                          <label className="text-sm font-medium text-slate-700">
                            Contenu par paquet *
                            <input className={entryInputClass} type="number" name="package_size" value={line.package_size} onChange={update} min="0.01" step="0.01" placeholder="Ex. 150" required />
                          </label>
                          <label className="text-sm font-medium text-slate-700">
                            Unité du contenu
                            <select className={entryInputClass} name="package_unit" value={line.package_unit} onChange={update}>
                              {allowedUnits.map((unit) => (
                                <option key={unit} value={unit}>{unit === "unit" ? "unité(s)" : unit}</option>
                              ))}
                            </select>
                          </label>
                        </>
                      ) : (
                        <label className="text-sm font-medium text-slate-700">
                          Unité de la quantité
                          <select className={entryInputClass} name="quantity_unit" value={line.quantity_unit} onChange={update}>
                            {units.map((unit) => (
                              <option key={unit} value={unit}>{unit === "unit" ? "unité(s)" : unit}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="text-sm font-medium text-slate-700">
                        Coût par {packaged ? "paquet ou flacon" : baseUnit && baseUnit !== "unit" && baseUnit !== "piece" ? baseUnit : "unité de stock"} (facultatif)
                        <input className={entryInputClass} type="number" name="unit_cost" value={line.unit_cost} onChange={update} min="0" step="0.01" />
                      </label>
                      {entryForm.items.length > 1 && (
                        <button type="button" onClick={() => removeEntryLine(line.id)} className="self-end justify-self-start rounded-xl px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">
                          Retirer le produit {index + 1}
                        </button>
                      )}
                    </div>
                  </fieldset>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={addEntryLine} className="rounded-2xl border border-brand-600 px-5 py-3 text-sm font-semibold text-brand-700">
                + Ajouter un produit
              </button>
              <button type="submit" className="rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
                {submitLoading ? "Enregistrement…" : "Enregistrer l’entrée"}
              </button>
            </div>
          </fieldset>
        </form>
      );
    }

    if (activeTab === "exit") {
      return (
        <form
          onSubmit={handleExitSubmit}
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          <label className="text-sm font-medium text-slate-700">
            Date de sortie *
            <input className={entryInputClass} type="date" name="movement_date"
              value={exitForm.movement_date} onChange={handleExitChange} required />
          </label>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Dépôt *
            </label>
            <select
              name="warehouse_id"
              value={exitForm.warehouse_id}
              onChange={handleExitChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} - {warehouse.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Produit *
            </label>
            <select
              name="product_id"
              value={exitForm.product_id}
              onChange={handleExitChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {packageSourceProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {getProductLabel(product)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Quantité *
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              name="quantity"
              value={exitForm.quantity}
              onChange={handleExitChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Ex: 10"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Variante à sortir
            </label>
            <select
              name="stock_form"
              value={exitForm.stock_form}
              onChange={handleExitChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Auto / stock unique</option>
              <option value="bulk">Vrac</option>
              <option value="package">Paquet</option>
            </select>
          </div>

          {exitForm.stock_form === "package" ? (
            <>
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Taille du paquet *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  name="package_size"
                  value={exitForm.package_size}
                  onChange={handleExitChange}
                  className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                  placeholder="Ex: 25"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Unité du paquet *
                </label>
                <select
                  name="package_unit"
                  value={exitForm.package_unit}
                  onChange={handleExitChange}
                  className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                >
                  {allowedUnits.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : null}

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Coût unitaire
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              name="unit_cost"
              value={exitForm.unit_cost}
              onChange={handleExitChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="0"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Référence
            </label>
            <select
              name="reference_type"
              value={exitForm.reference_type}
              onChange={handleExitChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="manual">manual</option>
              <option value="sale">sale</option>
              <option value="damage">damage</option>
              <option value="loss">loss</option>
            </select>
          </div>

          <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Si plusieurs variantes existent pour un produit dans un dépôt,
            choisissez explicitement le stock produit fini ou conditionne.
          </div>

          <div className="md:col-span-2 xl:col-span-3">
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Notes
            </label>
            <textarea
              name="notes"
              value={exitForm.notes}
              onChange={handleExitChange}
              rows="3"
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Sortie, casse, perte..."
            />
          </div>

          <div className="md:col-span-2 xl:col-span-3">
            <button
              type="submit"
              disabled={submitLoading}
              className="rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {submitLoading ? "Enregistrement..." : "Enregistrer la sortie"}
            </button>
          </div>
        </form>
      );
    }

    if (activeTab === "adjustment") {
      const adjustmentProduct = finishedProducts.find(
        (product) => String(product.id) === adjustmentForm.product_id
      );
      const adjustmentUnit =
        adjustmentForm.stock_form === "package"
          ? "paquets"
          : adjustmentProduct?.stock_unit || adjustmentProduct?.unit;

      return (
        <form
          onSubmit={handleAdjustmentSubmit}
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Dépôt *
            </label>
            <select
              name="warehouse_id"
              value={adjustmentForm.warehouse_id}
              onChange={handleAdjustmentChange}
              required
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} - {warehouse.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Produit *
            </label>
            <select
              name="product_id"
              value={adjustmentForm.product_id}
              onChange={handleAdjustmentChange}
              required
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {finishedProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {getProductLabel(product)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="adjustment-quantity"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Stock compté {adjustmentUnit ? `(${adjustmentUnit}) ` : ""}*
            </label>
            <input
              id="adjustment-quantity"
              type="number"
              min="0"
              step="0.01"
              name="new_quantity"
              value={adjustmentForm.new_quantity}
              onChange={handleAdjustmentChange}
              aria-describedby="adjustment-quantity-help"
              required
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Ex: 50"
            />
            <p id="adjustment-quantity-help" className="mt-2 text-sm text-slate-600">
              Cette quantité remplace le solde de la variante dans le dépôt sélectionné.
            </p>
          </div>

          {renderStockFormFields(adjustmentForm, handleAdjustmentChange)}

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Coût unitaire
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              name="unit_cost"
              value={adjustmentForm.unit_cost}
              onChange={handleAdjustmentChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="0"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Référence
            </label>
            <select
              name="reference_type"
              value={adjustmentForm.reference_type}
              onChange={handleAdjustmentChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="manual">manual</option>
              <option value="inventory">inventory</option>
              <option value="correction">correction</option>
            </select>
          </div>

          <div className="md:col-span-2 xl:col-span-3">
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Notes
            </label>
            <textarea
              name="notes"
              value={adjustmentForm.notes}
              onChange={handleAdjustmentChange}
              rows="3"
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Correction inventaire..."
            />
          </div>

          <div className="md:col-span-2 xl:col-span-3">
            <button
              type="submit"
              disabled={submitLoading}
              className="rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {submitLoading ? "Enregistrement..." : "Enregistrer l’ajustement"}
            </button>
          </div>
        </form>
      );
    }

    if (activeTab === "packageTransform") {
      const source = packageSourceProducts.find(
        (product) => String(product.id) === packageTransformForm.source_product_id
      );
      const packageSourceUnit = source?.stock_unit || source?.unit;
      return (
        <form
          onSubmit={handlePackageTransformSubmit}
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Le vrac nécessaire est calculé à partir du nombre et de la taille des paquets.
            Indiquez la quantité réellement prélevée si le conditionnement entraîne une perte.
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Dépôt *
            </label>
            <select
              name="warehouse_id"
              value={packageTransformForm.warehouse_id}
              onChange={handlePackageTransformChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} - {warehouse.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Produit en vrac *
            </label>
            <select
              name="source_product_id"
              value={packageTransformForm.source_product_id}
              onChange={handlePackageTransformChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {packageSourceProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {getProductLabel(product)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Produit cible paquet *
            </label>
            <select
              name="target_product_id"
              value={packageTransformForm.target_product_id}
              onChange={handlePackageTransformChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {finishedProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {getProductLabel(product)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Vrac prélevé {packageSourceUnit ? `(${packageSourceUnit})` : ""}
            </label>
            <input
              type="number"
              min="0"
              step="0.000001"
              name="source_quantity"
              value={packageTransformForm.source_quantity}
              onChange={handlePackageTransformChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Calcul automatique"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Nombre de paquets créés *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              name="target_quantity"
              required
              value={packageTransformForm.target_quantity}
              onChange={handlePackageTransformChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Ex: 20"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Taille du paquet *
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              name="package_size"
              value={packageTransformForm.package_size}
              onChange={handlePackageTransformChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Ex: 5"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Unité du paquet *
            </label>
            <select
              name="package_unit"
              value={packageTransformForm.package_unit}
              onChange={handlePackageTransformChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              {allowedUnits.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Coût unitaire
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              name="unit_cost"
              value={packageTransformForm.unit_cost}
              onChange={handlePackageTransformChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="0"
            />
          </div>

          <div className="md:col-span-2 xl:col-span-3">
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Notes
            </label>
            <textarea
              name="notes"
              value={packageTransformForm.notes}
              onChange={handlePackageTransformChange}
              rows="3"
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Conditionnement du produit fini..."
            />
          </div>

          <div className="md:col-span-2 xl:col-span-3">
            <button
              type="submit"
              disabled={submitLoading}
              className="rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {submitLoading ? "Enregistrement..." : "Transformer en paquets"}
            </button>
          </div>
        </form>
      );
    }

    if (activeTab === "mixture") {
      return (
        <form onSubmit={handleMixtureSubmit} className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            La mixture consomme plusieurs stocks existants et cree un seul produit fini.
            Tu peux choisir un produit fini deja cree ou creer ce produit directement ici.
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Dépôt *
              </label>
              <select
                name="warehouse_id"
                value={mixtureForm.warehouse_id}
                onChange={handleMixtureChange}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              >
                <option value="">Sélectionner</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name} - {warehouse.city}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 xl:col-span-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  name="create_target_product"
                  checked={mixtureForm.create_target_product}
                  onChange={handleMixtureChange}
                />
                Creer directement un nouveau produit fini pour cette mixture
              </label>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Produit mixture *
              </label>
              <select
                name="target_product_id"
                value={mixtureForm.target_product_id}
                onChange={handleMixtureChange}
                disabled={mixtureForm.create_target_product}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500 disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="">Sélectionner</option>
                {finishedProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {getProductLabel(product)}
                  </option>
                ))}
              </select>
            </div>

            {mixtureForm.create_target_product ? (
              <>
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Nom du nouveau produit *
                  </label>
                  <input
                    name="target_product_name"
                    value={mixtureForm.target_product_name}
                    onChange={handleMixtureChange}
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="Ex: Mixture Energie"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    SKU du nouveau produit *
                  </label>
                  <input
                    name="target_product_sku"
                    value={mixtureForm.target_product_sku}
                    onChange={handleMixtureChange}
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="Ex: KAB-MIX-001"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Categorie
                  </label>
                  <input
                    name="target_product_category"
                    value={mixtureForm.target_product_category}
                    onChange={handleMixtureChange}
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="Ex: Mix nutrition"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Unite commerciale
                  </label>
                  <input
                    name="target_product_unit"
                    value={mixtureForm.target_product_unit}
                    onChange={handleMixtureChange}
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="piece"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Prix de vente
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    name="target_product_selling_price"
                    value={mixtureForm.target_product_selling_price}
                    onChange={handleMixtureChange}
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="0"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Seuil d'alerte
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    name="target_product_alert_threshold"
                    value={mixtureForm.target_product_alert_threshold}
                    onChange={handleMixtureChange}
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="0"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() =>
                      setMixtureForm((prev) => ({
                        ...prev,
                        target_product_sku: buildSkuSuggestion(
                          prev.target_product_name
                        )
                      }))
                    }
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700"
                  >
                    Generer le SKU
                  </button>
                </div>
              </>
            ) : null}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Quantité produite *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                name="target_quantity"
                value={mixtureForm.target_quantity}
                onChange={handleMixtureChange}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                placeholder="Ex: 200"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Coût unitaire
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                name="unit_cost"
                value={mixtureForm.unit_cost}
                onChange={handleMixtureChange}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                placeholder="0"
              />
            </div>

            {renderStockFormFields(
              {
                ...mixtureForm,
                stock_form: mixtureForm.target_stock_form
              },
              (event) => {
                const { name, value } = event.target;
                if (name === "stock_form") {
                  setMixtureForm((prev) => ({
                    ...prev,
                    target_stock_form: value
                  }));
                  return;
                }
                handleMixtureChange(event);
              }
            )}
          </div>

          {mixtureForm.create_target_product ? (
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Description du nouveau produit
              </label>
              <textarea
                name="target_product_description"
                value={mixtureForm.target_product_description}
                onChange={handleMixtureChange}
                rows="3"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                placeholder="Description commerciale ou interne du produit fini cree par cette mixture"
              />
            </div>
          ) : null}

          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="text-base font-semibold text-slate-900">
                Composants produits finis
              </div>
              <button
                type="button"
                onClick={addMixtureItemRow}
                className="rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                + Ajouter un composant
              </button>
            </div>

            <div className="space-y-4">
              {mixtureForm.components.map((item, index) => (
                <div
                  key={index}
                  className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 p-4 md:grid-cols-4"
                >
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Produit composant *
                    </label>
                    <select
                      value={item.product_id}
                      onChange={(e) =>
                        handleMixtureItemChange(index, "product_id", e.target.value)
                      }
                      className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    >
                      <option value="">Sélectionner</option>
                      {mixtureComponentProducts.map((product) => (
                        <option key={product.id} value={product.id}>
                          {getProductLabel(product)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Quantité *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.quantity}
                      onChange={(e) =>
                        handleMixtureItemChange(index, "quantity", e.target.value)
                      }
                      className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                      placeholder="10"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Coût unitaire
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unit_cost}
                      onChange={(e) =>
                        handleMixtureItemChange(index, "unit_cost", e.target.value)
                      }
                      className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                      placeholder="0"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => removeMixtureItemRow(index)}
                      className="w-full rounded-2xl border border-red-300 px-4 py-3 text-sm font-semibold text-red-700"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Notes
            </label>
            <textarea
              name="notes"
              value={mixtureForm.notes}
              onChange={handleMixtureChange}
              rows="3"
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Mélange de plusieurs matières premières..."
            />
          </div>

          <div>
            <button
              type="submit"
              disabled={submitLoading}
              className="rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {submitLoading ? "Enregistrement..." : "Créer la mixture"}
            </button>
          </div>
        </form>
      );
    }

    return (
      <form onSubmit={handleTransferSubmit} className="space-y-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Dépôt source *
            </label>
            <select
              name="source_warehouse_id"
              value={transferForm.source_warehouse_id}
              onChange={handleTransferChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} - {warehouse.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Dépôt destination *
            </label>
            <select
              name="destination_warehouse_id"
              value={transferForm.destination_warehouse_id}
              onChange={handleTransferChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            >
              <option value="">Sélectionner</option>
              {warehouses.filter((warehouse) => String(warehouse.id) !== sourceWarehouseId).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} - {warehouse.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Date de transfert
            </label>
            <input
              type="date"
              name="transfer_date"
              value={transferForm.transfer_date}
              onChange={handleTransferChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Notes générales
            </label>
            <input
              name="notes"
              value={transferForm.notes}
              onChange={handleTransferChange}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              placeholder="Motif du transfert"
            />
          </div>
        </div>

        {sourceWarehouseId && sourceRows.length === 0 && (
          <p className="text-sm text-slate-600">
            {transferSourceStock?.warehouseId !== sourceWarehouseId
              ? "Chargement du dépôt source…"
              : transferSourceStock.failed
                ? "Impossible de charger le stock du dépôt source."
                : "Aucun stock disponible dans ce dépôt."}
          </p>
        )}

        <div>
          <div className="mb-4 flex items-center justify-between">
            <div className="text-base font-semibold text-slate-900">
              Lignes de transfert
            </div>
            <button
              type="button"
              onClick={addTransferItemRow}
              className="rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              + Ajouter une ligne
            </button>
          </div>

          <div className="space-y-4">
            {transferForm.items.map((item, index) => (
              <div
                key={index}
                className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 p-4 md:grid-cols-4"
              >
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Produit et format *
                  </label>
                  <select
                    aria-label="Produit et format à transférer"
                    value={item.variant_id || ""}
                    onChange={(event) => handleTransferItemChange(index, "variant_id", event.target.value)}
                    required
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                  >
                    <option value="">Sélectionner</option>
                    {sourceRows.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.product_name} · {getVariantLabel(row)} · {getStockDisplay(row)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    {item.stock_form === "package" ? "Nombre de paquets *" : "Quantité *"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={item.stock_form === "package" ? "1" : "0.000001"}
                    required
                    value={item.quantity}
                    onChange={(e) =>
                      handleTransferItemChange(index, "quantity", e.target.value)
                    }
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="10"
                  />
                </div>

                {item.stock_form === "bulk" ? (
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Unite saisie *
                    </label>
                    <select
                      value={item.quantity_unit}
                      onChange={(e) =>
                        handleTransferItemChange(
                          index,
                          "quantity_unit",
                          e.target.value
                        )
                      }
                      className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    >
                      {allowedUnits
                        .filter((unit) => compatibleUnits(item.quantity_unit).includes(unit))
                        .map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                    </select>
                  </div>
                ) : null}

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Coût unitaire
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unit_cost}
                    onChange={(e) =>
                      handleTransferItemChange(index, "unit_cost", e.target.value)
                    }
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="0"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => removeTransferItemRow(index)}
                    className="w-full rounded-2xl border border-red-300 px-4 py-3 text-sm font-semibold text-red-700"
                  >
                    Supprimer ligne
                  </button>
                </div>

                <div className="md:col-span-4">
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Notes ligne
                  </label>
                  <input
                    value={item.notes}
                    onChange={(e) =>
                      handleTransferItemChange(index, "notes", e.target.value)
                    }
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    placeholder="Note optionnelle sur cette ligne"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <button
            type="submit"
            disabled={submitLoading}
            className="rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitLoading ? "Enregistrement..." : "Enregistrer le transfert"}
          </button>
        </div>
      </form>
    );
  }

  if (loading) {
    return (
      <div className="rounded-3xl border border-slate-100 bg-white p-8 shadow-soft text-sm text-slate-500">
        Chargement des données de stock...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <SectionTitle
        title="Stock"
        subtitle="Suivi theorique du vrac entre approvisionnements et consommation des produits finis factures"
      />

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {successMessage ? (
        <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {successMessage}
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Les matieres premieres peuvent etre approvisionnees et transferees en kg ou en litres.
        La facturation reste illimitee : les ingredients de la recette sont deduits du solde
        theorique, qui peut devenir negatif pour signaler un besoin d approvisionnement.
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-soft border border-slate-100">
        <div className="mb-5 flex flex-wrap gap-3">
          {[
            ["entry", "Entrée stock"],
            ["exit", "Sortie stock"],
            ["adjustment", "Ajustement"],
            ["packageTransform", "Conditionnement"],
            ["mixture", "Créer mixture"],
            ["transfer", "Transfert inter-dépôts"]
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
                activeTab === key
                  ? "bg-brand-600 text-white"
                  : "border border-slate-300 text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {renderStockForm()}
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-soft border border-slate-100">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-slate-900">
              Comparatif stock en vrac et consommation
            </div>
            <div className="mt-1 text-sm text-slate-500">
              Entrees vrac moins consommation calculee sur les factures.
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleBulkReportExport("pdf")}
              disabled={bulkReportExporting}
              className="rounded-2xl border border-brand-300 px-4 py-2 text-sm font-semibold text-brand-700 disabled:opacity-60"
            >
              Rapport PDF
            </button>
            <button
              type="button"
              onClick={() => handleBulkReportExport("xlsx")}
              disabled={bulkReportExporting}
              className="rounded-2xl border border-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-700 disabled:opacity-60"
            >
              Rapport Excel
            </button>
          </div>
        </div>

        <form
          onSubmit={handleBulkReportSubmit}
          className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6"
        >
          <select
            name="warehouse_id"
            value={bulkReportFilters.warehouse_id}
            onChange={handleBulkReportFilterChange}
            className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
          >
            <option value="">Tous les depots</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name} - {warehouse.city}
              </option>
            ))}
          </select>

          <select
            name="product_id"
            value={bulkReportFilters.product_id}
            onChange={handleBulkReportFilterChange}
            className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
          >
            <option value="">Tous les articles</option>
            {activeProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {getProductLabel(product)}
              </option>
            ))}
          </select>

          <input
            type="date"
            name="start_date"
            value={bulkReportFilters.start_date}
            onChange={handleBulkReportFilterChange}
            className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
          />

          <input
            type="date"
            name="end_date"
            value={bulkReportFilters.end_date}
            onChange={handleBulkReportFilterChange}
            className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
          />

          <select
            name="unit"
            value={bulkReportFilters.unit}
            onChange={handleBulkReportFilterChange}
            className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
          >
            <option value="">Toutes les unites</option>
            <option value="kg">Kilogrammes</option>
            <option value="l">Litres</option>
            <option value="unit">Unites</option>
          </select>

          <button
            type="submit"
            disabled={bulkReportLoading}
            className="rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {bulkReportLoading ? "Chargement..." : "Appliquer"}
          </button>
        </form>

        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {(bulkReport.summary_by_unit || []).map((summary) => (
            <div
              key={summary.reporting_unit}
              className="rounded-2xl border border-slate-100 bg-slate-50 p-4"
            >
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Synthese en {summary.reporting_unit}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-slate-500">Entrees</div>
                  <div className="font-bold text-emerald-700">
                    {formatStockQuantity(
                      summary.bulk_entries,
                      summary.reporting_unit
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Factures</div>
                  <div className="font-bold text-red-700">
                    {formatStockQuantity(
                      summary.invoice_consumption,
                      summary.reporting_unit
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Consommation totale</div>
                  <div className="font-bold text-slate-900">
                    {formatStockQuantity(
                      summary.total_consumption,
                      summary.reporting_unit
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Reste theorique</div>
                  <div
                    className={`font-bold ${
                      Number(summary.theoretical_remaining || 0) < 0
                        ? "text-red-700"
                        : "text-brand-700"
                    }`}
                  >
                    {formatStockQuantity(
                      summary.theoretical_remaining,
                      summary.reporting_unit
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <TableCard
          title={`Flux en vrac (${bulkReport.rows?.length || 0})`}
          rows={bulkReport.rows || []}
          emptyText="Aucun flux en vrac pour ces filtres"
          columns={[
            { key: "warehouse_name", label: "Depot" },
            { key: "product_name", label: "Article" },
            { key: "sku", label: "SKU" },
            {
              key: "opening_stock",
              label: "Ouverture",
              render: (row) =>
                formatStockQuantity(row.opening_stock, row.reporting_unit)
            },
            {
              key: "bulk_entries",
              label: "Entrees",
              render: (row) =>
                formatStockQuantity(row.bulk_entries, row.reporting_unit)
            },
            {
              key: "transfer_in",
              label: "Transferts +",
              render: (row) =>
                formatStockQuantity(row.transfer_in, row.reporting_unit)
            },
            {
              key: "invoice_consumption",
              label: "Factures",
              render: (row) =>
                formatStockQuantity(
                  row.invoice_consumption,
                  row.reporting_unit
                )
            },
            {
              key: "total_consumption",
              label: "Conso. totale",
              render: (row) =>
                formatStockQuantity(
                  row.total_consumption,
                  row.reporting_unit
                )
            },
            {
              key: "theoretical_remaining",
              label: "Reste theorique",
              render: (row) => (
                <span
                  className={
                    Number(row.theoretical_remaining || 0) < 0
                      ? "font-bold text-red-700"
                      : "font-bold text-emerald-700"
                  }
                >
                  {formatStockQuantity(
                    row.theoretical_remaining,
                    row.reporting_unit
                  )}
                </span>
              )
            },
            {
              key: "shortage_quantity",
              label: "Manquant",
              render: (row) =>
                formatStockQuantity(row.shortage_quantity, row.reporting_unit)
            }
          ]}
        />
      </div>

      {selectedTransfer ? (
        <div className="rounded-3xl bg-white p-6 shadow-soft border border-slate-100">
          <div className="mb-5 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-lg font-semibold text-slate-900">
                Détail transfert {selectedTransfer.transfer_number}
              </div>
              <div className="mt-1 text-sm text-slate-500">
                {selectedTransfer.source_warehouse_name} -{" "}
                {selectedTransfer.source_warehouse_city}
                {"  "}→{"  "}
                {selectedTransfer.destination_warehouse_name} -{" "}
                {selectedTransfer.destination_warehouse_city}
              </div>
            </div>

            <button
              onClick={() => setSelectedTransfer(null)}
              className="rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Fermer
            </button>
          </div>

          {transferDetailsLoading ? (
            <div className="rounded-2xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              Chargement du détail du transfert...
            </div>
          ) : (
            <TableCard
              title={`Lignes du transfert (${selectedTransfer.items?.length || 0})`}
              rows={selectedTransfer.items || []}
              emptyText="Aucune ligne de transfert"
              columns={[
                { key: "product_name", label: "Produit" },
                { key: "sku", label: "SKU" },
                {
                  key: "stock_form",
                  label: "Forme",
                  render: (row) => getVariantLabel(row)
                },
                {
                  key: "quantity",
                  label: "Quantité",
                  render: (row) =>
                    row.stock_form === "package"
                      ? `${row.quantity} paquet(s)`
                      : `${row.quantity} ${row.unit || "unit"}`
                },
                {
                  key: "unit_cost",
                  label: "Coût unitaire"
                }
              ]}
            />
          )}
        </div>
      ) : null}

      <div className="rounded-3xl bg-white p-6 shadow-soft border border-slate-100">
        <div className="mb-5 flex flex-wrap items-center gap-3 justify-between">
          <div className="text-lg font-semibold text-slate-900">
            Stock par dépôt
          </div>

          <div className="flex flex-wrap gap-3">
            <select
              value={selectedWarehouse}
              onChange={(e) => handleWarehouseFilterChange(e.target.value)}
              className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
            >
              <option value="">Tous les dépôts</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} - {warehouse.city}
                </option>
              ))}
            </select>

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
              placeholder="Rechercher produit / dépôt"
            />
          </div>
        </div>

        <TableCard
          title={`Stock visible (${filteredStockRows.length})`}
          rows={filteredStockRows}
          emptyText="Aucune ligne de stock"
          columns={[
            { key: "product_name", label: "Produit" },
            { key: "sku", label: "SKU" },
            { key: "warehouse_name", label: "Dépôt" },
            { key: "warehouse_city", label: "Ville" },
            {
              key: "stock_form",
              label: "Forme",
              render: (row) => getVariantLabel(row)
            },
            {
              key: "quantity",
              label: "Stock réel",
              render: (row) => getStockDisplay(row)
            }
          ]}
        />
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-soft border border-slate-100">
        <div className="mb-5 flex flex-wrap items-center gap-3 justify-between">
          <div className="text-lg font-semibold text-slate-900">
            Mouvements de stock
          </div>

          <input
            value={movementSearch}
            onChange={(e) => setMovementSearch(e.target.value)}
            className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
            placeholder="Rechercher mouvement"
          />
        </div>

        <form className="mb-4 flex flex-wrap items-end gap-3" onSubmit={(event) => {
          event.preventDefault();
          setMovementPeriod(movementPeriodDraft);
          fetchMovements(movementPeriodDraft);
        }}>
          <DateRangeFields value={movementPeriodDraft} onChange={setMovementPeriodDraft} />
          <label className="text-sm font-medium text-slate-700">
            Fournisseur
            <select className={entryInputClass} value={movementPeriodDraft.supplier_id}
              onChange={(event) => setMovementPeriodDraft((prev) => ({
                ...prev, supplier_id: event.target.value
              }))}>
              <option value="">Tous les fournisseurs</option>
              {supplierOptions.rows.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>{supplier.business_name}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-xl border border-slate-300 px-4 py-2 text-sm">
            Afficher la période
          </button>
        </form>

        <TableCard
          title={`Mouvements (${filteredMovements.length})`}
          rows={filteredMovements}
          emptyText="Aucun mouvement de stock"
          columns={[
            { key: "effective_date", label: "Date du mouvement",
              render: (row) => (row.effective_date || "").split("-").reverse().join("/") || "-" },
            { key: "product_name", label: "Produit" },
            { key: "sku", label: "SKU" },
            { key: "warehouse_name", label: "Dépôt" },
            { key: "supplier_name", label: "Fournisseur", render: (row) => row.supplier_name || "—" },
            {
              key: "movement_type",
              label: "Type",
              render: (row) => (
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getMovementBadge(
                    row.movement_type
                  )}`}
                >
                  {row.movement_type}
                </span>
              )
            },
            {
              key: "stock_form",
              label: "Forme",
              render: (row) => getVariantLabel(row)
            },
            {
              key: "quantity",
              label: "Quantité",
              render: (row) => getMovementQuantityDisplay(row)
            },
            { key: "reference_type", label: "Référence" },
            { key: "notes", label: "Notes" }
          ]}
        />
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-soft border border-slate-100">
        <div className="mb-5 flex flex-wrap items-center gap-3 justify-between">
          <div className="text-lg font-semibold text-slate-900">
            Transferts inter-dépôts
          </div>

          <input
            value={transferSearch}
            onChange={(e) => setTransferSearch(e.target.value)}
            className="rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-brand-500"
            placeholder="Rechercher transfert"
          />
        </div>

        <TableCard
          title={`Transferts (${filteredTransfers.length})`}
          rows={filteredTransfers}
          emptyText="Aucun transfert"
          columns={[
            { key: "transfer_number", label: "N° transfert" },
            { key: "source_warehouse_name", label: "Dépôt source" },
            { key: "destination_warehouse_name", label: "Dépôt destination" },
            { key: "transfer_date", label: "Date" },
            {
              key: "status",
              label: "Statut",
              render: (row) => (
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getTransferStatusBadge(
                    row.status
                  )}`}
                >
                  {row.status}
                </span>
              )
            },
            {
              key: "actions",
              label: "Actions",
              render: (row) => (
                <button
                  type="button"
                  onClick={() => handleLoadTransferDetails(row.id)}
                  className="rounded-2xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  Voir détail
                </button>
              )
            }
          ]}
        />
      </div>
    </div>
  );
}
