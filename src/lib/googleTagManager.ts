const GTM_ID = "GTM-N243PZD2";
const CONSENT_KEY = "usb_meta_analytics_consent";

export type GoogleEcommerceItem = {
  item_id: string;
  item_name: string;
  price: number;
  quantity: number;
};

type EcommerceEvent = "add_to_cart" | "begin_checkout" | "purchase";

type EcommercePayload = {
  value: number;
  items: GoogleEcommerceItem[];
  transaction_id?: string;
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let consentInitialized = false;
let analyticsConsentGranted = false;

function hasAnalyticsConsent(): boolean {
  try {
    return typeof window !== "undefined" &&
      window.localStorage.getItem(CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

function ensureGoogleCommandQueue(): void {
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== "function") {
    window.gtag = function (...args: unknown[]) {
      window.dataLayer?.push(arguments);
    };
  }
}

export function initializeGoogleTagManager(): boolean {
  if (typeof window === "undefined" || !hasAnalyticsConsent()) return false;

  ensureGoogleCommandQueue();

  if (!consentInitialized) {
    // Analytics is opt-in. Advertising storage and personalised-ad signals
    // remain denied until a separate advertising consent choice exists.
    window.gtag?.("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    consentInitialized = true;
  }

  if (!analyticsConsentGranted) {
    window.gtag?.("consent", "update", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    analyticsConsentGranted = true;
  }

  if (!document.getElementById("usb-google-tag-manager")) {
    window.dataLayer?.push({ "gtm.start": Date.now(), event: "gtm.js" });
    const script = document.createElement("script");
    script.id = "usb-google-tag-manager";
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(GTM_ID);
    document.head.appendChild(script);
  }

  return true;
}

export function revokeGoogleAnalyticsConsent(): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;

  window.gtag("consent", "update", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  analyticsConsentGranted = false;
}

export function trackGoogleEcommerceEvent(
  eventName: EcommerceEvent,
  payload: EcommercePayload,
): void {
  if (!hasAnalyticsConsent() || !initializeGoogleTagManager()) return;

  const value = Number(payload.value);
  if (!Number.isFinite(value) || value < 0) return;

  const items = payload.items
    .filter((item) =>
      typeof item.item_id === "string" &&
      typeof item.item_name === "string" &&
      Number.isFinite(item.price) &&
      item.price >= 0 &&
      Number.isInteger(item.quantity) &&
      item.quantity > 0
    )
    .map((item) => ({
      item_id: item.item_id.slice(0, 80),
      item_name: item.item_name.slice(0, 100),
      price: Math.round(item.price * 100) / 100,
      quantity: item.quantity,
    }));

  if (!items.length) return;

  const ecommerce: Record<string, unknown> = {
    currency: "INR",
    value: Math.round(value * 100) / 100,
    items,
  };

  if (eventName === "purchase" && payload.transaction_id) {
    ecommerce.transaction_id = payload.transaction_id.slice(0, 100);
  }

  // Clear ecommerce first so a previous event's values cannot leak into this one.
  window.dataLayer?.push({ ecommerce: null });
  window.dataLayer?.push({ event: eventName, ecommerce });
}
