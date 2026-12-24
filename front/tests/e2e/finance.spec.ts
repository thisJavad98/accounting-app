import { expect, test, type Page } from "@playwright/test";
import { exportBackup } from "../../src/lib/backup";
import type { LivePriceItem, LivePrices } from "../../src/lib/tgju";
import type { Transaction } from "../../src/lib/types";

test.use({ serviceWorkers: "block" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
});

const at = new Date(2026, 8, 15, 12).getTime();
const fixtureEntry: Transaction = {
  id: "synthetic-expense",
  kind: "expense",
  amount: 2511,
  originalCurrency: "IRR",
  source: "manual",
  at,
  title: "Synthetic essentials",
  note: "",
  category: "food",
  bank: "",
  balance: null,
};
const backup = exportBackup({
  settings: { locale: "en", theme: "light", currency: "IRT", customCategories: [], favoriteCategories: [] },
  accounts: [
    { id: "synthetic-a", name: "Synthetic checking", bank: "", currency: "IRT" },
    { id: "synthetic-b", name: "Synthetic reserve", bank: "", currency: "IRT" },
  ],
  transactions: [
    fixtureEntry,
    { ...fixtureEntry, id: "synthetic-income", kind: "income", amount: 1500, originalCurrency: "IRT", title: "Synthetic salary", category: "salary" },
    { ...fixtureEntry, id: "synthetic-transfer", kind: "transfer", amount: 100, originalCurrency: "IRT", title: "Synthetic transfer", category: "transfer", fromAccount: "synthetic-a", toAccount: "synthetic-b" },
    { ...fixtureEntry, id: "synthetic-usd", amount: 15.07, originalCurrency: "USD", title: "Synthetic foreign expense" },
  ],
  holdings: [
    { id: "synthetic-holding-irt", kind: "cash", quantity: 500.1, costBasis: 500.1, currency: "IRT", at },
    { id: "synthetic-holding-usd", kind: "usd", quantity: 1.25, costBasis: 950000.1, currency: "IRT", at },
    { id: "synthetic-holding-eur", kind: "gold", quantity: 0.1, costBasis: 10, currency: "EUR", at },
  ],
}, new Date("2026-09-17T00:00:00Z"));

async function importFixture(page: Page) {
  await page.goto("/app/settings");
  await expect(page.getByRole("heading", { name: /^(Settings|تنظیمات)$/ })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "synthetic-finance.dakhl.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup),
  });
  const merge = page.getByRole("button", { name: /Merge backup|ادغام پشتیبان/ });
  await expect(merge).toBeVisible();
  await merge.click();
  await expect(merge).toBeHidden();
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
}

function financeValue(page: Page, label: string) {
  return page.getByText(label, { exact: true }).locator("..").locator("dd");
}

test("monthly reports separate currencies and preserve actuals after classification", async ({ page }) => {
  await page.route(/\/api\/prices\?/, (route) => route.fulfill({ status: 503, json: { error: "unavailable" } }));
  await importFixture(page);
  await page.goto("/app/reports/2026-09-01");
  await expect(page.getByRole("heading", { name: "Expense reduction scenario" })).toBeVisible();
  await expect(financeValue(page, "Actual expenses")).toHaveText(/251\s*Toman/i);
  await expect(financeValue(page, "Recorded net cash flow")).toHaveText(/1,249/i);
  await expect(financeValue(page, "Hypothetical savings")).toHaveText(/^0\s*Toman$/);
  await expect(page.getByText("Synthetic salary", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Unnecessary", exact: true }).click();

  await expect(financeValue(page, "Actual expenses")).toHaveText(/251/);
  await expect(financeValue(page, "Recorded net cash flow")).toHaveText(/1,249/i);
  await expect(financeValue(page, "Hypothetical savings")).toHaveText(/251/);
  await expect(financeValue(page, "Scenario net cash flow")).toHaveText(/1,500/i);
  await page.getByLabel("Target reduction in avoidable spending").selectOption("50");
  await expect(page.getByText("Projected reduction in a similar month").locator("..")).toContainText("126");
  await expect(page.getByRole("button", { name: /delete .*unnecessary/i })).toHaveCount(0);

  await page.getByLabel("Report currency").selectOption("USD");
  await expect(financeValue(page, "Actual expenses")).toHaveText(/15\.07/i);
  await expect(financeValue(page, "Recorded net cash flow")).toHaveText(/-15\.07/i);
  await expect(page.getByText("Synthetic foreign expense", { exact: true })).toBeVisible();
  await page.reload();
  await expect(financeValue(page, "Hypothetical savings")).toHaveText(/251/);
});

test("portfolio reports cash and quoted assets separately from unavailable valuations", async ({ page }) => {
  const item = (value: number): LivePriceItem => ({ value, change: 0, changePct: 0, direction: "flat", updatedAt: null });
  await page.route(/\/api\/prices\?/, async (route) => {
    const rial = new URL(route.request().url()).searchParams.get("currency") === "IRR";
    const scale = rial ? 10 : 1;
    const usd = rial ? 8000004 : 800000.4;
    const quote: LivePrices = {
      usd,
      usdt: 801000 * scale,
      gold18: 12000000 * scale,
      usdItem: item(usd),
      usdtItem: item(801000 * scale),
      gold18Item: item(12000000 * scale),
      usdUpdatedAt: null,
      usdtUpdatedAt: null,
      goldUpdatedAt: null,
      fetchedAt: Date.now(),
      ticker: [],
    };
    await route.fulfill({ json: quote });
  });
  await importFixture(page);
  await page.goto("/app/reports/savings");
  await expect(page.getByText("Total savings value", { exact: true }).locator("..")).toContainText("1,000,500");
  await expect(page.getByText("A compatible price is unavailable for some holdings.")).toBeVisible();
  await expect(page.getByText("Price unavailable", { exact: true })).toBeVisible();
  await expect(page.getByText("Prices last fetched", { exact: false })).toBeVisible();
  await page.goto("/app/settings");
  await page.getByRole("button", { name: /^(IRR|(Iranian )?rial)$/i }).click();
  await expect(page.getByRole("button", { name: /^(IRR|(Iranian )?rial)$/i })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/app/reports/savings");
  await expect(page.getByText("Total savings value", { exact: true }).locator("..")).toContainText("10,005,006");
  await expect(page.getByText("Price unavailable", { exact: true })).toBeVisible();
});
