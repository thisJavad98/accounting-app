import { expect, test } from "@playwright/test";

test("release notes open after onboarding and the update button is available", async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "fa", url: baseURL! }]);
  await page.goto("/app");
  await page.getByRole("button", { name: "رد کردن", exact: true }).click();

  const notes = page.getByRole("dialog", { name: "دخل به‌روز شد" });
  await expect(notes).toBeVisible();
  await expect(notes.getByText("لینک میان‌بر آیفون نسخهٔ ۱.۳ را نصب می‌کند. پیامک واریز، برداشت یا مانده دخلِ صفحهٔ اصلی را باز می‌کند، نه سافاری.", { exact: true })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "تازه‌های دخل", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "از روی رسید ثبت کنید" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "یک واحد پول برای کل دخل" })).toBeVisible();
  await expect(page.locator("#new").getByText("۱۲۵٬۰۰۰")).toBeVisible();
  await page.getByRole("button", { name: "ریال", exact: true }).click();
  await expect(page.locator("#new").getByText("۱۲۵٬۰۰۰")).toHaveCount(0);
  await expect(page.locator("#new").getByRole("paragraph").filter({ hasText: /^۱٬۲۵۰٬۰۰۰ ریال$/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "تغییر هر نسخه را ببینید" })).toBeVisible();
  await expect(page.locator("#new").getByRole("link", { name: "تنظیمات به‌روزرسانی" })).toHaveAttribute("href", "/app/settings");
});

test("the landing receipt values fit inside the card at narrow and desktop widths", async ({ page }) => {
  await page.goto("/");
  const values = page.locator("#new article").filter({
    has: page.getByRole("heading", { name: "از روی رسید ثبت کنید" }),
  }).locator("dd");
  await expect(values).toHaveCount(2);

  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await expect.poll(() =>
      values.evaluateAll((elements) =>
        elements.every((element) => element.scrollWidth <= element.clientWidth),
      ),
    ).toBe(true);
  }
});
