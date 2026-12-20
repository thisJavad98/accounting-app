import { expect, test } from "@playwright/test";

test("release notes open after onboarding and the update button is available", async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "fa", url: baseURL! }]);
  await page.goto("/app");
  await page.getByRole("button", { name: "رد کردن", exact: true }).click();

  const notes = page.getByRole("dialog", { name: "دخل به‌روز شد" });
  await expect(notes).toBeVisible();
  await expect(notes.getByText("جمع آخرین مانده‌ها برابر مجموع همهٔ مانده‌های همین فهرست است.", { exact: false })).toBeVisible();
  await expect(notes.getByRole("button", { name: "به‌روزرسانی برنامه" })).toBeVisible();
  await notes.getByRole("button", { name: "متوجه شدم", exact: true }).click();
  await expect(notes).toBeHidden();

  await page.reload();
  await expect(page.getByRole("dialog", { name: "دخل به‌روز شد" })).toHaveCount(0);

  await page.goto("/app/settings");
  await expect(page.getByRole("button", { name: "به‌روزرسانی برنامه" })).toBeVisible();
});

test("landing presents the new receipt, currency, and update features", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "تازه‌های دخل" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "از روی رسید ثبت کنید" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "یک واحد پول برای کل دخل" })).toBeVisible();
  await expect(page.locator("#new").getByText("۱۲۵٬۰۰۰")).toBeVisible();
  await page.getByRole("button", { name: "ریال", exact: true }).click();
  await expect(page.locator("#new").getByText("۱۲۵٬۰۰۰")).toHaveCount(0);
  await expect(page.locator("#new").getByRole("paragraph").filter({ hasText: /^۱٬۲۵۰٬۰۰۰ ریال$/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "تغییر هر نسخه را ببینید" })).toBeVisible();
});
