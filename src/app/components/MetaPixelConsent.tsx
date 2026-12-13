import { useEffect, useState } from "react";
import {
  denyMetaAnalyticsConsent,
  grantMetaAnalyticsConsent,
  initializeMetaPixel,
  isMetaPixelConfigured,
} from "../../lib/metaPixel";

type ConsentChoice = "unknown" | "granted" | "denied";

function readChoice(): ConsentChoice {
  try {
    const value = window.localStorage.getItem("usb_meta_analytics_consent");
    return value === "granted" || value === "denied" ? value : "unknown";
  } catch {
    return "unknown";
  }
}

export function MetaPixelConsent() {
  const [choice, setChoice] = useState<ConsentChoice>(readChoice);
  const [showSettings, setShowSettings] = useState(() => readChoice() === "unknown");

  useEffect(() => {
    if (choice === "granted") initializeMetaPixel();
    if (choice === "denied") denyMetaAnalyticsConsent();
  }, [choice]);

  if (!isMetaPixelConfigured()) return null;

  const choose = (next: Exclude<ConsentChoice, "unknown">) => {
    if (next === "granted") grantMetaAnalyticsConsent();
    else denyMetaAnalyticsConsent();
    setChoice(next);
    setShowSettings(false);
  };

  return (
    <div className="fixed bottom-4 left-4 z-[120] max-w-[min(94vw,440px)]">
      {showSettings ? (
        <section
          aria-label="Privacy and analytics choices"
          className="rounded-2xl border border-[#1F3D2B]/15 bg-[#FAF5E4] p-4 text-[#1A1209] shadow-2xl"
        >
          <p className="font-['Sora'] text-sm font-semibold text-[#1F3D2B]">Your privacy choices</p>
          <p className="mt-2 font-['Sora'] text-xs leading-relaxed text-[#1A1209]/70">
            With your permission, Meta Pixel helps measure visits and bowl-ordering steps from ads. Meta may receive
            browser or device information, the page you visit, and the event being measured. Our event parameters do not
            include your name, phone number, address, order notes, customer ID, or bowl ingredients. No Instagram
            messages, likes, comments, or account actions are automated.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => choose("granted")}
              className="rounded-full bg-[#1F3D2B] px-4 py-2.5 font-['Sora'] text-xs font-semibold text-white hover:bg-[#162d1f]"
            >
              Allow analytics
            </button>
            <button
              type="button"
              onClick={() => choose("denied")}
              className="rounded-full border border-[#1F3D2B]/25 px-4 py-2.5 font-['Sora'] text-xs font-semibold text-[#1F3D2B] hover:bg-[#1F3D2B]/5"
            >
              Only necessary
            </button>
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          className="rounded-full border border-[#1F3D2B]/15 bg-[#FAF5E4]/95 px-3 py-2 font-['Sora'] text-[11px] font-semibold text-[#1F3D2B] shadow-lg backdrop-blur"
        >
          Privacy choices
        </button>
      )}
    </div>
  );
}
