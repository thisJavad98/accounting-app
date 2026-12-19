/** Production origin. iOS Shortcuts need an absolute URL that works off the device, never localhost. */
export const SITE_URL = "https://accounting-app-lemon-nine.vercel.app";

/** The link only opens the paste prompt. Shortcuts passes the text via the local clipboard. */
export const SHORTCUT_URL = `${SITE_URL.replace(/^https:/, "webapp:")}/app#paste-sms`;

/** Plain link for when `webapp://` is rejected; it opens in Safari, whose storage is separate from the web app. */
export const SHORTCUT_SAFARI_URL = `${SITE_URL}/app#paste-sms`;
