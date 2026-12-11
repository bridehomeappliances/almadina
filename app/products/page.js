"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Modal from "@/components/Modal";

function money(n) {
  return `Rs. ${Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

const EMPTY = { name: "", code: "", price: "", stock: "" };

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null); // { mode: 'add'|'edit', product }
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const addKeyRef = useRef(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/products");
    const data = await res.json();
    setProducts(data.products || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openAdd() {
    setForm(EMPTY);
    setError("");
    // One key per add: a repeated save returns the same product
    // instead of creating a duplicate.
    addKeyRef.current =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `product-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setModal({ mode: "add" });
  }

  function openEdit(p) {
    setForm({
      name: p.name,
      code: p.code || "",
      price: String(p.price),
      stock: p.stock === null ? "" : String(p.stock),
    });
    setError("");
    setModal({ mode: "edit", product: p });
  }

  async function save(e) {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) return setError("Product name is required");
    if (form.price === "" || Number(form.price) < 0) return setError("Enter a valid price");
    setSaving(true);
    try {
      const res = await fetch("/api/products", {
        method: modal.mode === "add" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          id: modal.product?.id,
          client_key: modal.mode === "add" ? addKeyRef.current : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save product");
      setModal(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(p) {
    const res = await fetch(`/api/products?id=${p.id}`, { method: "DELETE" });
    if (res.ok) {
      setConfirmDelete(null);
      await load();
    }
  }

  const q = search.trim().toLowerCase();
  const shown = products.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || (p.code || "").toLowerCase().includes(q)
  );

  function stockBadge(p) {
    if (p.stock === null) return <span className="badge none">Unlimited</span>;
    if (p.stock === 0) return <span className="badge out">Out of stock</span>;
    if (p.stock <= 5) return <span className="badge low">{p.stock} left</span>;
    return <span className="badge">{p.stock} in stock</span>;
  }

  return (
    <>
      <h1>Products</h1>
      <p className="sub">Add your products here — name, price and stock. They appear in POS Billing right away.</p>

      <div className="toolbar">
        <div className="search">
          <input
            type="search"
            placeholder="Search by name or code…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search products"
          />
        </div>
        <button className="btn" onClick={openAdd}>+ Add Product</button>
      </div>

      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        {loading ? (
          <p className="empty">Loading products…</p>
        ) : shown.length === 0 ? (
          <p className="empty">
            {products.length === 0
              ? "No products yet. Click “Add Product” to add your first one."
              : "No product matches your search."}
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Code</th>
                <th className="num">Price</th>
                <th>Stock</th>
                <th className="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.name}</strong></td>
                  <td>{p.code || "—"}</td>
                  <td className="num">{money(p.price)}</td>
                  <td>{stockBadge(p)}</td>
                  <td>
                    <div className="row-actions">
                      <button className="btn secondary small" onClick={() => openEdit(p)}>Edit</button>
                      <button className="btn danger small" onClick={() => setConfirmDelete(p)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <Modal title={modal.mode === "add" ? "Add Product" : "Edit Product"} onClose={() => setModal(null)}>
          <form onSubmit={save}>
            {error && <div className="error" role="alert">{error}</div>}
            <label className="field">
              <span>Product name</span>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Sugar 1kg"
                required
              />
            </label>
            <div className="grid-2">
              <label className="field">
                <span>Price (Rs.)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="0"
                  required
                />
              </label>
              <label className="field">
                <span>Code <small>(optional)</small></span>
                <input
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="e.g. SUG-1"
                />
              </label>
            </div>
            <label className="field">
              <span>Stock quantity <small>(optional — leave blank for unlimited)</small></span>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                placeholder="Blank = unlimited"
              />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setModal(null)}>Cancel</button>
              <button type="submit" className="btn" disabled={saving}>
                {saving ? "Saving…" : modal.mode === "add" ? "Add Product" : "Save Changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="Delete product?" onClose={() => setConfirmDelete(null)}>
          <p>
            Delete <strong>{confirmDelete.name}</strong>? Old bills keep their own copy of the
            name and price, so past invoices will not change.
          </p>
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button className="btn danger" onClick={() => remove(confirmDelete)}>Delete</button>
          </div>
        </Modal>
      )}
    </>
  );
}
