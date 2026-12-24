import { expect, test } from "@playwright/test";

async function prepare(page: import("@playwright/test").Page, denied = false) {
  await page.addInitScript(({ denied }) => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
    let permission: NotificationPermission = denied ? "denied" : "default";
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => permission });
    Notification.requestPermission = async () => { permission = denied ? "denied" : "granted"; return permission; };
    let subscribed = false;
    const subscription = {
      async unsubscribe() { subscribed = false; return true; },
      toJSON() { return { endpoint: "https://fcm.googleapis.com/fcm/send/test", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }; },
    };
    const registration = {
      active: { postMessage() {} },
      pushManager: {
        async getSubscription() { return subscribed ? subscription : null; },
        async subscribe() { subscribed = true; return subscription; },
      },
    };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
      async register() { return registration; }, async getRegistration() { return registration; },
      ready: Promise.resolve(registration), addEventListener() {}, removeEventListener() {},
    } });
  }, { denied });
  await page.route("**/api/backend/push/config", (route) => route.fulfill({ json: { configured: true, publicKey: "B".repeat(87) } }));
}

test("device notification consent, preferences, test, and opt-out", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await prepare(page);
  const registrations: Record<string, unknown>[] = [];
  let deleted = false;
  await page.route("**/api/backend/push/subscription", (route) => {
    if (route.request().method() === "DELETE") deleted = true;
    else registrations.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/backend/push/test", (route) => route.fulfill({ status: 202, json: { ok: true } }));
  await page.goto("/app/settings");
  const section = page.getByRole("region", { name: "Notifications", exact: true });
  await expect(section.getByLabel("New group messages")).toBeDisabled();
  expect(registrations).toHaveLength(0);
  await section.getByRole("button", { name: "Enable notifications", exact: true }).click();
  await expect(section.getByText("Notifications are enabled on this device.", { exact: true })).toBeVisible();
  await section.getByLabel("New group messages").uncheck();
  await expect(section.getByLabel("New group messages")).not.toBeChecked();
  await expect.poll(() => registrations.at(-1)?.preferences).toMatchObject({ chat: false, debt: true, daily: true, releases: true });
  expect(registrations.at(-1)).not.toHaveProperty("transactions");
  const testRequest = page.waitForRequest("**/api/backend/push/test");
  await section.getByRole("button", { name: "Send a test notification", exact: true }).click();
  expect((await testRequest).postDataJSON().deviceToken).toHaveLength(64);
  await section.getByRole("button", { name: "Turn off on this device", exact: true }).click();
  await expect(section.getByText("Notifications are off on this device.", { exact: true })).toBeVisible();
  expect(deleted).toBe(true);
});

test("denied notification permission leaves the device unsubscribed", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await prepare(page, true);
  let subscribed = false;
  await page.route("**/api/backend/push/subscription", (route) => { subscribed = true; return route.fulfill({ json: { ok: true } }); });
  await page.goto("/app/settings");
  const section = page.getByRole("region", { name: "Notifications", exact: true });
  await section.getByRole("button", { name: "Enable notifications", exact: true }).click();
  await expect(section.getByRole("alert")).toContainText("Notifications are blocked");
  expect(subscribed).toBe(false);
});
