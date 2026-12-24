import { expect, test } from "@playwright/test";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function openReceipt(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /From a receipt/ }).click();
}

test("receipt import requires review, saves after confirm, and rejects duplicates", async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
  await page.goto("/app");

  await openReceipt(page);
  const sheet = page.getByRole("dialog", { name: "Payment receipt" });
  await expect(sheet).toBeVisible();
  await sheet.locator('input[type="file"]').first().setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: png });
  await sheet.getByRole("button", { name: "Read receipt", exact: true }).click();

  const review = page.getByRole("dialog", { name: "Review receipt" });
  await expect(review).toBeVisible();
  await expect(review.getByLabel("Amount", { exact: true })).toHaveValue("1,250,000");
  await expect(review.getByRole("combobox", { name: "Currency", exact: true })).toHaveValue("IRR");
  await expect(review.getByLabel("Date", { exact: true })).toHaveValue("2026-03-03");
  await expect(review.getByLabel("Time", { exact: true })).toHaveValue("14:39");
  await review.getByLabel("Title", { exact: true }).fill("Synthetic receipt lunch");
  await review.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(review).toBeHidden();

  await page.goto("/app/transactions");
  await expect(page.getByText("Synthetic receipt lunch", { exact: true })).toHaveCount(1);

  await page.goto("/app");
  await openReceipt(page);
  await page.getByRole("dialog", { name: "Payment receipt" }).locator('input[type="file"]').first()
    .setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Read receipt", exact: true }).click();
  await expect(page.getByText("This receipt is already saved.", { exact: true })).toBeVisible();
});

test("Persian receipt review shows extracted fields before save", async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "fa", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
  await page.goto("/app");

  await page.getByRole("button", { name: "افزودن", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /از روی رسید/ }).click();
  const sheet = page.getByRole("dialog", { name: "رسید پرداخت" });
  await expect(sheet).toBeVisible();
  await sheet.locator('input[type="file"]').first().setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: png });
  await sheet.getByRole("button", { name: "خواندن رسید", exact: true }).click();

  const review = page.getByRole("dialog", { name: "بررسی رسید" });
  await expect(review).toBeVisible();
  await expect(review.getByLabel("مبلغ", { exact: true })).toHaveValue("۱٬۲۵۰٬۰۰۰");
  await expect(review.getByRole("combobox", { name: "واحد پول", exact: true })).toHaveValue("IRR");
  await expect(review.getByLabel("تاریخ", { exact: true })).toHaveValue("۱۴۰۴/۱۲/۱۲");
  await expect(review.getByLabel("زمان", { exact: true })).toHaveValue("۱۴:۳۹");
  await review.getByLabel("عنوان", { exact: true }).fill("ناهار رسید آزمایشی");
  await review.getByRole("button", { name: "تأیید و ثبت", exact: true }).click();
  await expect(review).toBeHidden();

  await page.goto("/app/transactions");
  await expect(page.getByText("ناهار رسید آزمایشی", { exact: true })).toHaveCount(1);
});

test("failed receipts are not saved", async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
  await page.goto("/app");
  await openReceipt(page);
  const sheet = page.getByRole("dialog", { name: "Payment receipt" });
  await sheet.locator('input[type="file"]').first().setInputFiles({
    name: "failed-receipt.png",
    mimeType: "image/png",
    buffer: png,
  });
  await sheet.getByRole("button", { name: "Read receipt", exact: true }).click();
  await expect(sheet.getByText("This receipt failed and will not be saved.")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Review receipt" })).toHaveCount(0);
});
