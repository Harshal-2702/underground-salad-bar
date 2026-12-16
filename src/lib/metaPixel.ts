const PIXEL_ID = String(import.meta.env.VITE_META_PIXEL_ID ?? "").trim();
const CONSENT_KEY = "usb_meta_analytics_consent";

type MetaStandardEvent = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";
type SafeEventParams = { value?: number; currency?: "INR" };

declare global {
  interface Window {
    fbq?: ((...args: any[]) => void) & {
      callMethod?: (...args: any[]) => void;
      queue?: any[];
      push?: (...args: any[]) => void;
      loaded?: boolean;
      version?: string;
    };
    _fbq?: Window["fbq"];
  }
}

let pixelInitialized = false;

export function isMetaPixelConfigured(): boolean {
  return /^\d{5,30}$/.test(PIXEL_ID);
}

function hasAnalyticsConsent(): boolean {
  try {
    return typeof window !== "undefined" &&
      window.localStorage.getItem(CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

export function initializeMetaPixel(): boolean {
  if (typeof window === "undefined" || !isMetaPixelConfigured() || !hasAnalyticsConsent()) return false;

  if (!window.fbq) {
    const fbq = function (...args: any[]) {
      if (fbq.callMethod) {
        fbq.callMethod.apply(fbq, args);
      } else {
        (fbq.queue = fbq.queue || []).push(args);
      }
    } as NonNullable<Window["fbq"]>;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq = fbq;

    if (!document.getElementById("usb-meta-pixel-script")) {
      const script = document.createElement("script");
      script.id = "usb-meta-pixel-script";
      script.async = true;
      script.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(script);
    }
  }

  if (!pixelInitialized) {
    window.fbq?.("init", PIXEL_ID);
    pixelInitialized = true;
  }
  // Re-grant on every explicit opt-in, including after a previous revocation.
  window.fbq?.("consent", "grant");
  return true;
}

export function grantMetaAnalyticsConsent(): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, "granted");
  } catch {
    return;
  }
  if (initializeMetaPixel()) window.fbq?.("track", "PageView");
}

export function denyMetaAnalyticsConsent(): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, "denied");
  } catch {
    // If storage is unavailable, tracking remains disabled for this page load.
  }
  if (pixelInitialized) window.fbq?.("consent", "revoke");
}

export function trackMetaEvent(event: MetaStandardEvent, params?: SafeEventParams): void {
  if (!hasAnalyticsConsent() || !initializeMetaPixel()) return;

  // Deliberately allow only generic INR transaction value. Never send names,
  // phone numbers, addresses, ingredient lists, order notes, or customer IDs.
  const safeParams: SafeEventParams = {};
  if (typeof params?.value === "number" && Number.isFinite(params.value) && params.value >= 0) {
    safeParams.value = Math.round(params.value * 100) / 100;
  }
  if (params?.currency === "INR") safeParams.currency = "INR";

  if (Object.keys(safeParams).length) window.fbq?.("track", event, safeParams);
  else window.fbq?.("track", event);
}
