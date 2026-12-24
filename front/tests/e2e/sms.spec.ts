import { expect, test, type Page } from "@playwright/test";

const reference = "SMOKEREF99881";
const message = [
  "Test Bank",
  "Withdrawal 12,505 IRR",
  "Balance 44,005 IRR",
  "Account ****1234",
  "2026-03-03 14:39:51",
  `Tracking ${reference}`,
].join("\n");
const entryTitle = "Synthetic SMS smoke transaction";

async function openSmsInput(page: Page) {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const chooser = page.getByRole("dialog");
  await chooser.getByRole("button", { name: /From bank SMS/ }).click();
  const dialog = page.getByRole("dialog", { name: "Bank SMS", exact: true });
  await dialog.getByLabel("SMS text").fill(message);
  await dialog.getByRole("button", { name: "Read SMS", exact: true }).click();
}

test("clipboard import requires review, preserves rial fields and deduplicates after reload", async ({ context, page, baseURL }) => {
  if (!baseURL) throw new Error("This test needs a local app base URL.");
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL }]);
  await context.addInitScript((text) => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
    Object.defineProperty(navigator, "clipboard", {
      value: {
        readText: async () => {
          document.documentElement.dataset.clipboardReads = "1";
          return text;
        },
      },
    });
  }, message);

  const payloads: string[] = [];
  page.on("request", (request) => payloads.push(`${request.url()} ${request.postData() ?? ""}`));
  page.on("console", (event) => payloads.push(event.text()));
  await page.goto("/app#paste-sms");
  const paste = page.getByRole("dialog", { name: "Bank SMS arrived" });
  await expect(paste).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
  expect(await page.locator("html").getAttribute("data-clipboard-reads")).toBeNull();
  await paste.getByRole("button", { name: "Read the SMS", exact: true }).click();

  const confirmation = page.getByRole("dialog", { name: "Bank SMS received" });
  await expect(confirmation).toBeVisible();
  await expect(confirmation.getByLabel("Amount", { exact: true })).toHaveValue("12,505");
  await expect(confirmation.getByRole("combobox", { name: "Currency", exact: true })).toHaveValue("IRR");
  await expect(confirmation.getByLabel("Balance", { exact: true })).toHaveValue("44,005");
  await expect(confirmation.getByRole("combobox", { name: "Balance currency", exact: true })).toHaveValue("IRR");
  await expect(confirmation.getByLabel("Date", { exact: true })).toHaveValue("2026-03-03");
  await expect(confirmation.getByLabel("Time", { exact: true })).toHaveValue("14:39");
  await expect(confirmation.getByText("1234", { exact: true })).toBeVisible();
  await confirmation.getByRole("button", { name: "Reject", exact: true }).click();

  await openSmsInput(page);
  await expect(confirmation).toBeVisible();
  await confirmation.getByLabel("Title", { exact: true }).fill(entryTitle);
  await confirmation.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(confirmation).toBeHidden();
  await page.reload();

  await openSmsInput(page);
  await expect(page.getByText("This SMS is already saved", { exact: true })).toBeVisible();
  await expect(confirmation).toBeHidden();
  await page.goto("/app/transactions");
  await expect(page.getByText(entryTitle, { exact: true })).toHaveCount(1);
  expect(payloads.some((payload) => payload.includes(reference))).toBe(false);
});

test("the iPhone guide tests the offline-capable import path without writing records", async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/app/settings/sms-ios");
  await expect(page.getByRole("heading", { name: "Connect bank SMS to Dakhl" })).toBeVisible();
  const installLink = page.getByRole("link", { name: "Get the Dakhl Shortcut" });
  if (await installLink.count()) {
    await expect(installLink).toHaveAttribute("href", /^https:\/\/www\.icloud\.com\/shortcuts\/[a-f0-9]{32}$/);
  } else {
    await expect(page.getByRole("button", { name: "Get the Dakhl Shortcut" })).toBeDisabled();
  }
  await page.getByRole("button", { name: /Turn on Automation/ }).click();
  await expect(page.getByText(/both must match/)).toBeVisible();
  await expect(page.getByText(/Confirm Before Run/)).toBeVisible();
  await page.getByRole("button", { name: /Test the import/ }).click();
  await page.getByRole("button", { name: "Test with sample" }).click();
  await expect(page.getByText(/Import test passed/)).toBeVisible();
  await page.getByRole("button", { name: "Copy sample and open import" }).click();
  await expect(page).toHaveURL(/\/app\/sms-import$/);
  await page.getByRole("button", { name: "Paste from clipboard" }).click();
  await expect(page.getByText(/Import test passed/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Import bank SMS" })).toBeVisible();
  await page.getByLabel("Paste manually").fill("بانک ملت\nبرداشت 2,600,000 ریال\n2026/03/21 10:30");
  await page.getByRole("button", { name: "Read SMS", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "Bank SMS received" });
  await expect(dialog.getByText("Bank Mellat", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel("Amount", { exact: true })).toHaveValue("2,600,000");
  await dialog.getByRole("button", { name: "Reject" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(dialog).toHaveCount(0);

  await page.getByLabel("Paste manually").fill("بانک ملی\nخرید ناموفق: ۱۰۰٬۰۰۰ ریال");
  await page.getByRole("button", { name: "Read SMS", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "does not report a completed payment" })).toBeVisible();
  await expect(dialog).toHaveCount(0);

  await page.evaluate(() => navigator.clipboard.writeText("بانک ملت\nموجودی: 500 ریال\nحساب ****0000\n2026/03/21 10:30"));
  await page.getByRole("button", { name: "Paste from clipboard" }).click();
  dialog = page.getByRole("dialog", { name: "Bank SMS received" });
  await expect(dialog.getByText("This bank is new, so its balance will be added to the balances list.")).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.evaluate(() => navigator.clipboard.writeText("بانک ملت\nموجودی: 800 ریال\nحساب ****0000\n2026/03/21 11:00"));
  await page.getByRole("button", { name: "Paste from clipboard" }).click();
  dialog = page.getByRole("dialog", { name: "Bank SMS received" });
  await expect(dialog.getByText("This bank is already in the balances list. Only that bank balance will be updated.")).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Bank account balances" })).toBeVisible();
  await expect(page.getByText("بانک ملت", { exact: true })).toHaveCount(1);

  const rows = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("dakhl");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<{ smsBalanceOnly: boolean; smsImportMethod: string; bank: string; balance: number | null }[]>((resolve, reject) => {
        const request = db.transaction("transactions").objectStore("transactions").getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  });
  expect(rows).toHaveLength(2);
  expect(rows.every((row) => row.smsBalanceOnly && row.smsImportMethod === "shortcut")).toBe(true);
  expect(new Set(rows.map((row) => row.bank)).size).toBe(1);
});
