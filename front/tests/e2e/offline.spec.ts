import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

test("cached app shell still opens the ledger while offline", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
  await page.goto("/app");
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, undefined, { timeout: 20_000 }).catch(() => undefined);
  await page.goto("/app/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await context.setOffline(true);
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Add manually/ }).click();
  const editor = page.getByRole("dialog", { name: "Log a payment" });
  await editor.getByLabel("Amount", { exact: true }).fill("11");
  await editor.getByLabel("Title", { exact: true }).fill("Offline synthetic");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Offline synthetic / })).toBeVisible();
});
