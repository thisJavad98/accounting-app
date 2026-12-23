/** True when Dakhl is running as an installed Home Screen or standalone web app. */
export function isStandaloneApp() {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia?.("(display-mode: standalone)").matches === true;
  const iosStandalone = "standalone" in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return media || iosStandalone;
}
