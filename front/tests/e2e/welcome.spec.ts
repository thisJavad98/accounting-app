import { expect, test } from "@playwright/test";

const user = { id: "account", nickname: "Test", termsAccepted: true, phone: "09000000000" };
const greeting = "A personal welcome";

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
});

test("the personal greeting fills the viewport before onboarding", async ({ page }) => {
  await page.route("**/api/backend/auth/me", (route) =>
    route.fulfill({ json: { user: { ...user, welcomeMessage: greeting } } }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/app");
  const dialog = page.getByRole("dialog", { name: greeting });
  await expect(dialog).toBeVisible();
  expect(await dialog.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  await expect(dialog).toContainText(greeting);
  await expect(page.getByRole("main")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /You control what you record/ })).toBeVisible();
});

test("a normal account sees onboarding without the animation", async ({ page }) => {
  await page.route("**/api/backend/auth/me", (route) => route.fulfill({ json: { user } }));
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: /You control what you record/ })).toBeVisible();
  await expect(page.locator("dialog canvas")).toHaveCount(0);
});

test("Escape dismisses the greeting even if WebGL is unavailable", async ({ page }) => {
  await page.route("**/api/backend/auth/me", (route) =>
    route.fulfill({ json: { user: { ...user, welcomeMessage: greeting } } }));
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/app");
  const dialog = page.getByRole("dialog", { name: greeting });
  await expect(dialog).toContainText(greeting);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
