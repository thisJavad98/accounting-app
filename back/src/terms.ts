export const TERMS_VERSION = "2026-12-26";

export function hasAcceptedTerms(user: { terms_version: string | null; terms_accepted_at: Date | string | null }) {
  return user.terms_version === TERMS_VERSION && user.terms_accepted_at != null;
}
