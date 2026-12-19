import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => localStorage.setItem("dakhl:onboarding:v1", "1"));
  await page.goto("/app");
});

test("opens planner pages and creates an account, budget, goal, and tag", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.getByRole("link", { name: "Plan", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Financial plan" })).toBeVisible();

  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  await page.getByPlaceholder("Name").fill("Demo cash");
  await page.getByRole("button", { name: "New account" }).click();
  await expect(page.getByRole("link", { name: /Demo cash/ })).toBeVisible();

  await page.goto("/app/budgets");
  await page.getByPlaceholder("Name").fill("Food cap");
  await page.getByPlaceholder("Amount").fill("200");
  await page.getByRole("button", { name: "New budget" }).click();
  await expect(page.getByRole("heading", { name: "Food cap" })).toBeVisible();

  await page.goto("/app/goals");
  await page.getByPlaceholder("Name").fill("Trip");
  await page.getByPlaceholder("Amount", { exact: true }).fill("500");
  await page.getByPlaceholder("Starting amount").fill("50");
  await page.getByRole("button", { name: "New goal" }).click();
  await expect(page.getByRole("heading", { name: "Trip" })).toBeVisible();

  await page.goto("/app/tags");
  await page.getByPlaceholder("Name").fill("Work trip");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Work trip")).toBeVisible();
});

test("quick add menu offers expense, income, transfer, and SMS", async ({ page }) => {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /Add expense/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Add income/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Transfer/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /From bank SMS/ })).toBeVisible();
});
