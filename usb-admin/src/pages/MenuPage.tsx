import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { API_URL } from "../config";
import { supabase } from "../lib/supabase";
import "../menu.css";

type MenuItem = {
  id: string; name: string; price: number | null; isOrderable: boolean; tagline: string | null; description: string | null;
  tag: string | null; tagColor: string | null; accentColor: string | null; imageUrl: string | null; isActive: boolean; sortOrder: number;
};
type MenuCategory = {
  id: string; code: string; name: string; subtitle: string; note: string | null;
  pricingMode: "CATEGORY_SCOOP" | "ITEM_SCOOP" | "FIXED_ITEM";
  selectionMode: "STANDARD" | "VEGETABLE_MIX" | "HALF_SCOOP_PAIR" | "FIXED_ITEM";
  pricePerScoop: number | null; maxSelections: number | null; isActive: boolean; sortOrder: number; items: MenuItem[];
};
type DeliveryArea = { id: string; name: string; deliveryCharge: number; isActive: boolean; sortOrder: number };
type Catalog = { categories: MenuCategory[]; deliveryAreas: DeliveryArea[] };
type Props = { accessToken: string; signedInEmail: string; onBackToOrders: () => void; onSignOut: () => Promise<void> };

const EMPTY_ITEM = { name: "", price: "", tagline: "", description: "", tag: "", imageUrl: "", isActive: true, sortOrder: "0" };
const EMPTY_CATEGORY = { code: "", name: "", subtitle: "", note: "", pricingMode: "CATEGORY_SCOOP", selectionMode: "STANDARD", pricePerScoop: "", maxSelections: "", isActive: true, sortOrder: "0" };
const EMPTY_AREA = { name: "", deliveryCharge: "0", isActive: true, sortOrder: "0" };
const money = (value: number | null | undefined) => value === null || value === undefined ? "—" : "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);

