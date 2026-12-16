import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, CheckCircle2, Plus, Trash2, X } from "lucide-react";
import { API_URL } from "../config";
import { trackMetaEvent } from "../../lib/metaPixel";
import { trackGoogleEcommerceEvent } from "../../lib/googleTagManager";
import type { Bowl, BowlItem } from "./BowlBuilder";
import "./QuickOrderPage.css";

type CategoryDefinition = {
  id: string;
  name: string;
  subtitle: string;
  pricePerScoop: number;
  pricingMode?: "CATEGORY_SCOOP" | "ITEM_SCOOP" | "FIXED_ITEM";
  selectionMode?: "STANDARD" | "VEGETABLE_MIX" | "HALF_SCOOP_PAIR" | "FIXED_ITEM";
  itemPrices?: Record<string, number>;
  itemImages?: Record<string, string>;
  maxSelections?: number | null;
  items: readonly string[];
  note?: string | null;
};

type SignatureBowl = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  price: number;
  tag: string;
  tagColor: string;
  accentColor: string;
};

type BuilderPackedItem = { name: string; category: string; scoops: number; veggieSelection?: string[] };

type CustomerForm = {
  firstName: string;
  lastName: string;
  phone: string;
  address: string;
  area: string;
  city: "Pune";
};

const INITIAL_FORM: CustomerForm = {
  firstName: "",
  lastName: "",
  phone: "",
  address: "",
  area: "",
  city: "Pune",
};

function makeId(prefix: string): string {
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
}

function priceOf(items: BowlItem[]): number {
  return Math.round(items.reduce((sum, item) => sum + item.price * item.scoops, 0) * 100) / 100;
}

function formatMoney(value: number): string {
  return "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);
}

function QuickOrderField({
  label, value, onChange, placeholder, type = "text", maxLength, error, autoComplete,
}: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string;
  type?: string; maxLength?: number; error?: string; autoComplete?: string;
}) {
  return (
    <label className="qo-field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
      />
      {error && <small className="qo-field-error">{error}</small>}
    </label>
  );
}

