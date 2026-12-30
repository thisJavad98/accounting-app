import { expect, test } from "@playwright/test";
import { dialogue, lines, type CatLine } from "../../src/lib/cat-dialogue";

test.beforeEach(async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-30-spending");
    localStorage.setItem("dakhl:whats-new:portfolio-v1", "1");
  });
});

test("opt-in plan persists, both cats react, and the assistant can be disabled independently", async ({ page }) => {
  await page.goto("/app/settings");
  await page.getByRole("link", { name: /Spending plan/ }).click();
  const plan = page.getByRole("switch", { name: "Monthly spending limit" });
  await plan.click();
  const enable = page.getByRole("button", { name: "Enable spending plan" });
  await enable.click();
  await expect(page.locator("form").getByRole("alert")).toContainText("above zero");
  await page.getByLabel("Spending limit", { exact: true }).fill("۱۰۰۰");
  await page.getByRole("combobox").selectOption("strict");
  await enable.click();
  const assistant = page.getByRole("switch", { name: "Spending assistant" });
  await expect(assistant).not.toBeChecked();
  await assistant.click();
  await expect(page.locator("[data-cat=katayoun]")).toContainText("کتایونم");
  const intro = page.waitForResponse((res) => res.url().endsWith("eskandar-hello.mp3"));
  await page.getByRole("button", { name: "Eskandar" }).click();
  expect((await intro).ok()).toBeTruthy();
  await expect(page.locator("[data-cat=eskandar]")).toContainText("اسکندرم");
  await page.goto("/app");
  const card = page.locator('a[href="/app/settings/spending"]');
  await expect(card).toContainText("1,000");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Add manually/ }).click();
  const editor = page.getByRole("dialog", { name: "Log a payment" });
  await editor.getByLabel("Amount", { exact: true }).fill("750");
  await editor.getByLabel("Title", { exact: true }).fill("Lunch");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card).toContainText("250");
  await expect(card).toContainText("75%");
  const cat = page.locator("[data-cat=eskandar]");
  await expect(cat).toContainText("مراقب خرجات باش");
  await card.click();
  await assistant.click();
  await expect(cat).toHaveAttribute("data-bye", "true");
  await expect(cat).toHaveCount(0, { timeout: 8500 });
  await page.reload();
  await expect(assistant).not.toBeChecked();
  await expect(plan).toBeChecked();
  await plan.click();
  await expect(plan).not.toBeChecked();
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("the offline shell can open the plan and play Persian clips with reduced motion", async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/app");
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
  await context.setOffline(true);
  await page.goto("/app/settings/spending");
  await page.getByRole("switch", { name: "Monthly spending limit" }).click();
  await page.getByLabel("Spending limit", { exact: true }).fill("850");
  await page.getByRole("button", { name: "Enable spending plan" }).click();
  const audio = page.waitForResponse((res) => res.url().endsWith("/katayoun-hello.mp3"));
  await page.getByRole("switch", { name: "Spending assistant" }).click();
  const clip = await audio;
  expect(clip.fromServiceWorker()).toBe(true);
  expect(clip.ok()).toBe(true);
  const cat = page.locator("[data-cat=katayoun]");
  await expect(cat).toContainText("کتایونم");
  expect(await cat.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);

  const alternate = page.waitForResponse((res) => res.url().endsWith("/katayoun-hello-2.mp3"));
  await page.getByRole("button", { name: "Katayoun" }).click();
  await expect(cat).toContainText(lines.katayoun.hello[1]);
  expect((await alternate).fromServiceWorker()).toBe(true);

  const clips = (["katayoun", "eskandar"] as const).flatMap((name) =>
    (Object.keys(lines[name]) as CatLine[]).flatMap((line) =>
      [false, true].map((alternate) => dialogue(name, line, alternate)),
    ),
  );
  expect(new Set(clips.map((clip) => clip.text)).size).toBe(36);
  const sources = [...new Set(clips.map((clip) => clip.src))];
  expect(sources).toHaveLength(36);
  await page.evaluate(async (urls) => {
    const audio = new OfflineAudioContext(1, 1, 44100);
    for (const url of urls) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Missing offline clip ${url}`);
      const buffer = await audio.decodeAudioData(await response.arrayBuffer());
      if (buffer.duration < 1) throw new Error(`Incomplete clip ${url}`);
    }
  }, sources);
});

test("an expense can be excluded, saved and counted again on edit", async ({ page }) => {
  await page.goto("/app/settings/spending");
  await page.getByRole("switch", { name: "Monthly spending limit" }).click();
  await page.getByLabel("Spending limit", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Enable spending plan" }).click();
  await page.getByRole("switch", { name: "Spending assistant" }).click();
  await expect(page.locator("[data-cat=katayoun]")).toBeVisible();
  await page.goto("/app");
  const card = page.locator('a[href="/app/settings/spending"]');
  await expect(card).toContainText("Spent 0 of");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Add manually/ }).click();
  const dialog = page.getByRole("dialog");
  const option = dialog.getByRole("checkbox", { name: /Exclude from spending plan/ });
  await expect(option).not.toBeChecked();
  await dialog.getByText("Income", { exact: true }).click();
  await expect(option).toHaveCount(0);
  await dialog.getByText("Expense", { exact: true }).click();
  await dialog.getByLabel("Amount", { exact: true }).fill("400");
  await dialog.getByLabel("Title", { exact: true }).fill("Deposit");
  await option.check();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const row = page.getByRole("button", { name: /Deposit.*400/ });
  await expect(row).toBeVisible();
  await expect(card).toContainText("Spent 0 of");
  await expect(page.locator("[data-cat]")).toHaveCount(0);
  await page.reload();
  await row.click();
  await expect(option).toBeChecked();
  await option.uncheck();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card).toContainText("40%");
});

test("voice review keeps the choice separate for each expense without an assistant", async ({ page }) => {
  await page.goto("/app/settings/spending");
  await page.getByRole("switch", { name: "Monthly spending limit" }).click();
  await page.getByLabel("Spending limit", { exact: true }).fill("200000");
  await page.getByRole("button", { name: "Enable spending plan" }).click();
  await expect(page.getByRole("switch", { name: "Spending assistant" })).not.toBeChecked();
  await page.goto("/app");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /Voice expenses/ }).click();
  await page.getByRole("button", { name: "Enter text instead" }).click();
  await page.getByLabel("Transcript").fill("ناهار صد و پنجاه هزار تومن و تاکسی هشتاد هزار تومن");
  await page.getByRole("button", { name: "Find expenses" }).click();
  const choices = page.getByRole("checkbox", { name: /Exclude from spending plan/ });
  await expect(choices).toHaveCount(2);
  await choices.first().check();
  const confirm = page.getByRole("button", { name: "Confirm expense" });
  await confirm.first().click();
  await expect(choices).toHaveCount(1);
  await expect(choices).not.toBeChecked();
  await confirm.click();
  await expect(page.locator('a[href="/app/settings/spending"]')).toContainText("40%");
});
