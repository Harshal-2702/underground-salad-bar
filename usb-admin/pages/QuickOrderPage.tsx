import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_URL } from "../src/config.ts";
import "../src/quick-order.css";

type MenuCategory = {
  id: string;
  name: string;
  subtitle: string;
  note?: string | null;
  pricePerScoop: number;
  pricingMode?: "CATEGORY_SCOOP" | "ITEM_SCOOP" | "FIXED_ITEM";
  selectionMode?: "STANDARD" | "VEGETABLE_MIX" | "HALF_SCOOP_PAIR" | "FIXED_ITEM";
  maxSelections?: number | null;
  items: string[];
  itemPrices?: Record<string, number>;
  itemImages?: Record<string, string>;
};

type DeliveryArea = { name: string; deliveryCharge: number };
type MenuResponse = { categories: MenuCategory[]; deliveryAreas: DeliveryArea[] };
type BuilderItem = { name: string; category: string; scoops: number; veggieSelection?: string[] };
type PlacedOrder = { kotNumber?: string; invoiceNumber?: string; total: number };

type Props = {
  accessToken: string;
  signedInEmail: string;
  onBackToOrders: () => void;
  onOpenMenu: () => void;
  onSignOut: () => Promise<void>;
};

function money(value: number) {
  return "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);
}

function cleanBuilderItems(value: unknown, categories: MenuCategory[]): BuilderItem[] {
  if (!Array.isArray(value)) return [];
  const result: BuilderItem[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    if (typeof item.name !== "string" || typeof item.category !== "string") continue;
    const category = categories.find((entry) => entry.id === item.category);
    if (!category) continue;
    const veggieSelection = Array.isArray(item.veggieSelection)
      ? item.veggieSelection.filter((name): name is string => typeof name === "string" && category.items.includes(name))
      : undefined;
    const isVeggieLine = category.selectionMode === "VEGETABLE_MIX" && item.name === "Veggie Scoop";
    if (isVeggieLine) {
      if (!veggieSelection?.length) continue;
    } else if (!category.items.includes(item.name)) {
      continue;
    }
    const scoops = Number(item.scoops);
    if (!Number.isFinite(scoops) || scoops <= 0 || scoops > 50) continue;
    result.push({
      name: item.name,
      category: category.id,
      scoops,
      ...(isVeggieLine && veggieSelection ? { veggieSelection } : {}),
    });
  }
  return result;
}