export function QuickOrderPage() {
  const [form, setForm] = useState<CustomerForm>(INITIAL_FORM);
  const [categories, setCategories] = useState<readonly CategoryDefinition[]>([]);
  const [deliveryAreas, setDeliveryAreas] = useState<Array<{name:string;deliveryCharge:number}>>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState("");
  const [draftItems, setDraftItems] = useState<BowlItem[]>([]);
  const [selectedVeggies, setSelectedVeggies] = useState<string[]>([]);
  const [veggieScoops, setVeggieScoops] = useState(0);
  const [bowls, setBowls] = useState<Bowl[]>([]);
  const [editingBowlId, setEditingBowlId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<{ total: number; kotNumber?: string; invoiceNumber?: string } | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const builderFrame = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (!isCheckoutOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsCheckoutOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCheckoutOpen]);


  useEffect(() => {
    const originalTitle = document.title;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const originalDescription = description?.content;
    const originalCanonical = canonical?.href;
    document.title = "Quick Order | Underground Salad Bar";
    if (description) description.content = "Build your favourite bowl and order directly from Underground Salad Bar in Pune. Fresh, custom bowls made your way.";
    if (canonical) canonical.href = window.location.origin + "/quick-order";
    return () => {
      document.title = originalTitle;
      if (description && originalDescription) description.content = originalDescription;
      if (canonical && originalCanonical) canonical.href = originalCanonical;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const menuUrl = window.location.hostname.endsWith(".vercel.app")
      ? "/api/preview-menu"
      : API_URL + "/menu";
    fetch(menuUrl)
      .then(async (response) => { if (!response.ok) throw new Error("Menu unavailable"); return response.json(); })
      .then((catalogue) => {
        if (!active) return;
        if (Array.isArray(catalogue.categories) && catalogue.categories.length) setCategories(catalogue.categories);
        if (Array.isArray(catalogue.deliveryAreas) && catalogue.deliveryAreas.length) setDeliveryAreas(catalogue.deliveryAreas);
        if (!Array.isArray(catalogue.categories) || !catalogue.categories.length) setMenuError("The shared menu has no active categories.");
      })
      .catch(() => { if (active) setMenuError("Unable to load the current menu. Please refresh and try again."); })
      .finally(() => { if (active) setMenuLoading(false); });
    return () => { active = false; };
  }, []);

  const selectedArea = deliveryAreas.find((area) => area.name === form.area);
  const deliveryCharge = selectedArea?.deliveryCharge ?? 0;
  const bowlSubtotal = bowls.reduce((sum, bowl) => sum + bowl.total, 0);
  const estimatedTotal = bowlSubtotal + deliveryCharge;
  const veggieCategory = categories.find((category) => category.selectionMode === "VEGETABLE_MIX");
  const veggieCategoryId = veggieCategory?.id ?? "veggies";
  const unitPriceFor = (categoryId: string, itemName: string) => {
    const category = categories.find((entry) => entry.id === categoryId);
    if (!category) return 0;
    if (category.selectionMode === "VEGETABLE_MIX" || category.pricingMode === "CATEGORY_SCOOP") {
      return category.pricePerScoop ?? 0;
    }
    return category.itemPrices?.[itemName] ?? 0;
  };

  const draftBowlItems = useMemo(() => {
    const items = [...draftItems];
    if (selectedVeggies.length > 0 && veggieScoops > 0) {
      items.push({
        id: "quick-order-veggie-draft",
        name: "Veggie Scoop",
        category: veggieCategoryId,
        price: unitPriceFor(veggieCategoryId, "Veggie Scoop"),
        scoops: veggieScoops,
        veggieSelection: selectedVeggies,
      });
    }
    return items;
  }, [categories, draftItems, selectedVeggies, veggieScoops, veggieCategoryId]);
  const draftTotal = priceOf(draftBowlItems);

  const lastMenuSignature = useRef("");
  const builderReady = useRef(false);
  const sendBuilderMessage = (message: Record<string, unknown>) => {
    builderFrame.current?.contentWindow?.postMessage(message, window.location.origin);
  };
  const sendMenuToBuilder = () => {
    const frame = builderFrame.current;
    if (!builderReady.current || !frame?.contentWindow || categories.length === 0) return;
    const signature = JSON.stringify(categories);
    if (signature === lastMenuSignature.current) return;
    lastMenuSignature.current = signature;
    frame.contentWindow.postMessage({ type: "USB_QUICK_ORDER_MENU", categories }, window.location.origin);
  };
  const createPackedBowl = (rawItems: BuilderPackedItem[], bowlId = makeId("bowl")): Bowl | null => {
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 30) return null;
    const items: BowlItem[] = [];
    for (const raw of rawItems) {
      if (!raw || typeof raw.name !== "string" || typeof raw.category !== "string" || !Number.isFinite(raw.scoops) || raw.scoops <= 0 || raw.scoops > 50) return null;
      const category = categories.find((entry) => entry.id === raw.category);
      if (!category) return null;
      const isVeggieMix = category.selectionMode === "VEGETABLE_MIX";
      if (isVeggieMix) {
        if (raw.name !== "Veggie Scoop" || !Array.isArray(raw.veggieSelection) || raw.veggieSelection.length === 0 || raw.veggieSelection.some((name) => !category.items.includes(name))) return null;
      } else if (!category.items.includes(raw.name) || raw.veggieSelection !== undefined) {
        return null;
      }
      if (category.selectionMode === "HALF_SCOOP_PAIR" ? !Number.isInteger(raw.scoops * 2) : !Number.isInteger(raw.scoops)) return null;
      const price = unitPriceFor(category.id, raw.name);
      items.push({
        id: makeId("item"), name: raw.name, category: category.id, price, scoops: raw.scoops,
        ...(isVeggieMix ? { veggieSelection: raw.veggieSelection } : {}),
      });
    }
    const proteinItems = items.filter((item) => item.category === "protein");
    const dressingItems = items.filter((item) => item.category === "dressing");
    const proteinScoops = proteinItems.reduce((sum, item) => sum + item.scoops, 0);
    if (proteinItems.length > 2 || proteinScoops > 2 ||
        dressingItems.some((item) => item.scoops !== 1)) return null;

    for (const category of categories) {
      const selected = items.filter((item) => item.category === category.id);
      if (category.maxSelections != null && selected.length > category.maxSelections) return null;
      if (category.selectionMode === "HALF_SCOOP_PAIR" && category.id === "base") {
        const quantities = selected.map((item) => item.scoops);
        const validSingleBase = selected.length === 0 ||
          (selected.length === 1 && (quantities[0] === 1 || quantities[0] === 2));
        const validTwoBases = selected.length === 2 &&
          quantities.every((quantity) => quantity === 0.5 || quantity === 1.5) &&
          quantities.reduce((sum, quantity) => sum + quantity, 0) <= 2;
        if (!validSingleBase && !validTwoBases) return null;
      } else if (category.selectionMode === "HALF_SCOOP_PAIR") {
        const validPair = selected.length <= 2 &&
          (selected.length === 0 ||
            (selected.length === 1 && selected[0].scoops === 1) ||
            (selected.length === 2 && selected.every((item) => item.scoops === 0.5)));
        if (!validPair) return null;
      }
    }
    return { id: bowlId, items, total: priceOf(items) };
  };

  useEffect(() => {
    sendMenuToBuilder();
  }, [categories]);

  useEffect(() => {
    const handleBuilderMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== builderFrame.current?.contentWindow) return;
      const data = event.data as { type?: string; height?: number; items?: BuilderPackedItem[] } | null;
      if (!data) return;
      if (data.type === "USB_QUICK_ORDER_READY") {
        builderReady.current = true;
        sendMenuToBuilder();
        return;
      }
      if (data.type === "USB_QUICK_ORDER_HEIGHT" && Number.isFinite(data.height)) {
        const height = Math.max(1, Math.round(window.innerHeight));
        if (builderFrame.current && Math.abs(builderFrame.current.clientHeight - height) > 8) builderFrame.current.style.height = height + "px";
        return;
      }
      if (data.type === "USB_QUICK_ORDER_PACK" || data.type === "USB_QUICK_ORDER_PLACE_ORDER") {
        const shouldOpenCheckout = data.type === "USB_QUICK_ORDER_PLACE_ORDER";
        const packed = createPackedBowl(data.items ?? [], editingBowlId ?? makeId("bowl"));
        if (!packed) {
          setFormError("One of the selected ingredients is no longer on the live menu. Please refresh the menu and build the bowl again.");
          return;
        }
        if (!editingBowlId) {
          trackMetaEvent("AddToCart", { value: packed.total, currency: "INR" });
          trackGoogleEcommerceEvent("add_to_cart", {
            value: packed.total,
            items: [{ item_id: "custom_bowl", item_name: "Custom bowl", price: packed.total, quantity: 1 }],
          });
        }
        setBowls((current) => editingBowlId ? current.map((bowl) => bowl.id === editingBowlId ? packed : bowl) : [...current, packed]);
        setEditingBowlId(null);setDraftItems([]);setSelectedVeggies([]);setVeggieScoops(0);setFormError("");
        if (shouldOpenCheckout) setIsCheckoutOpen(true);
      }
    };
    window.addEventListener("message", handleBuilderMessage);
    return () => window.removeEventListener("message", handleBuilderMessage);
  }, [categories, editingBowlId]);

  useEffect(() => {
    if (menuLoading) return;
    const frame = builderFrame.current;
    if (!frame) return;

    const syncBuilderViewport = () => {
      const currentFrame = builderFrame.current;
      if (!currentFrame) return;
      const viewportHeight = Math.max(1, window.innerHeight);
      // Keep the builder frame at the visible viewport height. The builder's own
      // portrait content scrolls inside the frame, keeping its fixed footer anchored.
      currentFrame.style.height = viewportHeight + "px";

      currentFrame.contentWindow?.postMessage(
        { type: "USB_QUICK_ORDER_VIEWPORT" },
        window.location.origin
      );
    };

    frame.addEventListener("load", syncBuilderViewport);
    window.addEventListener("resize", syncBuilderViewport);
    syncBuilderViewport();

    return () => {
      frame.removeEventListener("load", syncBuilderViewport);
      window.removeEventListener("resize", syncBuilderViewport);
    };
  }, [menuLoading]);

  const updateForm = (key: keyof CustomerForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
    setFormError("");
  };

  const changeIngredient = (categoryId: string, itemName: string, direction: 1 | -1) => {
    const config = categories.find((entry) => entry.id === categoryId);
    if (config?.selectionMode === "VEGETABLE_MIX") {
      const exists = selectedVeggies.includes(itemName);
      const next = direction === 1
        ? (exists ? selectedVeggies : [...selectedVeggies, itemName])
        : selectedVeggies.filter((item) => item !== itemName);
      setSelectedVeggies(next);
      if (next.length > 0 && veggieScoops === 0) setVeggieScoops(1);
      if (next.length === 0) setVeggieScoops(0);
      setFormError("");
      return;
    }

    setDraftItems((current) => {
      const existing = current.find((item) => item.category === categoryId && item.name === itemName);
      if (config?.selectionMode !== "HALF_SCOOP_PAIR") {
        if (direction === 1) {
          if (existing) return current.map((item) => item.id === existing.id ? { ...item, scoops: item.scoops + 1 } : item);
          return [...current, { id: makeId(categoryId), name: itemName, category: categoryId, price: unitPriceFor(categoryId, itemName), scoops: 1 }];
        }
        if (!existing) return current;
        return existing.scoops > 1
          ? current.map((item) => item.id === existing.id ? { ...item, scoops: item.scoops - 1 } : item)
          : current.filter((item) => item.id !== existing.id);
      }

      const pairItems = current.filter((item) => item.category === categoryId);
      const maxSelections = config.maxSelections ?? 2;
      if (direction === 1) {
        if (existing) {
          if (pairItems.length === 1) {
            return current.map((item) => item.id === existing.id ? { ...item, scoops: item.scoops + 1 } : item);
          }
          return current.map((item) => item.category === categoryId ? { ...item, scoops: item.scoops + 0.5 } : item);
        }
        if (pairItems.length >= maxSelections) return current;
        const nextItem = { id: makeId(categoryId), name: itemName, category: categoryId, price: unitPriceFor(categoryId, itemName), scoops: pairItems.length === 1 ? 0.5 : 1 };
        return pairItems.length === 1
          ? current.map((item) => item.category === categoryId ? { ...item, scoops: 0.5 } : item).concat(nextItem)
          : [...current, nextItem];
      }

      if (!existing) return current;
      if (pairItems.length === 1) {
        return existing.scoops > 1
          ? current.map((item) => item.id === existing.id ? { ...item, scoops: item.scoops - 1 } : item)
          : current.filter((item) => item.id !== existing.id);
      }
      if (pairItems.every((item) => item.scoops === 0.5)) {
        return current.filter((item) => item.id !== existing.id).map((item) =>
          item.category === categoryId ? { ...item, scoops: 1 } : item);
      }
      return current.map((item) => item.category === categoryId ? { ...item, scoops: item.scoops - 0.5 } : item);
    });
    setFormError("");
  };

  const clearDraft = () => {
    setDraftItems([]);
    setSelectedVeggies([]);
    setVeggieScoops(0);
    setEditingBowlId(null);
    setFormError("");
    sendBuilderMessage({ type: "USB_QUICK_ORDER_RESET" });
  };

  const saveDraftBowl = () => {
    if (draftBowlItems.length === 0) {
      setFormError("Choose a few ingredients to build your bowl first.");
      return;
    }
    for (const category of categories) {
      if (category.maxSelections && draftBowlItems.filter((item) => item.category === category.id).length > category.maxSelections) {
        setFormError("A bowl can include up to " + category.maxSelections + " choices from " + category.name + ".");
        return;
      }
    }
    const saved: Bowl = { id: editingBowlId ?? makeId("bowl"), items: draftBowlItems.map((item) => ({ ...item, id: makeId("item") })), total: draftTotal };
    setBowls((current) => editingBowlId
      ? current.map((bowl) => bowl.id === editingBowlId ? saved : bowl)
      : [...current, saved]);
    clearDraft();
    setFormError("");
  };

  const duplicateBowl = (bowl: Bowl) => {
    const copy: Bowl = { id: makeId("bowl"), items: bowl.items.map((item) => ({ ...item, id: makeId("item") })), total: bowl.total };
    setBowls((current) => [...current, copy]);
    setFormError("");
  };

  const editBowl = (bowl: Bowl) => {
    setDraftItems(bowl.items.map((item) => ({ ...item })));
    setSelectedVeggies([]);
    setVeggieScoops(0);
    setEditingBowlId(bowl.id);
    setIsCheckoutOpen(false);
    setFormError("");
    sendBuilderMessage({
      type: "USB_QUICK_ORDER_LOAD",
      items: bowl.items.map((item) => ({
        name: item.name, category: item.category, scoops: item.scoops,
        ...(item.veggieSelection ? { veggieSelection: item.veggieSelection } : {}),
      })),
    });
    document.getElementById("qo-menu")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const validateCustomer = () => {
    const next: Record<string, string> = {};
    if (!form.firstName.trim()) next.firstName = "Add your first name.";
    if (!form.lastName.trim()) next.lastName = "Add your last name.";
    if (!/^[6-9]\d{9}$/.test(form.phone.trim())) next.phone = "Enter a valid 10-digit mobile number.";
    if (!form.address.trim()) next.address = "Add your flat, building and street.";
    if (!form.area) next.area = "Choose your delivery area.";
    if (bowls.length === 0 || editingBowlId) next.bowls = "Save at least one bowl before placing your order.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  useEffect(() => {
    if (isCheckoutOpen) {
      trackMetaEvent("InitiateCheckout", { value: estimatedTotal, currency: "INR" });
      trackGoogleEcommerceEvent("begin_checkout", {
        value: estimatedTotal,
        items: bowls.map((bowl) => ({
          item_id: "custom_bowl",
          item_name: "Custom bowl",
          price: bowl.total,
          quantity: 1,
        })),
      });
    }
  }, [isCheckoutOpen]);

  const placeOrder = async () => {
    setFormError("");
    if (window.location.hostname.endsWith(".vercel.app")) {
      setFormError("Preview only: orders are disabled and will not be sent to the kitchen.");
      return;
    }
    if (!validateCustomer()) return;

    setIsPlacingOrder(true);
    try {
      const response = await fetch(API_URL + "/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: [form.firstName.trim(), form.lastName.trim()].filter(Boolean).join(" "),
          phone: form.phone.trim(),
          address: form.address.trim(),
          area: form.area,
          city: form.city,
          // Never submit client prices. The production API validates ingredients and recalculates every amount.
          bowls: bowls.map((bowl) => ({
            items: bowl.items.map((item) => ({
              name: item.name,
              category: item.category,
              scoops: item.scoops,
              ...(item.veggieSelection ? { veggieSelection: item.veggieSelection } : {}),
            })),
          })),
        }),
      });
      const responseData = await response.json().catch(() => null);
      if (!response.ok) throw new Error(responseData?.error || responseData?.message || "We couldn't place your order. Please try again.");
      const confirmedTotal = Number(responseData?.total);
      if (!Number.isFinite(confirmedTotal) || confirmedTotal < 0) {
        throw new Error("Your order may have been received, but we couldn't read its confirmation. Please contact the kitchen before trying again.");
      }
      trackMetaEvent("Purchase", { value: confirmedTotal, currency: "INR" });
      trackGoogleEcommerceEvent("purchase", {
        value: confirmedTotal,
        transaction_id: String(responseData?.invoiceNumber ?? responseData?.id ?? ""),
        items: bowls.map((bowl) => ({
          item_id: "custom_bowl",
          item_name: "Custom bowl",
          price: bowl.total,
          quantity: 1,
        })),
      });
      setPlacedOrder({
        total: confirmedTotal,
        kotNumber: typeof responseData?.kotNumber === "string" ? responseData.kotNumber : undefined,
        invoiceNumber: typeof responseData?.invoiceNumber === "string" ? responseData.invoiceNumber : undefined,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "We couldn't place your order. Please try again.");
    } finally {
      setIsPlacingOrder(false);
    }
  };

  const savedItemCount = bowls.length;
  const summarizeBowl = (items: BowlItem[]) => {
    const lines: string[] = [];
    const paired = new Map<string, BowlItem[]>();
    for (const item of items) {
      if (item.category === "base" || item.category === "veggies" || item.category === "beans") {
        const group = paired.get(item.category) ?? [];
        group.push(item);
        paired.set(item.category, group);
      } else {
        lines.push(item.name + (item.scoops !== 1 ? " × " + item.scoops : ""));
      }
    }
    for (const [category, group] of paired) {
      const names = group.map((item) => item.name).join(", ");
      const isPair = group.length === 2 && group.every((item) => item.scoops === 0.5);
      if (category === "base") {
        const totalScoops = group.reduce((sum, item) => sum + item.scoops, 0);
        const allocation = group.map((item) =>
          item.name + " × " + (Number.isInteger(item.scoops) ? String(item.scoops) : item.scoops.toFixed(1)) +
          " " + (item.scoops === 1 ? "scoop" : "scoops")
        ).join(" + ");
        const total = group.reduce((sum, item) => sum + item.price * item.scoops, 0);
        lines.push(allocation + " (" + totalScoops + " " + (totalScoops === 1 ? "scoop" : "scoops") +
          " total · " + formatMoney(total) + ")");
      } else {
        lines.push(isPair
          ? names + " (½ scoop each · 1 scoop total)"
          : names + (group[0].scoops !== 1 ? " × " + group[0].scoops : ""));
      }
    }
    return lines.join(" · ");
  };

  if (placedOrder) {
    return (
      <main className="qo-page">
        <div className="qo-success-wrap">
          <div className="qo-success-card">
            <div className="qo-success-icon"><CheckCircle2 size={38} /></div>
            <span className="qo-eyebrow">THAT WAS EASY, RIGHT?</span>
            <h1>Your bowl date<br />is confirmed.</h1>
            <p>Thanks, {form.firstName}! Your order has been sent to our kitchen. We'll call you at {form.phone} if we need anything.</p>
            {placedOrder.kotNumber && <div className="qo-confirm-number">Kitchen order · {placedOrder.kotNumber}</div>}
            {placedOrder.invoiceNumber && <div className="qo-confirm-number">Order reference · {placedOrder.invoiceNumber}</div>}
            <div className="qo-confirm-total"><span>Confirmed total</span><strong>{formatMoney(placedOrder.total)}</strong></div>
            <div className="qo-success-note">Payment: Cash on delivery · Estimated delivery: 25–35 minutes, depending on your area.</div>
            <a className="qo-button qo-button-primary" href="/">Back to Underground <ArrowRight size={17} /></a>
          </div>
          <p className="qo-bottom-note">FRESHLY BUILT. UNDERGROUND APPROVED. 🥗</p>
        </div>
      </main>
    );
  }

  return (
    <main className="qo-page qo-page-counter">
      <section id="qo-menu" className="qo-reference-builder">
        {menuLoading ? (
          <div className="qo-reference-loading">Loading today's live menu…</div>
        ) : menuError ? (
          <p className="qo-form-error qo-reference-error" role="alert">{menuError}</p>
        ) : (
          <iframe
            ref={builderFrame}
            title="Underground Build Your Bowl"
            src="/quick-order-clean-rebuild.html"
            className="qo-reference-builder-frame"
            scrolling="yes"
          />
        )}

        {formError && !isCheckoutOpen && <p className="qo-form-error qo-reference-error" role="alert">{formError}</p>}
      </section>

      {savedItemCount > 0 && <div className="qo-sticky-order">
        <div><span>{savedItemCount} bowl{savedItemCount !== 1 ? "s" : ""} saved</span><strong>{formatMoney(estimatedTotal)}</strong></div>
        <button type="button" onClick={() => setIsCheckoutOpen(true)} disabled={isPlacingOrder || menuLoading || Boolean(menuError) || bowls.length === 0 || Boolean(editingBowlId)}>
          Continue to checkout <ArrowRight size={17}/>
        </button>
      </div>}

      {isCheckoutOpen && savedItemCount > 0 && (
        <div
          className="qo-checkout-overlay"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setIsCheckoutOpen(false); }}
        >
          <section className="qo-checkout-modal" role="dialog" aria-modal="true" aria-labelledby="qo-checkout-title">
            <header className="qo-checkout-header">
              <div>
                <span className="qo-checkout-kicker">UNDERGROUND · CHECKOUT</span>
                <h2 id="qo-checkout-title">Almost yours!</h2>
                <p>Your bowls are ready. Just add a few details and we’ll get cooking.</p>
              </div>
              <button type="button" className="qo-checkout-close" onClick={() => setIsCheckoutOpen(false)} aria-label="Close checkout">
                <X size={20}/>
              </button>
            </header>

            <div className="qo-checkout-content">
              <section className="qo-checkout-section">
                <div className="qo-checkout-section-head">
                  <div><span>01</span><h3>Your bowls ({bowls.length})</h3></div>
                  <button type="button" className="qo-checkout-add" onClick={() => {
                    if (draftBowlItems.length > 0 || editingBowlId) {
                      setFormError("Save your current bowl or cancel the edit before starting another.");
                      return;
                    }
                    setIsCheckoutOpen(false);
                    clearDraft();
                    window.setTimeout(() => document.getElementById("qo-menu")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
                  }}><Plus size={14}/> Add another bowl</button>
                </div>
                <div className="qo-checkout-bowls">
                  {bowls.map((bowl, index) => (
                    <article className="qo-checkout-bowl-card" key={bowl.id}>
                      <div className="qo-checkout-bowl-copy">
                        <div><span>🥣 BOWL {index + 1}</span><strong>{formatMoney(bowl.total)}</strong></div>
                        <p>{summarizeBowl(bowl.items)}</p>
                      </div>
                      <div className="qo-checkout-bowl-actions">
                        <button type="button" onClick={() => editBowl(bowl)}>Edit</button>
                        <button type="button" onClick={() => duplicateBowl(bowl)}>Duplicate</button>
                        <button type="button" className="qo-checkout-remove" aria-label={"Remove bowl " + (index + 1)} onClick={() => {
                          setBowls((current) => current.filter((item) => item.id !== bowl.id));
                          if (bowls.length === 1) setIsCheckoutOpen(false);
                        }}><Trash2 size={15}/></button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              <section className="qo-checkout-section">
                <div className="qo-checkout-section-head">
                  <div><span>02</span><h3>Delivery details</h3></div>
                  <small>Where should we bring it?</small>
                </div>
                <div className="qo-checkout-form-grid">
                  <QuickOrderField label="First name *" value={form.firstName} placeholder="First name" autoComplete="given-name" maxLength={50} error={errors.firstName} onChange={(value) => updateForm("firstName", value)} />
                  <QuickOrderField label="Last name *" value={form.lastName} placeholder="Last name" autoComplete="family-name" maxLength={50} error={errors.lastName} onChange={(value) => updateForm("lastName", value)} />
                  <QuickOrderField label="Mobile number *" value={form.phone} placeholder="10-digit mobile number" type="tel" autoComplete="tel-national" maxLength={10} error={errors.phone} onChange={(value) => updateForm("phone", value.replace(/\\D/g, "").slice(0, 10))} />
                  <div className="qo-field qo-city-field"><span>City</span><div>Pune <small>Currently delivering across Pune</small></div></div>
                  <label className="qo-field qo-address-field">
                    <span>Flat / building / street *</span>
                    <textarea rows={2} maxLength={500} placeholder="Flat, building, street and landmark" value={form.address} onChange={(event) => updateForm("address", event.target.value)} aria-invalid={Boolean(errors.address)}/>
                    {errors.address && <small className="qo-field-error">{errors.address}</small>}
                  </label>
                  <label className="qo-field">
                    <span>Delivery area *</span>
                    <select value={form.area} onChange={(event) => updateForm("area", event.target.value)} aria-invalid={Boolean(errors.area)}>
                      <option value="">Choose your area</option>
                      {deliveryAreas.map((area) => <option key={area.name} value={area.name}>{area.name}</option>)}
                    </select>
                    {errors.area && <small className="qo-field-error">{errors.area}</small>}
                  </label>
                </div>
                <p className="qo-form-footnote"><Check size={14}/> Your details are only used to prepare and deliver this order.</p>
              </section>

              <section className="qo-checkout-total">
                <div><span>Your bowls ({bowls.length})</span><strong>{formatMoney(bowlSubtotal)}</strong></div>
                <div><span>Delivery {form.area ? "· " + form.area : ""}</span><strong>{form.area ? (deliveryCharge === 0 ? "FREE" : formatMoney(deliveryCharge)) : "Choose area"}</strong></div>
                <div className="qo-checkout-grand-total"><span>Estimated total</span><strong>{formatMoney(estimatedTotal)}</strong></div>
              </section>

              {errors.bowls && <p className="qo-form-error" role="alert">{errors.bowls}</p>}
              {formError && <p className="qo-form-error" role="alert">{formError}</p>}
            </div>

            <footer className="qo-checkout-footer">
              <div className="qo-checkout-payment-note"><strong>Cash on delivery</strong><span>No online payment needed. Final amount is confirmed by our ordering system.</span></div>
              <button type="button" onClick={placeOrder} disabled={isPlacingOrder || menuLoading || Boolean(menuError) || bowls.length === 0 || Boolean(editingBowlId)}>
                {isPlacingOrder ? "Sending to the kitchen…" : "Place order"} <ArrowRight size={18}/>
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}
