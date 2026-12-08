import { expect, test } from "@playwright/test";
import { mockAppRouteAuth, mockEmployeeDetailsApi } from "../support/app-mocked-api";
import { appPath } from "../support/navigation";

test("employee can see request duration and withdraw it or plan within an open year", async ({ page }) => {
  const year = 2027;
  await mockAppRouteAuth(page, []);
  await mockEmployeeDetailsApi(page);
  for (const endpoint of ["dict/projects", "overtimes/closed-periods", "article", "employee/skills", "techprofile/101"]) {
    await page.route(`**/api/v1/${endpoint}`, async route => route.fulfill({ json: [] }));
  }
  await page.route("**/api/v1/overtimes/101/report/*", async route => route.fulfill({ json: null }));
  let withdrawn = false;
  await page.route("**/api/v1/vacations/my", async route => route.fulfill({
    json: withdrawn ? [] : [{
      id: 1, year, status: "REQUESTED", daysNumber: 4, notes: "Test request",
      startDate: `${year}-02-01`, endDate: `${year}-02-05`,
    }],
  }));
  await page.route("**/api/v1/vacations/my/1", async route => {
    expect(route.request().method()).toBe("DELETE");
    withdrawn = true;
    await route.fulfill({ json: 1 });
  });
  await page.route("**/api/v1/vacations/planning-period", async route => route.fulfill({ json: [{ year }] }));
  await page.route(`**/api/v1/dict/calendar/not_working_days/${year}`, async route =>
    route.fulfill({ json: [`${year}-01-01`, `${year}-01-02`] }));
  await page.route(`**/api/v1/dict/calendar/days_not_included_in_vacations/${year}`, async route =>
    route.fulfill({ json: [`${year}-01-01`] }));

  await page.goto(appPath("/profile"));
  const row = page.getByRole("row").filter({ hasText: "Test request" });
  await expect(row.getByRole("cell", { name: "4", exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Отозвать" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Да", exact: true }).click();
  await expect(row).toHaveCount(0);

  await page.getByRole("button", { name: "Запланировать", exact: true }).click();
  await page.getByText(String(year), { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(`Запланировать отпуск на ${year} год`)).toBeVisible();
  await expect(dialog.getByText(/выбор даты|\d+ выбрано/i)).toHaveCount(0);
  await expect(dialog.locator(".v-date-picker-month__events")).toHaveCount(2);
  await expect(dialog.locator(".v-date-picker-month__events .bg-info")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Обозначения календаря" }).hover();
  await expect(page.getByRole("tooltip", { name: "Выходной или нерабочий день", exact: true })).toBeVisible();
  await expect(dialog.locator(".v-date-picker-month__day")
    .filter({ has: dialog.locator(`[data-v-date="${year}-01-09"]`) })
    .locator(".v-date-picker-month__events")).toHaveCount(0);
  await expect(dialog.locator(".v-date-picker-month__day--adjacent button").first()).toBeDisabled();

  const manual = dialog.getByRole("checkbox", { name: "Скорректировать количество дней вручную" });
  await manual.check();
  const mismatch = dialog.getByText(/^По календарю:/);
  await expect(mismatch).toHaveCount(0);
  const dialogSize = await dialog.locator(".v-card").evaluate(card => card.scrollHeight);
  await dialog.getByRole("slider").press("End");
  await expect(mismatch).toBeVisible();
  await expect.poll(async () => dialog.locator(".v-card").evaluate(card => card.scrollHeight)).toBe(dialogSize);
  await dialog.locator(`[data-v-date="${year}-01-20"]`).click();
  await expect(dialog.getByRole("button", { name: "Создать" })).toBeDisabled();
  await dialog.locator(`[data-v-date="${year}-01-24"]`).click();
  await expect(mismatch).toHaveText("По календарю: 5 · Вручную: 31");
  await manual.uncheck();
  await expect(dialog.getByText(`20.01.${year} - 24.01.${year} (5 дней)`, { exact: true })).toBeVisible();
  await expect(mismatch).toHaveCount(0);
});
