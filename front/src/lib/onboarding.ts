const ONBOARDING_KEY = "dakhl:onboarding:v1";
export const ONBOARDING_TOUR_HASH = "#feature-tour";
let seenInSession = false;

export function hasSeenOnboarding() {
  if (seenInSession) return true;
  try {
    return localStorage.getItem(ONBOARDING_KEY) === "1";
  } catch {
    return false;
  }
}

export function markOnboardingSeen() {
  seenInSession = true;
  try {
    localStorage.setItem(ONBOARDING_KEY, "1");
  } catch {
    // Keep the dismissal for the current page when browser storage is blocked.
  }
}