export default function QuickOrderPage({
  accessToken: _accessToken,
  signedInEmail,
  onBackToOrders,
  onOpenMenu,
  onSignOut,
}: Props) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const categoriesRef = useRef<MenuCategory[]>([]);
  const builderReadyRef = useRef(false);
  const menuSentRef = useRef(false);
  const pendingLoadRef = useRef<BuilderItem[] | null>(null);

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [deliveryAreas, setDeliveryAreas] = useState<DeliveryArea[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState("");
  const [builderHeight, setBuilderHeight] = useState(920);
  const [builderReady, setBuilderReady] = useState(false);
  const [items, setItems] = useState<BuilderItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [area, setArea] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [placedOrder, setPlacedOrder] = useState<PlacedOrder | null>(null);

  const sendToBuilder = useCallback((message: Record<string, unknown>) => {
    frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
  }, []);

  const sendLiveMenu = useCallback((nextCategories: MenuCategory[]) => {
    if (!builderReadyRef.current || !frameRef.current?.contentWindow || !nextCategories.length) return;
    frameRef.current.contentWindow.postMessage(
      { type: "USB_QUICK_ORDER_MENU", categories: nextCategories },
      window.location.origin,
    );
    menuSentRef.current = true;
    const pending = pendingLoadRef.current;
    if (pending) {
      frameRef.current.contentWindow.postMessage(
        { type: "USB_QUICK_ORDER_LOAD", items: pending },
        window.location.origin,
      );
      pendingLoadRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(API_URL + "/menu", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof payload?.error === "string" ? payload.error : "Unable to load the live menu.");
        return payload as MenuResponse;
      })
      .then((payload) => {
        if (!active) return;
        if (!Array.isArray(payload.categories) || payload.categories.length === 0) {
          throw new Error("The shared menu has no active categories.");
        }
        const nextCategories = payload.categories;
        categoriesRef.current = nextCategories;
        setCategories(nextCategories);
        setDeliveryAreas(Array.isArray(payload.deliveryAreas) ? payload.deliveryAreas : []);
        sendLiveMenu(nextCategories);
      })
      .catch((error) => {
        if (active) setMenuError(error instanceof Error ? error.message : "Unable to load the live menu.");
      })
      .finally(() => { if (active) setMenuLoading(false); });
    return () => { active = false; };
  }, [sendLiveMenu]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as { type?: string; items?: unknown; height?: number } | null;
      if (!data || typeof data !== "object") return;

      if (data.type === "USB_QUICK_ORDER_READY") {
        builderReadyRef.current = true;
        setBuilderReady(true);
        sendLiveMenu(categoriesRef.current);
      } else if (data.type === "USB_QUICK_ORDER_HEIGHT" && Number.isFinite(data.height)) {
        setBuilderHeight(Math.max(680, Math.min(1800, Number(data.height))));
      } else if (data.type === "USB_QUICK_ORDER_PACK") {
        const nextItems = cleanBuilderItems(data.items, categoriesRef.current);
        setItems(nextItems);
        setFormError("");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [sendLiveMenu]);

  const priceFor = useCallback((item: BuilderItem) => {
    const category = categories.find((entry) => entry.id === item.category);
    if (!category) return 0;
    if (category.selectionMode === "VEGETABLE_MIX" || category.pricingMode === "CATEGORY_SCOOP") {
      return Number(category.pricePerScoop || 0);
    }
    return Number(category.itemPrices?.[item.name] ?? 0);
  }, [categories]);

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + priceFor(item) * item.scoops, 0),
    [items, priceFor],
  );
  const selectedArea = deliveryAreas.find((entry) => entry.name === area);
  const deliveryCharge = selectedArea?.deliveryCharge ?? 0;
  const total = subtotal + deliveryCharge;

  const changeScoops = (index: number, direction: 1 | -1) => {
    setItems((current) => current.flatMap((item, itemIndex) => {
      if (itemIndex !== index) return [item];
      const next = item.scoops + direction;
      return next <= 0 ? [] : [{ ...item, scoops: next }];
    }));
    setFormError("");
  };

  const editBuilderSelection = () => {
    pendingLoadRef.current = items;
    if (menuSentRef.current && builderReadyRef.current) {
      sendToBuilder({ type: "USB_QUICK_ORDER_LOAD", items });
      pendingLoadRef.current = null;
    } else {
      sendLiveMenu(categoriesRef.current);
    }
    document.getElementById("kqo-builder")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const startNewBowl = () => {
    setItems([]);
    setFormError("");
    pendingLoadRef.current = null;
    sendToBuilder({ type: "USB_QUICK_ORDER_RESET" });
  };

  const startNewOrder = () => {
    setPlacedOrder(null);
    setItems([]);
    setCustomerName("");
    setPhone("");
    setAddress("");
    setArea("");
    setFormError("");
    pendingLoadRef.current = null;
    sendToBuilder({ type: "USB_QUICK_ORDER_RESET" });
  };

  const placeOrder = async () => {
    setFormError("");
    if (!customerName.trim()) { setFormError("Enter the customer's name."); return; }
    if (!/^[6-9]\d{9}$/.test(phone.trim())) { setFormError("Enter a valid 10-digit mobile number."); return; }
    if (!address.trim()) { setFormError("Enter the delivery address."); return; }
    if (!area) { setFormError("Choose a delivery area."); return; }
    if (!items.length) { setFormError("Build and pack a bowl before sending the order."); return; }

    setIsSubmitting(true);
    try {
      const response = await fetch(API_URL + "/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customerName.trim(),
          phone: phone.trim(),
          address: address.trim(),
          area,
          city: "Pune",
          bowls: [{
            items: items.map((item) => ({
              name: item.name,
              category: item.category,
              scoops: item.scoops,
              ...(item.veggieSelection ? { veggieSelection: item.veggieSelection } : {}),
            })),
          }],
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || payload?.message || "Unable to send this order to the kitchen.");
      const confirmedTotal = Number(payload?.total);
      if (!Number.isFinite(confirmedTotal) || confirmedTotal < 0) {
        throw new Error("The order may have been received, but its confirmation could not be read. Check the Kitchen Orders screen before retrying.");
      }
      setPlacedOrder({
        kotNumber: typeof payload?.kotNumber === "string" ? payload.kotNumber : undefined,
        invoiceNumber: typeof payload?.invoiceNumber === "string" ? payload.invoiceNumber : undefined,
        total: confirmedTotal,
      });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to send this order to the kitchen.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="kqo-shell">
      <header className="kqo-header">
        <div>
          <p className="kqo-eyebrow">UNDERGROUND KITCHEN OS</p>
          <h1>Quick Order</h1>
          <p>Build a bowl for a customer, confirm the order, and send it to the kitchen queue.</p>
        </div>
        <div className="kqo-header-actions">
          <span className="kqo-staff">Signed in as {signedInEmail}</span>
          <button type="button" className="kqo-button kqo-light" onClick={onBackToOrders}>← Kitchen Orders</button>
          <button type="button" className="kqo-button kqo-light" onClick={onOpenMenu}>Menu Manager</button>
          <button type="button" className="kqo-button kqo-quiet" onClick={() => void onSignOut()}>Sign out</button>
        </div>
      </header>

      {placedOrder ? (
        <section className="kqo-success">
          <span className="kqo-success-mark">✓</span>
          <p className="kqo-eyebrow">ORDER SENT TO KITCHEN</p>
          <h2>Quick order confirmed.</h2>
          {placedOrder.kotNumber && <p className="kqo-reference">KOT · {placedOrder.kotNumber}</p>}
          {placedOrder.invoiceNumber && <p className="kqo-reference">Order reference · {placedOrder.invoiceNumber}</p>}
          <div className="kqo-success-total"><span>Confirmed total</span><strong>{money(placedOrder.total)}</strong></div>
          <p>The order is now available on the Kitchen Orders screen.</p>
          <button type="button" className="kqo-button kqo-primary" onClick={startNewOrder}>Start another order</button>
        </section>
      ) : (
        <>
          {menuError && <p className="kqo-error" role="alert">{menuError}</p>}
          <div className="kqo-layout">
            <section className="kqo-builder-card" id="kqo-builder">
              <div className="kqo-section-head">
                <div><span>01 · BUILD THE BOWL</span><h2>Fresh ingredients. Built by you.</h2><p>Use the ingredient stations and dressing-pour animation to build the customer's bowl.</p></div>
                <span className="kqo-live">{menuLoading ? "Loading menu…" : builderReady ? "Live menu connected" : "Loading bowl builder…"}</span>
              </div>
              {menuLoading || menuError ? (
                <div className="kqo-builder-placeholder">{menuError || "Loading the latest bowl builder and menu…"}</div>
              ) : (
                <iframe
                  ref={frameRef}
                  title="Kitchen Quick Order bowl builder"
                  src="/quick-order-reference.html"
                  className="kqo-builder-frame"
                  style={{ height: builderHeight + "px" }}
                  onLoad={() => sendLiveMenu(categoriesRef.current)}
                  allow="clipboard-read; clipboard-write"
                />
              )}
              <div className="kqo-builder-foot"><span>Live menu and item photos are synced from Menu Manager.</span><button type="button" onClick={startNewBowl} disabled={!items.length}>Clear packed bowl</button></div>
            </section>

            <aside className="kqo-side">
              <section className="kqo-card">
                <div className="kqo-card-head"><div><span>02 · BOWL SUMMARY</span><h2>Selected ingredients</h2></div><strong>{items.length}</strong></div>
                {items.length ? (
                  <>
                    <div className="kqo-lines">
                      {items.map((item, index) => {
                        const unit = priceFor(item);
                        const label = item.name === "Veggie Scoop" && item.veggieSelection?.length
                          ? item.veggieSelection.join(", ")
                          : item.name;
                        return (
                          <div className="kqo-line" key={item.category + ":" + item.name}>
                            <div className="kqo-line-copy"><strong>{label}</strong><small>{money(unit)} / scoop</small></div>
                            <div className="kqo-qty">
                              <button type="button" onClick={() => changeScoops(index, -1)} aria-label={"Remove one scoop of " + label}>−</button>
                              <b>{item.scoops}</b>
                              <button type="button" onClick={() => changeScoops(index, 1)} aria-label={"Add one scoop of " + label}>+</button>
                            </div>
                            <strong className="kqo-line-total">{money(unit * item.scoops)}</strong>
                          </div>
                        );
                      })}
                    </div>
                    <div className="kqo-bowl-actions">
                      <button type="button" className="kqo-button kqo-light" onClick={editBuilderSelection}>Edit bowl</button>
                      <button type="button" className="kqo-button kqo-light" onClick={startNewBowl}>Start fresh</button>
                    </div>
                  </>
                ) : (
                  <div className="kqo-empty">No ingredients packed yet. Build the bowl, then press <strong>Pack bowl</strong> in the builder.</div>
                )}
                <div className="kqo-costs">
                  <div><span>Items subtotal</span><strong>{money(subtotal)}</strong></div>
                  <div><span>Delivery charge</span><strong>{area ? (deliveryCharge === 0 ? "FREE" : money(deliveryCharge)) : "Choose area"}</strong></div>
                  <div className="kqo-grand"><span>Estimated total</span><strong>{money(total)}</strong></div>
                </div>
              </section>

              <section className="kqo-card">
                <div className="kqo-card-head"><div><span>03 · CUSTOMER DETAILS</span><h2>Where should we send it?</h2></div></div>
                <div className="kqo-form">
                  <label><span>Customer name *</span><input value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={100} placeholder="Full name"/></label>
                  <label><span>Mobile number *</span><input type="tel" inputMode="numeric" value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} maxLength={10} placeholder="10-digit mobile number"/></label>
                  <label><span>Delivery address *</span><textarea value={address} onChange={(event) => setAddress(event.target.value)} maxLength={500} rows={3} placeholder="Flat, building, street and landmark"/></label>
                  <label><span>Delivery area *</span><select value={area} onChange={(event) => setArea(event.target.value)}><option value="">Choose delivery area</option>{deliveryAreas.map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}</select></label>
                </div>
                {formError && <p className="kqo-error" role="alert">{formError}</p>}
                <button type="button" className="kqo-button kqo-primary kqo-submit" onClick={() => void placeOrder()} disabled={isSubmitting || menuLoading || Boolean(menuError) || !items.length}>
                  {isSubmitting ? "Sending to kitchen…" : "Confirm & send to kitchen"}
                </button>
                <p className="kqo-footnote">Prices are recalculated by the server from the live Menu Manager catalogue. Payment method: Cash on delivery.</p>
              </section>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