export default function MenuPage({ accessToken, signedInEmail, onBackToOrders, onSignOut }: Props) {
  const [catalog, setCatalog] = useState<Catalog>({ categories: [], deliveryAreas: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY);
  const [categoryEditingId, setCategoryEditingId] = useState<string | null>(null);
  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [itemEditingId, setItemEditingId] = useState<string | null>(null);
  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [itemImageFile, setItemImageFile] = useState<File | null>(null);
  const [itemImagePreview, setItemImagePreview] = useState("");
  const [areaForm, setAreaForm] = useState(EMPTY_AREA);
  const [areaEditingId, setAreaEditingId] = useState<string | null>(null);
  const [areaFormOpen, setAreaFormOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(API_URL + path, {
      ...init,
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof payload?.error === "string" ? payload.error : "Unable to save this menu change.");
    return payload;
  }, [accessToken]);

  const loadCatalog = useCallback(async (keepSelected = true) => {
    setLoading(true); setError("");
    try {
      const data = await request("/menu-admin");
      const next = data as Catalog;
      setCatalog(next);
      setSelectedCategoryId((current) => keepSelected && next.categories.some((category) => category.id === current)
        ? current : (next.categories[0]?.id ?? ""));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load the menu catalogue.");
    } finally { setLoading(false); }
  }, [request]);

  useEffect(() => { void loadCatalog(false); }, [loadCatalog]);
  useEffect(() => () => { if (itemImagePreview.startsWith("blob:")) URL.revokeObjectURL(itemImagePreview); }, [itemImagePreview]);

  const selectedCategory = catalog.categories.find((category) => category.id === selectedCategoryId) ?? null;
  const visibleCategories = catalog.categories.filter((category) => showInactive || category.isActive);
  const allItems = catalog.categories.flatMap((category) => category.items.map((item) => ({ ...item, category })));
  const visibleItems = useMemo(() => allItems.filter(({ category, name, isActive }) =>
    (showInactive || (category.isActive && isActive)) &&
    (category.id === selectedCategoryId) &&
    (!search.trim() || name.toLowerCase().includes(search.trim().toLowerCase()))
  ), [catalog, selectedCategoryId, search, showInactive]);

  const mutate = async (path: string, method: "POST" | "PATCH", body: unknown, success: string) => {
    setSaving(true); setError(""); setNotice("");
    try {
      await request(path, { method, body: JSON.stringify(body) });
      await loadCatalog();
      setNotice(success);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save this change.");
      return false;
    } finally { setSaving(false); }
  };

  const openNewCategory = () => {
    setCategoryEditingId(null); setCategoryForm(EMPTY_CATEGORY); setCategoryFormOpen(true);
  };
  const editCategory = (category: MenuCategory) => {
    setCategoryEditingId(category.id);
    setCategoryForm({
      code: category.code, name: category.name, subtitle: category.subtitle, note: category.note ?? "",
      pricingMode: category.pricingMode, selectionMode: category.selectionMode,
      pricePerScoop: category.pricePerScoop === null ? "" : String(category.pricePerScoop),
      maxSelections: category.maxSelections === null ? "" : String(category.maxSelections),
      isActive: category.isActive, sortOrder: String(category.sortOrder),
    });
    setCategoryFormOpen(true);
  };
  const submitCategory = async (event: FormEvent) => {
    event.preventDefault();
    const payload = {
      ...categoryForm,
      pricePerScoop: categoryForm.pricePerScoop === "" ? null : Number(categoryForm.pricePerScoop),
      maxSelections: categoryForm.maxSelections === "" ? null : Number(categoryForm.maxSelections),
      sortOrder: Number(categoryForm.sortOrder),
    };
    if (categoryEditingId) {
      const ok = await mutate("/menu-admin/categories/" + categoryEditingId, "PATCH", payload, "Category saved. Customer menus will use the updated category.");
      if (ok) setCategoryFormOpen(false);
    } else {
      const ok = await mutate("/menu-admin/categories", "POST", payload, "Category created.");
      if (ok) setCategoryFormOpen(false);
    }
  };

  const openNewItem = () => {
    if (!selectedCategory) return;
    setItemEditingId(null); setItemForm(EMPTY_ITEM); setItemImageFile(null); setItemImagePreview(""); setItemFormOpen(true);
  };
  const editItem = (item: MenuItem) => {
    setItemEditingId(item.id);
    setItemForm({
      name: item.name, price: item.price === null ? "" : String(item.price), tagline: item.tagline ?? "",
      description: item.description ?? "", tag: item.tag ?? "", imageUrl: item.imageUrl ?? "", isActive: item.isActive, sortOrder: String(item.sortOrder),
    });
    setItemImageFile(null); setItemImagePreview(item.imageUrl ?? "");
    setItemFormOpen(true);
  };
  const submitItem = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCategory) return;

    let imageUrl: string | null = itemForm.imageUrl || null;
    if (itemImageFile) {
      if (!supabase) { setError("Photo upload is not configured on this Kitchen OS deployment."); return; }
      setSaving(true); setError(""); setNotice("");
      try {
        const extension = itemImageFile.type === "image/png" ? "png" : itemImageFile.type === "image/webp" ? "webp" : "jpg";
        const storagePath = "menu-items/" + (itemEditingId || ("new-" + crypto.randomUUID())) + "/" + crypto.randomUUID() + "." + extension;
        const { error: uploadError } = await supabase.storage.from("menu-images").upload(storagePath, itemImageFile, {
          cacheControl: "31536000", contentType: itemImageFile.type, upsert: false,
        });
        if (uploadError) throw uploadError;
        imageUrl = supabase.storage.from("menu-images").getPublicUrl(storagePath).data.publicUrl;
      } catch (caught) {
        setError(caught instanceof Error ? "Photo upload failed: " + caught.message : "Photo upload failed. Please try again.");
        setSaving(false);
        return;
      } finally { setSaving(false); }
    }

    const payload = { ...itemForm, imageUrl, price: itemForm.price === "" ? null : Number(itemForm.price), sortOrder: Number(itemForm.sortOrder) };
    const path = itemEditingId ? "/menu-admin/items/" + itemEditingId : "/menu-admin/categories/" + selectedCategory.id + "/items";
    const ok = await mutate(path, itemEditingId ? "PATCH" : "POST", payload, "Menu item saved. Its photo is now shared with Quick Order.");
    if (ok) { setItemFormOpen(false); setItemImageFile(null); setItemImagePreview(""); }
  };

  const toggleItem = async (item: MenuItem) => {
    await mutate("/menu-admin/items/" + item.id, "PATCH", { isActive: !item.isActive },
      item.isActive ? "Item hidden from customer ordering." : "Item available for customer ordering.");
  };
  const toggleCategory = async (category: MenuCategory) => {
    await mutate("/menu-admin/categories/" + category.id, "PATCH", { isActive: !category.isActive },
      category.isActive ? "Category hidden from customer ordering." : "Category available for customer ordering.");
  };
  const toggleArea = async (area: DeliveryArea) => {
    await mutate("/menu-admin/delivery-areas/" + area.id, "PATCH", { isActive: !area.isActive },
      area.isActive ? "Delivery area hidden from customer ordering." : "Delivery area available for customer ordering.");
  };

  const editArea = (area: DeliveryArea) => {
    setAreaEditingId(area.id);
    setAreaForm({ name: area.name, deliveryCharge: String(area.deliveryCharge), isActive: area.isActive, sortOrder: String(area.sortOrder) });
    setAreaFormOpen(true);
  };
  const submitArea = async (event: FormEvent) => {
    event.preventDefault();
    const payload = { ...areaForm, deliveryCharge: Number(areaForm.deliveryCharge), sortOrder: Number(areaForm.sortOrder) };
    const path = areaEditingId ? "/menu-admin/delivery-areas/" + areaEditingId : "/menu-admin/delivery-areas";
    const ok = await mutate(path, areaEditingId ? "PATCH" : "POST", payload, "Delivery option saved.");
    if (ok) setAreaFormOpen(false);
  };

  return (
    <main className="menu-shell">
      <header className="menu-header">
        <div className="menu-brand"><span className="menu-mark">USB</span><div><strong>UNDERGROUND KITCHEN OS</strong><small>Signed in as {signedInEmail}</small></div></div>
        <div className="menu-header-actions">
          <button className="menu-button menu-button-light" onClick={onBackToOrders}>← Kitchen Orders</button>
          <button className="menu-button menu-button-light" onClick={() => void onSignOut()}>Sign out</button>
        </div>
      </header>

      <section className="menu-intro">
        <div><span className="menu-eyebrow">ONE SOURCE OF TRUTH</span><h1>Menu Manager</h1><p>Manage the customer menu from here. Changes flow to the main website, Quick Order and NC entry.</p></div>
        <button className="menu-button menu-button-primary" onClick={openNewCategory}>＋ New category</button>
      </section>

      {error && <div className="menu-alert menu-alert-error" role="alert">{error}</div>}
      {notice && <div className="menu-alert menu-alert-success" role="status">{notice}</div>}
      {loading ? <div className="menu-loading">Loading your live menu…</div> : (
        <>
          <section className="menu-stats">
            <div><span>Categories</span><strong>{catalog.categories.filter((category) => category.isActive).length}</strong></div>
            <div><span>Available items</span><strong>{catalog.categories.reduce((sum, category) => sum + category.items.filter((item) => item.isActive && category.isActive).length, 0)}</strong></div>
            <div><span>Delivery areas</span><strong>{catalog.deliveryAreas.filter((area) => area.isActive).length}</strong></div>
          </section>

          <div className="menu-workspace">
            <section className="menu-category-panel">
              <div className="menu-panel-heading"><div><h2>Categories</h2><p>Choose a group to manage its items.</p></div><label className="menu-inactive-check"><input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)}/> Show hidden</label></div>
              <div className="menu-category-list">
                {visibleCategories.map((category) => (
                  <div key={category.id} className={"menu-category-row " + (selectedCategoryId === category.id ? "selected" : "")}>
                    <button className="menu-category-select" onClick={() => setSelectedCategoryId(category.id)}>
                      {category.items.find((item) => item.isActive && item.imageUrl)?.imageUrl ? (
                        <img className="menu-category-thumb" src={category.items.find((item) => item.isActive && item.imageUrl)?.imageUrl ?? ""} alt="" />
                      ) : <span className="menu-category-thumb menu-category-thumb-empty">{category.name.slice(0,1)}</span>}
                      <span><strong>{category.name}</strong><small>{category.items.filter((item) => item.isActive).length} active items · {category.pricingMode === "ITEM_SCOOP" ? "Individual prices" : category.pricingMode === "FIXED_ITEM" ? "Fixed price" : money(category.pricePerScoop) + " / scoop"}</small></span>
                      <span className={"menu-status " + (category.isActive ? "active" : "")}>{category.isActive ? "Live" : "Hidden"}</span>
                    </button>
                    <button className="menu-icon-button" onClick={() => editCategory(category)} aria-label={"Edit " + category.name}>✎</button>
                    <button className="menu-icon-button" onClick={() => void toggleCategory(category)} aria-label={category.isActive ? "Hide category" : "Show category"}>{category.isActive ? "◉" : "○"}</button>
                  </div>
                ))}
              </div>
              <div className="menu-panel-footnote">Stock ingredients remain in the separate Ingredients section. This area controls what customers can order and what it costs.</div>
            </section>

            <section className="menu-items-panel">
              <div className="menu-panel-heading menu-items-heading">
                <div><span className="menu-eyebrow">CUSTOMER CATALOGUE</span><h2>{selectedCategory?.name ?? "Choose a category"}</h2><p>{selectedCategory?.subtitle || "Manage customer-facing choices and prices."}</p></div>
                {selectedCategory && <button className="menu-button menu-button-primary" onClick={openNewItem}>＋ Add item</button>}
              </div>
              {selectedCategory && (
                <>
                  <div className="menu-price-rule">
                    <div><span>Pricing rule</span><strong>{selectedCategory.pricingMode === "ITEM_SCOOP" ? "Each item has its own scoop price" : selectedCategory.pricingMode === "FIXED_ITEM" ? "Each item has a fixed price" : "One price for every scoop in this category"}</strong></div>
                    <div>{selectedCategory.pricingMode === "CATEGORY_SCOOP" ? money(selectedCategory.pricePerScoop) + " / scoop" : selectedCategory.pricingMode === "FIXED_ITEM" ? "Fixed price per item" : "Item-specific"}</div>
                    <button className="menu-text-action" onClick={() => editCategory(selectedCategory)}>Edit rule</button>
                  </div>
                  <label className="menu-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this category"/></label>
                  <div className="menu-table-head"><span>Menu item</span><span>Price</span><span>Status</span><span>Actions</span></div>
                  {visibleItems.map(({ category: _category, ...item }) => (
                    <div className="menu-item-row" key={item.id}>
                      <div className="menu-item-name">
                        {item.imageUrl ? <img className="menu-item-thumb" src={item.imageUrl} alt="" /> : <span className="menu-item-thumb menu-item-thumb-empty">{item.name.slice(0,1)}</span>}
                        <div className="menu-item-copy"><strong>{item.name}</strong>{item.description && <small>{item.description}</small>}</div>
                      </div>
                      <div className="menu-item-price">{selectedCategory.pricingMode === "CATEGORY_SCOOP" ? money(selectedCategory.pricePerScoop) + " / scoop" : item.price !== null ? money(item.price) + (selectedCategory.pricingMode === "FIXED_ITEM" ? "" : " / scoop") : "Set price"}</div>
                      <span className={"menu-status " + (item.isOrderable ? "active" : "")}>{!item.isActive ? "Hidden" : item.isOrderable ? "Available" : "Needs price"}</span>
                      <div className="menu-row-actions"><button className="menu-text-action" onClick={() => editItem(item)}>Edit</button><button className="menu-text-action" onClick={() => void toggleItem(item)}>{item.isActive ? "Hide" : "Show"}</button></div>
                    </div>
                  ))}
                  {visibleItems.length === 0 && <div className="menu-empty">No items found in this category.</div>}
                  {selectedCategory.pricingMode !== "CATEGORY_SCOOP" && selectedCategory.items.some((item) => item.isActive && item.price === null) && (
                    <div className="menu-price-warning">Some active items still need an individual price. Those selections will be blocked at checkout until their prices are entered.</div>
                  )}
                </>
              )}
            </section>
          </div>

          <section className="menu-delivery-panel">
            <div className="menu-panel-heading"><div><h2>Delivery areas</h2><p>Customer delivery charges, shared across both ordering pages.</p></div><button className="menu-button menu-button-secondary" onClick={() => { setAreaEditingId(null); setAreaForm(EMPTY_AREA); setAreaFormOpen(true); }}>＋ Add area</button></div>
            <div className="menu-delivery-grid">
              {catalog.deliveryAreas.filter((area) => showInactive || area.isActive).map((area) => (
                <div className="menu-delivery-row" key={area.id}><span><strong>{area.name}</strong><small className={"menu-status " + (area.isActive ? "active" : "")}>{area.isActive ? "Live" : "Hidden"}</small></span><b>{money(area.deliveryCharge)}</b><div className="menu-row-actions"><button className="menu-text-action" onClick={() => editArea(area)}>Edit</button><button className="menu-text-action" onClick={() => void toggleArea(area)}>{area.isActive ? "Hide" : "Show"}</button></div></div>
              ))}
            </div>
          </section>
        </>
      )}

      {categoryFormOpen && <div className="menu-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setCategoryFormOpen(false); }}>
        <form className="menu-modal" onSubmit={(event) => void submitCategory(event)}>
          <div className="menu-modal-heading"><div><span className="menu-eyebrow">MENU STRUCTURE</span><h2>{categoryEditingId ? "Edit category" : "New category"}</h2></div><button type="button" className="menu-icon-button" onClick={() => setCategoryFormOpen(false)}>×</button></div>
          <div className="menu-form-grid">
            {!categoryEditingId && <label>Category code<input required maxLength={40} value={categoryForm.code} onChange={(event) => setCategoryForm({...categoryForm,code:event.target.value.toLowerCase().replace(/[^a-z0-9-]/g,"-")})} placeholder="e.g. add-ons"/></label>}
            <label>Customer-facing name<input required maxLength={100} value={categoryForm.name} onChange={(event) => setCategoryForm({...categoryForm,name:event.target.value})}/></label>
            <label>Subtitle<input maxLength={180} value={categoryForm.subtitle} onChange={(event) => setCategoryForm({...categoryForm,subtitle:event.target.value})}/></label>
            <label>Pricing method<select value={categoryForm.pricingMode} onChange={(event) => setCategoryForm({...categoryForm,pricingMode:event.target.value})}><option value="CATEGORY_SCOOP">Same price per scoop</option><option value="ITEM_SCOOP" disabled={categoryForm.selectionMode === "VEGETABLE_MIX"}>Each menu item has its own scoop price</option><option value="FIXED_ITEM" disabled={categoryForm.selectionMode === "VEGETABLE_MIX"}>Fixed price per item</option></select></label>
            {categoryForm.pricingMode === "CATEGORY_SCOOP" && <label>Price per scoop (₹)<input required type="number" min="0" step="0.01" value={categoryForm.pricePerScoop} onChange={(event) => setCategoryForm({...categoryForm,pricePerScoop:event.target.value})}/></label>}
            <label>Selection behavior<select value={categoryForm.selectionMode} onChange={(event) => setCategoryForm({...categoryForm,selectionMode:event.target.value,...(event.target.value === "VEGETABLE_MIX" ? {pricingMode:"CATEGORY_SCOOP"} : {})})}><option value="STANDARD">Standard item selection</option><option value="VEGETABLE_MIX">Vegetable mix scoop</option><option value="HALF_SCOOP_PAIR">Half-scoop pair (beans)</option><option value="FIXED_ITEM">Fixed item selection</option></select></label>
            <label>Maximum choices (optional)<input type="number" min="1" step="1" value={categoryForm.maxSelections} onChange={(event) => setCategoryForm({...categoryForm,maxSelections:event.target.value})} placeholder="No limit"/></label>
            <label>Display order<input type="number" step="1" value={categoryForm.sortOrder} onChange={(event) => setCategoryForm({...categoryForm,sortOrder:event.target.value})}/></label>
            <label className="menu-check-field"><input type="checkbox" checked={categoryForm.isActive} onChange={(event) => setCategoryForm({...categoryForm,isActive:event.target.checked})}/> Available to customers</label>
            <label className="menu-span-2">Menu note<input maxLength={255} value={categoryForm.note} onChange={(event) => setCategoryForm({...categoryForm,note:event.target.value})}/></label>
          </div>
          <p className="menu-form-hint">Changing a category's name does not rename its internal code, so existing order rules remain linked.</p>
          <div className="menu-modal-actions"><button type="button" className="menu-button menu-button-light" onClick={() => setCategoryFormOpen(false)}>Cancel</button><button className="menu-button menu-button-primary" disabled={saving}>{saving ? "Saving…" : "Save category"}</button></div>
        </form>
      </div>}

      {itemFormOpen && selectedCategory && <div className="menu-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setItemFormOpen(false); }}>
        <form className="menu-modal" onSubmit={(event) => void submitItem(event)}>
          <div className="menu-modal-heading"><div><span className="menu-eyebrow">{selectedCategory.name.toUpperCase()}</span><h2>{itemEditingId ? "Edit menu item" : "Add menu item"}</h2></div><button type="button" className="menu-icon-button" onClick={() => setItemFormOpen(false)}>×</button></div>
          <div className="menu-form-grid">
            <label>Item name<input required maxLength={120} value={itemForm.name} onChange={(event) => setItemForm({...itemForm,name:event.target.value})}/></label>
            <label>{selectedCategory.pricingMode === "FIXED_ITEM" ? "Fixed price (₹)" : "Price per scoop (₹)"}<input type="number" min="0" step="0.01" disabled={selectedCategory.pricingMode === "CATEGORY_SCOOP"} required={selectedCategory.pricingMode !== "CATEGORY_SCOOP"} value={itemForm.price} onChange={(event) => setItemForm({...itemForm,price:event.target.value})} placeholder={selectedCategory.pricingMode === "CATEGORY_SCOOP" ? "Set on the category" : "Required for this item"}/></label>
            <label>Short tagline<input maxLength={180} value={itemForm.tagline} onChange={(event) => setItemForm({...itemForm,tagline:event.target.value})}/></label>
            <label>Display order<input type="number" step="1" value={itemForm.sortOrder} onChange={(event) => setItemForm({...itemForm,sortOrder:event.target.value})}/></label>
            <label className="menu-span-2">Description<textarea rows={3} maxLength={10000} value={itemForm.description} onChange={(event) => setItemForm({...itemForm,description:event.target.value})}/></label>
            <label>Customer badge<input maxLength={60} value={itemForm.tag} onChange={(event) => setItemForm({...itemForm,tag:event.target.value})} placeholder="e.g. Best Seller"/></label>
            <div className="menu-photo-field menu-span-2">
              <span className="menu-photo-label">Menu photo</span>
              <div className="menu-photo-control">
                {itemImagePreview ? <img src={itemImagePreview} alt="Menu item preview"/> : <div className="menu-photo-empty">No photo added</div>}
                <div className="menu-photo-actions">
                  <label className="menu-button menu-button-secondary">{itemImageFile ? "Choose another photo" : itemImagePreview ? "Replace photo" : "Upload photo"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (!file) return; if (!["image/jpeg","image/png","image/webp"].includes(file.type)) { setError("Please choose a JPG, PNG or WebP image."); return; } if (file.size > 5 * 1024 * 1024) { setError("Please choose a photo smaller than 5 MB."); return; } setError(""); setItemImageFile(file); setItemImagePreview(URL.createObjectURL(file)); }}/></label>
                  {itemImagePreview && <button type="button" className="menu-text-action" disabled={saving} onClick={() => { setItemImageFile(null); setItemImagePreview(""); setItemForm({...itemForm,imageUrl:""}); }}>Remove photo</button>}
                </div>
                <small>JPG, PNG or WebP · up to 5 MB. The same photo appears in customer Quick Order.</small>
              </div>
            </div>
            <label className="menu-check-field"><input type="checkbox" checked={itemForm.isActive} onChange={(event) => setItemForm({...itemForm,isActive:event.target.checked})}/> Available to customers</label>
          </div>
          <p className="menu-form-hint">{selectedCategory.pricingMode === "CATEGORY_SCOOP" ? "This category has one shared scoop price. Change it using Edit rule." : "Enter an explicit item price before saving."}</p>
          <div className="menu-modal-actions"><button type="button" className="menu-button menu-button-light" onClick={() => setItemFormOpen(false)}>Cancel</button><button className="menu-button menu-button-primary" disabled={saving}>{saving ? "Saving…" : "Save item"}</button></div>
        </form>
      </div>}

      {areaFormOpen && <div className="menu-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setAreaFormOpen(false); }}>
        <form className="menu-modal menu-modal-small" onSubmit={(event) => void submitArea(event)}>
          <div className="menu-modal-heading"><div><span className="menu-eyebrow">DELIVERY OPTIONS</span><h2>{areaEditingId ? "Edit delivery area" : "Add delivery area"}</h2></div><button type="button" className="menu-icon-button" onClick={() => setAreaFormOpen(false)}>×</button></div>
          <div className="menu-form-grid"><label>Area name<input required maxLength={100} value={areaForm.name} onChange={(event) => setAreaForm({...areaForm,name:event.target.value})}/></label><label>Delivery charge (₹)<input required type="number" min="0" step="0.01" value={areaForm.deliveryCharge} onChange={(event) => setAreaForm({...areaForm,deliveryCharge:event.target.value})}/></label><label>Display order<input type="number" step="1" value={areaForm.sortOrder} onChange={(event) => setAreaForm({...areaForm,sortOrder:event.target.value})}/></label><label className="menu-check-field"><input type="checkbox" checked={areaForm.isActive} onChange={(event) => setAreaForm({...areaForm,isActive:event.target.checked})}/> Available for delivery</label></div>
          <div className="menu-modal-actions"><button type="button" className="menu-button menu-button-light" onClick={() => setAreaFormOpen(false)}>Cancel</button><button className="menu-button menu-button-primary" disabled={saving}>{saving ? "Saving…" : "Save area"}</button></div>
        </form>
      </div>}
    </main>
  );
}
