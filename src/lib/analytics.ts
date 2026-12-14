import ReactGA from "react-ga4";

let initialized = false;

export function initializeGoogleAnalytics(): void {
  if (initialized) return;
  ReactGA.initialize("G-C6DW5BLYCZ");
  initialized = true;
}
