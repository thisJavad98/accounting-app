import { expect, test } from "@playwright/test";

const locales = [
  {
    locale: "en",
    next: "Continue",
    back: "Back",
    tour: "Show me around",
    tourNext: "Got it",
    tourDone: "Got it, finish tour",
    replay: "Open the quick-start guide",
    titles: [
      "You control what you record",
      "Track income and expenses",
      "Turn a bank SMS into an entry",
      "See where your money goes",
      "Keep track of your savings",
      "Share expenses with Dongi Dongi",
      "Add an expense and split the shares",
      "Keep settlement cards in the group",
      "Talk alongside expenses and receipts",
      "Keep a backup of your personal ledger",
    ],
  },
  {
    locale: "fa",
    next: "ادامه",
    back: "قبلی",
    tour: "دیدن امکانات روی صفحه",
    tourNext: "متوجه شدم",
    tourDone: "متوجه شدم، پایان راهنما",
    replay: "دیدن راهنمای شروع",
    titles: [
      "اطلاعات مالی‌تان در اختیار شماست",
      "دخل‌وخرجتان را ثبت کنید",
      "از روی پیامک بانک ثبت کنید",
      "ببینید پولتان کجا می‌رود",
      "پس‌اندازتان را یک‌جا ببینید",
      "خرج‌های مشترک با دَنگی دُنگی",
      "خرج را ثبت کنید، سهم‌ها را ببینید",
      "کارت‌های تسویه در همان گروه",
      "گفتگو کنار خرج‌ها و رسیدها",
      "از دفتر شخصی نسخهٔ پشتیبان بگیرید",
    ],
  },
] as const;

for (const copy of locales) {
  test(`complete ${copy.locale} onboarding and tour fit the viewport and replay`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "dk_lang", value: copy.locale, url: baseURL! }]);
    await page.addInitScript(() => {
      localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
    });
    await page.goto("/app");
    const dialog = page.locator("dialog[open]");
    for (const [index, title] of copy.titles.entries()) {
      const heading = dialog.getByRole("heading", { name: title, exact: true });
      await expect(heading).toBeVisible();
      await expect(heading).toBeFocused();
      await expect(heading).toHaveCSS("outline-style", "none");
      await expect(dialog).toHaveCSS("outline-style", "none");
      await expect(dialog).toHaveCSS("border-top-width", "0px");
      expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      await expect(dialog.locator("ul").last().locator("li")).toHaveCount(index === 2 || index === 5 || index === 6 || index === 7 || index === 9 ? 4 : 3);
      if (index === 2) {
        await dialog.getByRole("button", { name: copy.back, exact: true }).click();
        await expect(dialog.getByRole("heading", { name: copy.titles[1], exact: true })).toBeVisible();
        await dialog.getByRole("button", { name: copy.next, exact: true }).click();
      }
      if (index < copy.titles.length - 1) {
        const next = dialog.getByRole("button", { name: copy.next, exact: true });
        await next.scrollIntoViewIfNeeded();
        await expect(next).toBeInViewport();
        await next.click();
      }
    }
    await dialog.getByRole("button", { name: copy.tour, exact: true }).click();
    for (const target of ["add", "day", "settings", "savings", "dong"]) {
      await expect(dialog.locator(`[data-tour-spotlight="${target}"]`)).toBeVisible();
      await expect(dialog).toHaveCSS("outline-style", "none");
      const next = dialog.getByRole("button", { name: target === "dong" ? copy.tourDone : copy.tourNext, exact: true });
      await expect(next).toBeInViewport();
      await next.click();
    }
    await expect(dialog).toHaveCount(0);
    await page.goto("/app/settings");
    await page.getByRole("button", { name: copy.replay, exact: true }).click();
    await expect(dialog.getByRole("heading", { name: copy.titles[0], exact: true })).toBeVisible();
  });
}

test("SMS sheet focuses without a border and keeps input focus feedback", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /From bank SMS/ }).click();
  const dialog = page.getByRole("dialog", { name: "Bank SMS", exact: true });
  await expect(dialog).toBeFocused();
  await expect(dialog).toHaveCSS("outline-style", "none");
  await expect(dialog).toHaveCSS("border-top-width", "0px");
  const field = dialog.locator("textarea");
  await field.focus();
  await expect(field).toBeFocused();
  const focusedShadow = await field.evaluate((node) => getComputedStyle(node).boxShadow);
  expect(focusedShadow).not.toBe("none");
  await page.keyboard.press("Tab");
  const action = page.locator(":focus");
  await expect(action).toHaveCSS("outline-style", "none");
  expect(await action.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain("linear-gradient");
  await expect(field).not.toHaveCSS("box-shadow", focusedShadow);
});
