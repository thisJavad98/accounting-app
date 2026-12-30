import { expect, test } from "@playwright/test";
import { exportBackup } from "../../src/lib/backup";
import { DEFAULT_SETTINGS } from "../../src/lib/records";

test.use({
  serviceWorkers: "block",
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      // Headless Chromium can stall opening its fake microphone on macOS.
      ...(process.platform === "darwin" ? ["--disable-features=AudioServiceOutOfProcess"] : []),
    ],
  },
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-30-spending");
  });
});

test("reviews Persian microphone results and only debits confirmed expenses", async ({ page }) => {
  const backup = exportBackup({
    settings: DEFAULT_SETTINGS, holdings: [],
    accounts: [{ id: "card", name: "کارت خرید", bank: "ملت", currency: "IRR" }],
    transactions: [{
      id: "balance", bank: "ملت", accountId: "card", kind: "transfer", category: "transfer",
      source: "manual", smsBalanceOnly: true, amount: 0, originalCurrency: "IRR",
      at: Date.now() - 60000, balance: 10000000, title: "", note: "",
    }],
  });
  await page.goto("/app/settings");
  await page.locator('input[type="file"]').setInputFiles({
    name: "voice.dakhl.json", mimeType: "application/json", buffer: Buffer.from(backup),
  });
  await page.getByRole("button", { name: /ادغام پشتیبان/ }).click();
  await expect(page.getByRole("button", { name: /ادغام پشتیبان/ })).toBeHidden();
  await page.route("**/api/voice/transcribe", (route) => {
    expect(route.request().postDataBuffer()?.subarray(0, 4).toString()).toBe("RIFF");
    return route.fulfill({ json: { text: "ناهار صد و پنجاه هزار تومن از بانک ملت و تاکسی هشتاد هزار تومن از بانک ملی" } });
  });
  await page.goto("/app");
  const add = page.getByRole("button", { name: "افزودن", exact: true });
  await add.click();
  await page.getByRole("button", { name: /ثبت صوتی خرج/ }).click();
  await page.getByRole("button", { name: "شروع ضبط" }).click();
  const stop = page.getByRole("button", { name: /پایان ضبط/ });
  await expect(stop).toBeVisible();
  await page.waitForTimeout(1400);
  await stop.click();
  const sheet = page.getByRole("dialog", { name: "بررسی خرج‌ها" });
  await expect(sheet.getByRole("group")).toHaveCount(2);
  await expect(sheet.locator("audio")).toHaveJSProperty("readyState", 4);
  const lunch = sheet.getByRole("group", { name: "ناهار" });
  await expect(lunch.getByRole("combobox", { name: "بانک", exact: true })).toHaveValue("account:card");
  await expect(lunch).toContainText("۸۵۰٬۰۰۰");
  await expect(page.getByText("۱٬۰۰۰٬۰۰۰", { exact: true }).first()).toBeVisible();
  await lunch.getByLabel("مبلغ", { exact: true }).fill("۱۶۰۰۰۰");
  await lunch.getByRole("button", { name: "تأیید و ثبت" }).click();
  await expect(lunch).toHaveCount(0);
  await sheet.getByRole("button", { name: "کنار گذاشتن خرج" }).click();
  await page.reload();
  await expect(page.getByText("ناهار", { exact: true })).toHaveCount(1);
  await expect(page.getByText("تاکسی", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /ملت.*برآوردی/ })).toContainText("۸۴۰٬۰۰۰");
});

test("manual transcript fallback allows corrections and dismissal without saving", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.goto("/app");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /Voice expenses/ }).click();
  await page.getByRole("button", { name: "Enter text instead" }).click();
  await page.getByLabel("Transcript").fill("نان");
  await page.getByRole("button", { name: "Find expenses" }).click();
  await expect(page.getByText(/No amount found/)).toBeVisible();
  await page.getByLabel("Transcript").fill("نان بیست هزار تومان از بانک ناشناس");
  await page.getByRole("button", { name: "Find expenses" }).click();
  await expect(page.getByRole("button", { name: "Confirm expense" })).toBeDisabled();
  await page.getByRole("combobox", { name: "Bank", exact: true }).selectOption("");
  await expect(page.getByRole("button", { name: "Confirm expense" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByText("نان", { exact: true })).toHaveCount(0);
});
