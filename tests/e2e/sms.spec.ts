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
  const paste = page.getByRole("dialog", { name: "Got a bank SMS?" });
  await expect(paste).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
  expect(await page.locator("html").getAttribute("data-clipboard-reads")).toBeNull();
  await paste.getByRole("button", { name: "Read the SMS", exact: true }).click();

  const confirmation = page.getByRole("dialog", { name: "Bank SMS received" });
  await expect(confirmation).toBeVisible();
  await expect(confirmation.getByLabel("Amount", { exact: true })).toHaveValue("12505");
  await expect(confirmation.getByRole("combobox", { name: "Currency", exact: true })).toHaveValue("IRR");
  await expect(confirmation.getByLabel("Balance", { exact: true })).toHaveValue("44005");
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
