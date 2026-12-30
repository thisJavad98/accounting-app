import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, page, baseURL }) => {
  await context.addCookies([{ name: "dk_lang", value: "en", url: baseURL! }]);
  await page.addInitScript(() => {
    localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-30-spending");
  });
  await page.goto("/app");
});

test("edits date, account, money and classification and refreshes transaction filters", async ({ page }) => {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Add manually/ }).click();
  const editor = page.getByRole("dialog", { name: "Log a payment" });
  await expect(editor.getByRole("checkbox", { name: /Exclude from spending plan/ })).toHaveCount(0);
  await editor.getByRole("combobox", { name: "Currency", exact: true }).selectOption("USD");
  await editor.getByLabel("Amount", { exact: true }).fill("-12.34");
  await editor.getByLabel("Title", { exact: true }).fill("Synthetic studio lunch");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor.getByText("Enter a valid positive amount for this currency.")).toBeVisible();
  await editor.getByLabel("Amount", { exact: true }).fill("١٢٫٣٤");
  await editor.getByLabel("Date", { exact: true }).fill("2026-03-21");
  await editor.getByLabel("Time", { exact: true }).fill("13:07");
  await editor.getByRole("combobox", { name: "Account", exact: true }).selectOption("__new");
  await editor.getByLabel("Account name", { exact: true }).fill("Demo wallet");
  await editor.getByLabel("Bank (optional)").fill("بانک ملت");
  await editor.getByLabel("Description and notes").fill("Synthetic test data");
  await editor.getByRole("button", { name: "Eating out", exact: true }).click();
  await editor.getByText("Unnecessary", { exact: true }).click();
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);

  await page.getByRole("link", { name: "Search transactions" }).click();
  const search = page.getByRole("searchbox", { name: "Search transactions" });
  const count = page.getByTestId("transactions-count");
  await search.fill("mellat ١٢٫٣٤");
  await expect(count).toHaveText("1 transactions");
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("From date", { exact: true }).fill("2026-03-21");
  await page.getByLabel("Through date", { exact: true }).fill("2026-03-21");
  await page.getByLabel("Amount filter currency").selectOption("USD");
  await page.getByLabel("Minimum amount").fill("12");
  await page.getByRole("combobox", { name: "Transaction type", exact: true }).selectOption("expense");
  await page.getByRole("combobox", { name: "Source", exact: true }).selectOption("manual");
  await page.getByRole("combobox", { name: "Expense classification", exact: true }).selectOption("unnecessary");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(count).toHaveText("1 transactions");

  const row = page.getByRole("button", { name: /Synthetic studio lunch/ });
  await row.click();
  const edit = page.getByRole("dialog", { name: "Edit entry" });
  await expect(edit.getByRole("combobox", { name: "Currency", exact: true })).toHaveValue("USD");
  await expect(edit.getByLabel("Date", { exact: true })).toHaveValue("2026-03-21");
  await expect(edit.getByLabel("Time", { exact: true })).toHaveValue("13:07");
  await expect(edit.getByRole("combobox", { name: "Account", exact: true })).toHaveValue(/^acct_/);
  await expect(edit.getByRole("radio", { name: "Unnecessary" })).toBeChecked();
  await edit.getByRole("combobox", { name: "Currency", exact: true }).selectOption("IRT");
  await edit.getByLabel("Amount", { exact: true }).fill("14.67");
  await expect(edit.getByLabel("Amount", { exact: true })).toHaveValue("14");
  await edit.getByLabel("Amount", { exact: true }).fill("14670");
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(edit.getByText("The transaction and account currencies must be compatible.")).toBeVisible();
  await edit.getByRole("combobox", { name: "Account", exact: true }).selectOption("");
  await edit.getByText("Income", { exact: true }).click();
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(edit).toHaveCount(0);
  await expect(count).toHaveText("0 transactions");

  await page.getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(row).toContainText("14,670");
  await expect(row).toContainText("Toman");
  await row.click();
  await edit.getByRole("button", { name: "Delete", exact: true }).click();
  await edit.getByRole("button", { name: "Delete it?", exact: true }).click();
  await expect(count).toHaveText("0 transactions");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(count).toHaveText("1 transactions");
  await page.reload();
  await expect(row).toContainText("14,670");
});

test("bottom sheet traps keyboard focus and returns it to its trigger", async ({ page }) => {
  const add = page.getByRole("button", { name: "Add", exact: true });
  await add.focus();
  await add.click();
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name: "Close", exact: true });
  const manual = dialog.getByRole("button", { name: /Add manually/ });
  await close.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(manual).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();
});
