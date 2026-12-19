import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test.beforeEach(async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => localStorage.setItem("dakhl:onboarding:v1", "1"));
});

test("free launch reaches budget, goals, plus, and keeps the four-tab navigation", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByRole("link", { name: "Day", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Savings", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Reports", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toBeVisible();

  await page.goto("/app/reports/budget");
  await expect(page.getByRole("heading", { name: "Monthly budget" })).toBeVisible();
  await page.getByLabel("Set budget").fill("1000");
  await page.getByRole("button", { name: "Set budget" }).click();
  await expect(page.getByText("Recorded spending")).toBeVisible();

  await page.goto("/app/reports/savings/goals");
  await expect(page.getByRole("heading", { name: "Saving goal" })).toBeVisible();
  await page.getByPlaceholder("Saving goal").fill("Laptop");
  await page.getByPlaceholder("Target amount").fill("500");
  await page.getByRole("button", { name: "New goal" }).click();
  await expect(page.getByText("Laptop")).toBeVisible();

  await page.goto("/app/settings");
  await page.getByRole("link", { name: /Dakhl Plus/ }).click();
  await expect(page.getByRole("heading", { name: "Dakhl Plus" })).toBeVisible();
  await expect(page.locator("header").getByText("Free", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Categorization rules" })).toBeVisible();

  await page.goto("/app/reports/advanced");
  await expect(page.getByText("This capability is part of Dakhl Plus.")).toBeVisible();
});

test("plus-only recurring page explains the upgrade without blocking free navigation", async ({ page }) => {
  await page.goto("/app/reports/recurring");
  await expect(page.getByText("This capability is part of Dakhl Plus.")).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await page.goto("/app/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
});

test("plus page selects monthly billing by default and landing links to plus", async ({ page }) => {
  await page.goto("/app/settings/plus");
  await expect(page.getByRole("heading", { name: "Dakhl Plus" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Monthly" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Illustrative data").first()).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Discover Dakhl Plus" })).toHaveAttribute("href", "/app/settings/plus");
  await expect(page.getByText("Know before the due date whether you have enough money to pay.")).toBeVisible();
});

test("smart insights stay gated for free users", async ({ page }) => {
  await page.goto("/app/reports/insights");
  await expect(page.getByRole("heading", { name: "Smart insights" })).toBeVisible();
  await expect(page.getByText("This capability is part of Dakhl Plus.")).toBeVisible();
});
