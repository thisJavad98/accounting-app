import { expect, test } from "@playwright/test";
import { deflateSync } from "fflate";

function encode(value: unknown): string {
  const bytes = deflateSync(new TextEncoder().encode(JSON.stringify(value)), { level: 9 });
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `z${btoa(binary)}`;
}

test("first launch shows onboarding and can switch theme and language", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: /You control what you record/ })).toBeVisible();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dakhl was updated" })).toBeVisible();
  await page.getByRole("button", { name: "Got it", exact: true }).click();
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "فارسی", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "تنظیمات" })).toBeVisible();
});

test("legacy cookie records migrate once and survive reload", async ({ page, context, baseURL }) => {
  const payload = encode([["legacy-keep", 0, 1800, 1_773_000_000, "Synthetic bread", "", "food", "ملت", null]]);
  await context.addCookies([
    { name: "dk_lang", value: "en", url: baseURL! },
    { name: "dk_cur", value: "IRT", url: baseURL! },
    { name: "dk_tn", value: "1", url: baseURL! },
    { name: "dk_t0", value: payload, url: baseURL! },
  ]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
  await page.goto("/app/transactions");
  await expect(page.getByText("Synthetic bread", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Synthetic bread", { exact: true })).toHaveCount(1);
});

test("exported backup restores the same synthetic totals after a merge", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-24-background-notifications");
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Add manually/ }).click();
  const editor = page.getByRole("dialog", { name: "Log a payment" });
  await editor.getByLabel("Amount", { exact: true }).fill("42");
  await editor.getByLabel("Title", { exact: true }).fill("Synthetic backup row");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);

  await page.goto("/app/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  const file = await download;
  const path = await file.path();
  expect(path).toBeTruthy();

  await page.getByRole("button", { name: "Erase all data" }).click();
  await expect(page.getByText("Clear all transactions?")).toBeVisible();
  await page.getByRole("button", { name: "Erase all data" }).click();
  await expect(page.getByText("All data erased")).toBeVisible();
  await page.goto("/app/transactions");
  await expect(page.getByText("Synthetic backup row", { exact: true })).toHaveCount(0);

  await page.goto("/app/settings");
  await page.locator('input[type="file"]').setInputFiles(path!);
  await expect(page.getByRole("button", { name: "Merge backup" })).toBeVisible();
  await page.getByRole("button", { name: "Merge backup" }).click();
  await expect(page.getByText(/Added \d+ records/)).toBeVisible();
  await page.goto("/app/transactions");
  await expect(page.getByText("Synthetic backup row", { exact: true })).toBeVisible();
});
