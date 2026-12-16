import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import SectionTitle from "../components/ui/SectionTitle";
import TableCard from "../components/ui/TableCard";

const initialItem = {
  product_id: "",
  quantity: "",
  unit_price: "",
  package_variant: ""
};

const initialForm = {
  customer_id: "",
  customer_title: "",
  warehouse_id: "",
  invoice_date: new Date().toISOString().split("T")[0],
  discount_amount: "",
  tax_amount: "",
  notes: "",
  items: [{ ...initialItem }]
};

function formatMoney(value) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "USD"
  }).format(Number(value || 0));
}

function getStatusBadge(status) {
  const map = {
    draft: "bg-slate-200 text-slate-700",
    issued: "bg-amber-100 text-amber-700",
    partial: "bg-blue-100 text-blue-700",
    paid: "bg-green-100 text-green-700",
    cancelled: "bg-red-100 text-red-700"
  };

  return map[status] || "bg-slate-200 text-slate-700";
}

function getAccountingBadge(row) {
  if (!row?.accounting_status) {
    return <span className="text-slate-400">-</span>;
  }

  const map = {
    posted: "bg-green-100 text-green-700",
    skipped: "bg-amber-100 text-amber-700",
    error: "bg-red-100 text-red-700"
  };

  const labelMap = {
    posted: "Comptabilise",
    skipped: "Ignore",
    error: "Erreur"
  };

  return (
    <span
      title={row.accounting_message || ""}
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
        map[row.accounting_status] || "bg-slate-200 text-slate-700"
      }`}
    >
      {labelMap[row.accounting_status] || row.accounting_status}
    </span>
  );
}

function packageVariantKey(item) {
  return JSON.stringify([Number(item.package_size), item.package_unit]);
}

function getVariantLabel(item) {
  if (item.stock_form === "package") {
    return `${Number(item.package_size)} ${item.package_unit} par paquet`;
  }
  return item?.product_role === "finished_product" ? "Produit fini" : "Produit";
}

function compareAlphabetic(leftValue, rightValue) {
  return String(leftValue || "").localeCompare(String(rightValue || ""), "fr", {
    sensitivity: "base"
  });
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [titleSaving, setTitleSaving] = useState(false);

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [search, setSearch] = useState("");
  const [lineSearch, setLineSearch] = useState("");
  const [form, setForm] = useState(initialForm);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [packageStock, setPackageStock] = useState(null);
  const warehouseId = form.warehouse_id;

  useEffect(() => {
    if (!warehouseId) return;
    const controller = new AbortController();
    api.get(`/stock/warehouse/${warehouseId}`, { signal: controller.signal })
      .then(({ data }) => setPackageStock({
        warehouseId,
        rows: (data.data || []).filter((row) => row.stock_form === "package")
      }))
      .catch(() => {
        if (!controller.signal.aborted) setPackageStock({ warehouseId, rows: [], failed: true });
      });
    return () => controller.abort();
  }, [warehouseId, editingInvoiceId]);

  const packageRows = packageStock?.warehouseId === warehouseId ? packageStock.rows : [];


  const pdfBaseUrl = import.meta.env.VITE_API_BASE_URL;

  async function fetchInitialData() {
    try {
      setLoading(true);
      setError("");

      const results = await Promise.allSettled([
        api.get("/invoices"),
        api.get("/customers"),
        api.get("/warehouses"),
        api.get("/products")
      ]);

      const [invoicesRes, customersRes, warehousesRes, productsRes] = results;
      const errors = [];

      if (invoicesRes.status === "fulfilled") {
        setInvoices(invoicesRes.value.data.data || []);
      } else {
        setInvoices([]);
        errors.push("factures");
      }

      if (customersRes.status === "fulfilled") {
        setCustomers(customersRes.value.data.data || []);
      } else {
        setCustomers([]);
        errors.push("clients");
      }

      if (warehousesRes.status === "fulfilled") {
        setWarehouses(warehousesRes.value.data.data || []);
      } else {
        setWarehouses([]);
        errors.push("depots");
      }

      if (productsRes.status === "fulfilled") {
        setProducts(productsRes.value.data.data || []);
      } else {
        setProducts([]);
        errors.push("produits");
      }

      if (errors.length > 0) {
        setError(
          `Certaines donnees de facturation n ont pas pu etre chargees : ${errors.join(", ")}.`
        );
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger les donnees de facturation."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => { setTitleDraft(selectedInvoice?.customer_title || ""); }, [selectedInvoice?.id, selectedInvoice?.customer_title]);
  async function saveTitle() {
    setTitleSaving(true); setError("");
    try {
      const r = await api.patch(`/invoices/${selectedInvoice.id}/title`, {customer_title:titleDraft});
      setSelectedInvoice((i) => ({...i, customer_title:r.data.data.customer_title}));
      setInvoices((rows) => rows.map(i=>i.id===selectedInvoice.id?{...i,customer_title:r.data.data.customer_title}:i));
      setSuccessMessage("Titre de facture enregistré.");
    } catch (e) { setError(e.response?.data?.message || "Impossible d'enregistrer le titre."); }
    finally { setTitleSaving(false); }
  }
  function resetForm() {
    setForm({
      ...initialForm,
      invoice_date: new Date().toISOString().split("T")[0],
      items: [{ ...initialItem }]
    });
    setEditingInvoiceId(null);
  }

  const sortedCustomers = useMemo(
    () =>
      [...customers].sort((left, right) =>
        compareAlphabetic(left.business_name, right.business_name)
      ),
    [customers]
  );

  const sortedWarehouses = useMemo(
    () =>
      [...warehouses].sort((left, right) => {
        const labelCompare = compareAlphabetic(left.name, right.name);
        return labelCompare !== 0
          ? labelCompare
          : compareAlphabetic(left.city, right.city);
      }),
    [warehouses]
  );

  const saleProducts = useMemo(
    () =>
      products
        .filter((product) => product.product_role === "finished_product")
        .sort((left, right) => compareAlphabetic(left.name, right.name)),
    [products]
  );

  const selectedCustomer = useMemo(() => {
    if (!form.customer_id) return null;

    return (
      customers.find(
        (customer) => Number(customer.id) === Number(form.customer_id)
      ) || null
    );
  }, [customers, form.customer_id]);

  const selectedCustomerWarehouseId = useMemo(() => {
    if (!selectedCustomer?.warehouse_id) return "";
    return String(selectedCustomer.warehouse_id);
  }, [selectedCustomer]);

  const availableWarehouses = useMemo(() => {
    if (!selectedCustomerWarehouseId) {
      return sortedWarehouses;
    }

    return sortedWarehouses.filter(
      (warehouse) => String(warehouse.id) === selectedCustomerWarehouseId
    );
  }, [sortedWarehouses, selectedCustomerWarehouseId]);

  useEffect(() => {
    if (!form.customer_id) {
      setForm((prev) => ({
        ...prev,
        warehouse_id: ""
      }));
      return;
    }

    if (!selectedCustomerWarehouseId) {
      return;
    }

    setForm((prev) => {
      if (String(prev.warehouse_id) === String(selectedCustomerWarehouseId)) {
        return prev;
      }

      return {
        ...prev,
        warehouse_id: String(selectedCustomerWarehouseId)
      };
    });
  }, [form.customer_id, selectedCustomerWarehouseId]);

  function handleFormChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({
      ...prev,
      [name]: value
    }));
  }

  function handleItemChange(index, field, value) {
    setForm((prev) => {
      const updatedItems = [...prev.items];
      updatedItems[index] = {
        ...updatedItems[index],
        ...(field === "product_id" ? { package_variant: "" } : {}),
        [field]: value
      };

      return {
        ...prev,
        items: updatedItems
      };
    });
  }

  function addItemRow() {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, { ...initialItem }]
    }));
  }

  function removeItemRow(index) {
    setForm((prev) => {
      if (prev.items.length === 1) {
        return prev;
      }

      return {
        ...prev,
        items: prev.items.filter((_, i) => i !== index)
      };
    });
  }

  const computedPreview = useMemo(() => {
    const discount = Number(form.discount_amount || 0);
    const tax = Number(form.tax_amount || 0);

    const subtotal = form.items.reduce((sum, item) => {
      return sum + Number(item.quantity || 0) * Number(item.unit_price || 0);
    }, 0);

    return {
      subtotal,
      total: subtotal - discount + tax
    };
  }, [form]);

  const selectedInvoiceItems = useMemo(() => {
    const items = Array.isArray(selectedInvoice?.items) ? selectedInvoice.items : [];
    const keyword = lineSearch.trim().toLowerCase();

    if (!keyword) {
      return items;
    }

    return items.filter((item) =>
      [item.product_name, item.sku, item.barcode]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [lineSearch, selectedInvoice]);

  async function handleSubmit(event) {
    event.preventDefault();

    try {
      setSubmitLoading(true);
      setError("");
      setSuccessMessage("");

      if (!form.customer_id) {
        setError("Le client est obligatoire.");
        return;
      }

      if (!form.warehouse_id) {
        setError("Le depot est obligatoire.");
        return;
      }

      if (!form.items.length) {
        setError("Ajoute au moins une ligne de facture.");
        return;
      }

      const normalizedItems = form.items.map((item) => {
        const line = {
          product_id: Number(item.product_id),
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price)
        };
        if (item.package_variant) {
          const [package_size, package_unit] = JSON.parse(item.package_variant);
          Object.assign(line, { stock_form: "package", package_size, package_unit });
        }
        return line;
      });

      const distinctProductIds = normalizedItems
        .map((item) => item.product_id)
        .filter((productId) => Number.isInteger(productId) && productId > 0);

      if (new Set(distinctProductIds).size !== distinctProductIds.length) {
        setError("Une meme facture ne peut pas contenir deux lignes pour le meme produit.");
        return;
      }

      const invalidItem = normalizedItems.find(
        (item) =>
          !Number.isInteger(item.product_id) ||
          item.product_id <= 0 ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0 ||
          Number.isNaN(item.unit_price) ||
          item.unit_price < 0
      );

      if (invalidItem) {
        setError(
          "Chaque ligne doit avoir un produit fini valide, une quantite entiere positive et un prix correct."
        );
        return;
      }

      const payload = {
        customer_id: Number(form.customer_id),
        warehouse_id: Number(form.warehouse_id),
        invoice_date: form.invoice_date,
        discount_amount:
          form.discount_amount === "" ? 0 : Number(form.discount_amount),
        tax_amount: form.tax_amount === "" ? 0 : Number(form.tax_amount),
        notes: form.notes.trim(),
        customer_title: form.customer_title.trim(),
        items: normalizedItems
      };

      const response = editingInvoiceId
        ? await api.put(`/invoices/${editingInvoiceId}`, payload)
        : await api.post("/invoices", payload);
      const accounting = response?.data?.data?.accounting || null;
      const unconfiguredRecipeCount = (
        response?.data?.data?.invoice?.items || []
      ).filter(
        (item) => item.stock_consumption_mode === "unconfigured"
      ).length;
      const stockMessage =
        unconfiguredRecipeCount > 0
          ? ` ${unconfiguredRecipeCount} produit(s) sans recette : facture acceptee, consommation non calculee.`
          : " Le stock du dépôt a été déduit.";

      if (accounting?.status === "posted") {
        setSuccessMessage(
          editingInvoiceId
            ? `Facture modifiee avec succes et ecriture comptable generee.${stockMessage}`
            : `Facture creee avec succes et ecriture comptable generee.${stockMessage}`
        );
      } else if (accounting?.status === "skipped") {
        setSuccessMessage(
          `${editingInvoiceId ? "Facture modifiee" : "Facture creee"} avec succes. Comptabilisation ignoree : ${
            accounting.reason || "parametrage manquant"
          }.${stockMessage}`
        );
      } else if (accounting?.status === "error") {
        setSuccessMessage(
          `${editingInvoiceId ? "Facture modifiee" : "Facture creee"} avec succes. Comptabilisation en erreur : ${
            accounting.reason || "erreur inconnue"
          }.${stockMessage}`
        );
      } else {
        setSuccessMessage(
          editingInvoiceId
            ? `Facture modifiee avec succes.${stockMessage}`
            : `Facture creee avec succes.${stockMessage}`
        );
      }

      resetForm();
      await fetchInitialData();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Erreur lors de la creation de la facture."
      );
    } finally {
      setSubmitLoading(false);
    }
  }

  async function handleViewInvoice(invoiceId) {
    try {
      setDetailsLoading(true);
      setError("");

      const response = await api.get(`/invoices/${invoiceId}`);
      setSelectedInvoice(response.data.data || null);
      setLineSearch("");
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger le detail de la facture."
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  async function handleEditInvoice(invoiceId) {
    try {
      setDetailsLoading(true);
      setError("");
      setSuccessMessage("");

      const response = await api.get(`/invoices/${invoiceId}`);
      const invoice = response.data.data || null;

      if (!invoice) {
        setError("Facture introuvable.");
        return;
      }

      if (Number(invoice.paid_amount || 0) > 0) {
        setError("Impossible de modifier une facture qui possede deja un paiement.");
        return;
      }

      setEditingInvoiceId(invoice.id);
      setSelectedInvoice(invoice);
      setLineSearch("");
      setForm({
        customer_id: String(invoice.customer_id || ""),
        warehouse_id: String(invoice.warehouse_id || ""),
        invoice_date: String(invoice.invoice_date || "").slice(0, 10),
        discount_amount: String(Number(invoice.discount_amount || 0)),
        tax_amount: String(Number(invoice.tax_amount || 0)),
        notes: invoice.notes || "",
        customer_title: invoice.customer_title || "",
        items: (invoice.items || []).map((item) => ({
          product_id: String(item.product_id || ""),
          quantity: String(Number(item.quantity || 0)),
          unit_price: String(Number(item.unit_price || 0)),
          package_variant: item.stock_form === "package" ? packageVariantKey(item) : ""
        }))
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger la facture a modifier."
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  async function handleDeleteInvoice(invoiceId) {
    const confirmed = window.confirm(
      "Supprimer cette facture ? Le stock sorti par cette facture sera remis. Cette action est definitive."
    );

    if (!confirmed) {
      return;
    }

    try {
      setDetailsLoading(true);
      setError("");
      setSuccessMessage("");

      await api.delete(`/invoices/${invoiceId}`);

      if (editingInvoiceId === invoiceId) {
        resetForm();
      }

      if (selectedInvoice?.id === invoiceId) {
        setSelectedInvoice(null);
      }

      setSuccessMessage("Facture supprimee avec succes.");
      await fetchInitialData();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de supprimer cette facture."
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  const filteredInvoices = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) {
      return invoices;
    }

    return invoices.filter((invoice) =>
      [
        invoice.invoice_number,
        invoice.customer_name,
        invoice.customer_title,
        invoice.status,
        invoice.warehouse_name,
        invoice.accounting_status
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [invoices, search]);

  return (
    <div className="space-y-8">
      <SectionTitle
        title="Factures"
        subtitle="Creation et suivi des factures clients. Seuls les produits finis sont vendables."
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

      <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-slate-900">
              {editingInvoiceId ? "Modifier la facture" : "Creer une facture"}
            </div>
            {editingInvoiceId ? (
              <div className="mt-1 text-sm text-amber-700">
                Mode edition actif. Le stock de l'ancienne facture sera corrige automatiquement.
              </div>
            ) : null}
          </div>
          {editingInvoiceId ? (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Annuler la modification
            </button>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Client *
              </label>
              <select
                name="customer_id"
                value={form.customer_id}
                onChange={handleFormChange}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              >
                <option value="">Selectionner</option>
                {sortedCustomers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.business_name}
                  </option>
                ))}
              </select>
              <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 p-4">
                <label htmlFor="customer-title" className="mb-2 block text-sm font-semibold text-slate-800">Titre facultatif</label>
                <input
                  id="customer-title"
                  name="customer_title"
                  maxLength={160}
                  value={form.customer_title}
                  onChange={handleFormChange}
                  aria-describedby="customer-title-help"
                  placeholder="Ex. Point de vente Gombe"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 outline-none focus:border-brand-500"
                />
                <p id="customer-title-help" className="mt-2 text-xs text-slate-600">Saisissez ici le point de vente à afficher sous le nom du client sur cette facture.</p>
                {form.customer_title.trim() ? (
                  <div aria-label="Aperçu du nom et du titre sur la facture" className="mt-3 rounded-xl bg-white p-3">
                    <div className="mb-2 text-xs text-slate-500">Aperçu sur la facture</div>
                    <div className="font-semibold text-slate-900">{selectedCustomer?.business_name || "Nom du client"}</div>
                    <div className="mt-1 break-words text-sm text-slate-600">{form.customer_title.trim()}</div>
                  </div>
                ) : null}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Depot *
              </label>
              <select
                name="warehouse_id"
                value={form.warehouse_id}
                onChange={handleFormChange}
                disabled={Boolean(selectedCustomerWarehouseId)}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500 disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="">Selectionner</option>
                {availableWarehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name} - {warehouse.city}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Date facture
              </label>
              <input
                type="date"
                name="invoice_date"
                value={form.invoice_date}
                onChange={handleFormChange}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Remise
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                name="discount_amount"
                value={form.discount_amount}
                onChange={handleFormChange}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                placeholder="0"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Taxe
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                name="tax_amount"
                value={form.tax_amount}
                onChange={handleFormChange}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                placeholder="0"
              />
            </div>

            <div className="md:col-span-2 xl:col-span-3">
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Notes
              </label>
              <input
                name="notes"
                value={form.notes}
                onChange={handleFormChange}
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                placeholder="Notes internes"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            La facture impacte uniquement le stock des produits finis. Les lignes de facture
            sont saisies en pieces, sans option de forme stock.
          </div>

          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="text-base font-semibold text-slate-900">
                Lignes de facture
              </div>
              <button
                type="button"
                onClick={addItemRow}
                className="rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                + Ajouter une ligne
              </button>
            </div>

            <div className="space-y-4">
              {form.items.map((item, index) => {
                const variants = packageRows.filter(
                  (row) => Number(row.product_id) === Number(item.product_id)
                );
                const selectedVariantIsMissing = item.package_variant &&
                  !variants.some((row) => packageVariantKey(row) === item.package_variant);
                return (
                <div
                  key={index}
                  className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 p-4 md:grid-cols-4"
                >
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Produit fini
                    </label>
                    <select
                      value={item.product_id}
                      onChange={(e) =>
                        handleItemChange(index, "product_id", e.target.value)
                      }
                      className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                    >
                      <option value="">Selectionner</option>
                      {saleProducts
                        .filter((product) => {
                          const selectedOnOtherLine = form.items.some(
                            (currentItem, currentIndex) =>
                              currentIndex !== index &&
                              Number(currentItem.product_id) === Number(product.id)
                          );

                          return (
                            !selectedOnOtherLine ||
                            Number(item.product_id) === Number(product.id)
                          );
                        })
                        .map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} ({product.sku})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Quantite
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) =>
                        handleItemChange(index, "quantity", e.target.value)
                      }
                      className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                      placeholder="1"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Prix unitaire
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unit_price}
                      onChange={(e) =>
                        handleItemChange(index, "unit_price", e.target.value)
                      }
                      className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500"
                      placeholder="0"
                    />
                  </div>

                  {(variants.length > 0 || item.package_variant) && (
                    <label className="text-sm font-medium text-slate-700">
                      Stock à déduire
                      <select
                        className="mt-2 w-full rounded-2xl border border-slate-300 px-4 py-3"
                        value={item.package_variant}
                        onChange={(event) => handleItemChange(index, "package_variant", event.target.value)}
                      >
                        <option value="">Vrac ou recette du produit</option>
                        {selectedVariantIsMissing && (
                          <option value={item.package_variant}>
                            Paquets de {JSON.parse(item.package_variant).join(" ")}
                          </option>
                        )}
                        {variants.map((row) => (
                          <option key={row.id} value={packageVariantKey(row)}>
                            Paquets de {Number(row.package_size)} {row.package_unit} ({Number(row.quantity)} en stock)
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={addItemRow}
                      className="flex-1 rounded-2xl border border-brand-300 px-4 py-3 text-sm font-semibold text-brand-700"
                    >
                      + Ajouter ligne
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItemRow(index)}
                      className="flex-1 rounded-2xl border border-red-300 px-4 py-3 text-sm font-semibold text-red-700"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
            {packageStock?.warehouseId === warehouseId && packageStock.failed && (
              <p className="mt-3 text-sm text-amber-800">
                Les formats en stock de ce dépôt sont momentanément indisponibles.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="text-sm text-slate-500">Sous-total</div>
              <div className="mt-2 text-xl font-bold text-slate-900">
                {formatMoney(computedPreview.subtotal)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="text-sm text-slate-500">Total</div>
              <div className="mt-2 text-xl font-bold text-slate-900">
                {formatMoney(computedPreview.total)}
              </div>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitLoading}
                className="w-full rounded-2xl bg-brand-600 px-5 py-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {submitLoading
                  ? editingInvoiceId
                    ? "Modification..."
                    : "Creation..."
                  : editingInvoiceId
                    ? "Enregistrer la modification"
                    : "Creer la facture"}
              </button>
            </div>
          </div>
        </form>
      </div>

      {selectedInvoice ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-lg font-semibold text-slate-900">
                Detail facture {selectedInvoice.invoice_number}
              </div>
              <div className="mt-1 text-sm text-slate-500">
                {selectedInvoice.customer_name} • {selectedInvoice.warehouse_name}
                {selectedInvoice.customer_title ? <span className="mt-1 block text-sm text-slate-600">{selectedInvoice.customer_title}</span> : null}
                <label htmlFor="title-existing" className="mt-3 block text-sm font-medium">Titre / point de vente (facultatif)</label>
                <div className="mt-2 flex flex-wrap gap-2"><input id="title-existing" maxLength={160} value={titleDraft} onChange={e=>setTitleDraft(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" /><button disabled={titleSaving} onClick={saveTitle} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">{titleSaving?"Enregistrement…":"Enregistrer le titre"}</button></div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {getAccountingBadge(selectedInvoice)}

              <a
                href={`${pdfBaseUrl}/invoices/${selectedInvoice.id}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="rounded-2xl border border-brand-300 px-4 py-2 text-sm font-semibold text-brand-700"
              >
                Ouvrir le PDF
              </a>

              <button
                onClick={() => handleEditInvoice(selectedInvoice.id)}
                className="rounded-2xl border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-700"
              >
                Modifier
              </button>

              <button
                onClick={() => handleDeleteInvoice(selectedInvoice.id)}
                className="rounded-2xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-700"
              >
                Supprimer
              </button>

              <button
                onClick={() => setSelectedInvoice(null)}
                className="rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Fermer
              </button>
            </div>
          </div>

          {selectedInvoice.accounting_entry_id ? (
            <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              Ecriture comptable liee :{" "}
              <Link
                to={`/journal-entries/${selectedInvoice.accounting_entry_id}`}
                className="font-semibold text-brand-700 hover:underline"
              >
                #{selectedInvoice.accounting_entry_id}
              </Link>
            </div>
          ) : null}

          <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-5">
            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="text-sm text-slate-500">Statut</div>
              <div className="mt-2">
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getStatusBadge(
                    selectedInvoice.status
                  )}`}
                >
                  {selectedInvoice.status}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="text-sm text-slate-500">Total</div>
              <div className="mt-2 text-lg font-bold text-slate-900">
                {formatMoney(selectedInvoice.total_amount)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="text-sm text-slate-500">Paye</div>
              <div className="mt-2 text-lg font-bold text-slate-900">
                {formatMoney(selectedInvoice.paid_amount)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="text-sm text-slate-500">Solde du</div>
              <div className="mt-2 text-lg font-bold text-slate-900">
                {formatMoney(selectedInvoice.balance_due)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="text-sm text-slate-500">Profit brut</div>
              <div className="mt-2 text-lg font-bold text-slate-900">
                {formatMoney(selectedInvoice.gross_profit_amount)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                COGS : {formatMoney(selectedInvoice.total_cogs_amount)}
              </div>
            </div>
          </div>

          <div className="mb-5">
            <input
              value={lineSearch}
              onChange={(e) => setLineSearch(e.target.value)}
              placeholder="Rechercher une ligne de facture..."
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500 md:w-96"
            />
          </div>

          <TableCard
            title="Lignes de facture"
            rows={selectedInvoiceItems}
            emptyText="Aucune ligne"
            columns={[
              { key: "product_name", label: "Produit" },
              { key: "sku", label: "SKU" },
              { key: "product_role", label: "Role" },
              { key: "quantity", label: "Qte" },
              {
                key: "stock_form",
                label: "Variante stock",
                render: (row) => getVariantLabel(row)
              },
              {
                key: "unit_price",
                label: "P.U.",
                render: (row) => formatMoney(row.unit_price)
              },
              {
                key: "line_total",
                label: "Total",
                render: (row) => formatMoney(row.line_total)
              }
            ]}
          />

          <div className="mt-6">
            <TableCard
              title={`Consommation de stock post-facture (${
                selectedInvoice.stock_consumptions?.length || 0
              })`}
              rows={selectedInvoice.stock_consumptions || []}
              emptyText="Aucune consommation calculee : configure la recette de ce produit fini."
              columns={[
                { key: "sold_product_name", label: "Produit facture" },
                { key: "component_product_name", label: "Article consomme" },
                { key: "component_product_sku", label: "SKU" },
                {
                  key: "consumed_quantity",
                  label: "Quantite consommee",
                  render: (row) =>
                    `${Number(row.consumed_quantity || 0)} ${
                      row.consumed_unit || ""
                    }`
                },
                {
                  key: "recipe_quantity",
                  label: "Dose recette",
                  render: (row) =>
                    row.recipe_quantity
                      ? `${Number(row.recipe_quantity)} ${row.recipe_unit || ""}`
                      : "Stock direct"
                },
                {
                  key: "reversed_at",
                  label: "Etat",
                  render: (row) => (row.reversed_at ? "Annulee" : "Comptabilisee")
                }
              ]}
            />
          </div>
        </div>
      ) : null}

      <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="text-lg font-semibold text-slate-900">
            Liste des factures
          </div>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher une facture..."
            className="w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500 md:w-80"
          />
        </div>

        <div className="mt-6">
          {loading ? (
            <div className="rounded-2xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              Chargement des factures...
            </div>
          ) : (
            <TableCard
              title={`Factures (${filteredInvoices.length})`}
              rows={filteredInvoices}
              emptyText="Aucune facture trouvee"
              columns={[
                { key: "invoice_number", label: "Facture" },
                { key: "customer_name", label: "Client", render: (row) => <div>{row.customer_name}{row.customer_title ? <div className="mt-1 text-xs text-slate-500">{row.customer_title}</div> : null}</div> },
                { key: "warehouse_name", label: "Depot" },
                { key: "invoice_date", label: "Date" },
                {
                  key: "status",
                  label: "Statut",
                  render: (row) => (
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getStatusBadge(
                        row.status
                      )}`}
                    >
                      {row.status}
                    </span>
                  )
                },
                {
                  key: "total_amount",
                  label: "Total",
                  render: (row) => formatMoney(row.total_amount)
                },
                {
                  key: "gross_profit_amount",
                  label: "Profit brut",
                  render: (row) => formatMoney(row.gross_profit_amount)
                },
                {
                  key: "accounting_status",
                  label: "Compta",
                  render: (row) => getAccountingBadge(row)
                },
                {
                  key: "actions",
                  label: "Actions",
                  render: (row) => (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleViewInvoice(row.id)}
                        className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700"
                      >
                        Voir
                      </button>
                      <button
                        onClick={() => handleEditInvoice(row.id)}
                        className="rounded-xl border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-700"
                      >
                        Modifier
                      </button>
                      <button
                        onClick={() => handleDeleteInvoice(row.id)}
                        className="rounded-xl border border-red-300 px-3 py-2 text-xs font-semibold text-red-700"
                      >
                        Supprimer
                      </button>
                    </div>
                  )
                }
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
