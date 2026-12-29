import { expect, test, type Page } from "@playwright/test";
import { TERMS_VERSION } from "../../src/lib/terms";

const user = { id: "12345678-1234-4234-8234-123456789def", nickname: "Existing member", phone: "09120000000", hasAvatar: false, termsAccepted: false };

async function setup(page: Page, locale: string) {
  await page.context().addCookies([{ name: "dk_lang", value: locale, url: test.info().project.use.baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-29-dongi-plus");
  });
}

for (const copy of [
  { locale: "en", title: "Terms and Conditions", accept: "Accept and continue", notice: "By using this app, you accept its Terms and Conditions.", document: "Dakhl Terms and Conditions", dong: "Dongi Dongi" },
  { locale: "fa", title: "قوانین و مقررات", accept: "تأیید و ادامه", notice: "استفاده از این برنامه به‌منزلهٔ پذیرش قوانین و مقررات آن است.", document: "قوانین و مقررات استفاده از دخل", dong: "دَنگی دُنگی" },
]) {
  test(`${copy.locale} signup shows a linked terms notice without a checkbox`, async ({ page }) => {
    await setup(page, copy.locale);
    await page.route("**/api/backend/**", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
    await page.goto("/app/signup");
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByText(copy.notice, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: copy.title, exact: true }).click();
    await expect(page).toHaveURL(/\/terms$/);
    await expect(page.getByRole("heading", { name: copy.document, exact: true })).toBeVisible();
  });

  test(`${copy.locale} existing users accept terms only when opening Dongi Dongi`, async ({ page }) => {
    await setup(page, copy.locale);
    let accepted = false;
    let attempts = 0;
    let roomRequests = 0;
    await page.route("**/api/backend/**", (route) => {
      const path = new URL(route.request().url()).pathname.replace("/api/backend", "");
      if (path === "/auth/me") return route.fulfill({ json: { user: { ...user, termsAccepted: accepted } } });
      if (path === "/auth/me/terms") {
        expect(route.request().postDataJSON()).toEqual({ acceptedTerms: true, termsVersion: TERMS_VERSION });
        attempts++;
        if (attempts === 1) return route.fulfill({ status: 500, json: { error: "server_error" } });
        accepted = true;
        return route.fulfill({ json: { user: { ...user, termsAccepted: true } } });
      }
      if (path === "/rooms") {
        roomRequests++;
        return route.fulfill({ json: { rooms: [], ownedCount: 0, unreadTotal: 0 } });
      }
      return route.fulfill({ json: { ok: true } });
    });

    await page.goto("/app");
    const dialog = page.getByRole("dialog", { name: copy.title, exact: true });
    await expect(page.locator('[data-tour-target="dong"]')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await page.locator('[data-tour-target="settings"]').click();
    await expect(page).toHaveURL(/\/app\/settings$/);
    await expect(dialog).toHaveCount(0);
    await page.locator('[data-tour-target="dong"]').click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: copy.title, exact: true })).toBeFocused();
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    const bounds = await dialog.boundingBox();
    const viewport = page.viewportSize()!;
    expect(bounds?.x).toBe(0);
    expect(bounds?.y).toBe(0);
    expect(bounds?.width).toBe(viewport.width);
    expect(bounds?.height).toBe(viewport.height);
    expect(roomRequests).toBe(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    const confirm = dialog.getByRole("button", { name: copy.accept, exact: true });
    await expect(confirm).toBeInViewport();
    await confirm.click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    expect(roomRequests).toBe(0);
    await confirm.click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("heading", { name: copy.dong, exact: true })).toBeVisible();
    expect(attempts).toBe(2);
    await page.reload();
    await expect(page.getByRole("heading", { name: copy.dong, exact: true })).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect(attempts).toBe(2);
  });
}

test("logging out of the terms prompt returns to guest scanning without personal group access", async ({ page }) => {
  await setup(page, "en");
  let signedIn = true;
  await page.route("**/api/backend/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/backend", "");
    if (path === "/auth/logout") {
      signedIn = false;
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/auth/me" && signedIn) return route.fulfill({ json: { user } });
    return route.fulfill({ status: 401, json: { error: "unauthorized" } });
  });
  await page.goto("/app/dong");
  const dialog = page.getByRole("dialog", { name: "Terms and Conditions", exact: true });
  await dialog.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/dong$/);
  await expect(page.getByRole("button", { name: "Scan QR to join" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
  await expect(page.locator('a[href="/app/dong/new"]')).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  expect(signedIn).toBe(false);
});
