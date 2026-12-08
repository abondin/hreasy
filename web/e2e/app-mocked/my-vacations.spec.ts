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
  await expect(dialog.locator(".v-date-picker-month__events")).toHaveCount(2);
  await expect(dialog.locator(".v-date-picker-month__day--adjacent button").first()).toBeDisabled();

  const manual = dialog.getByRole("checkbox", { name: "Скорректировать количество дней вручную" });
  await manual.check();
  await dialog.getByRole("slider").press("End");
  await dialog.locator(`[data-v-date="${year}-01-20"]`).click();
  await expect(dialog.getByRole("button", { name: "Создать" })).toBeDisabled();
  await dialog.locator(`[data-v-date="${year}-01-24"]`).click();
  await expect(dialog.getByText("Дней в заявке (вручную): 31")).toBeVisible();
  await expect(dialog.getByText("По календарю для этих дат: 5. Сверьте ручное значение.")).toBeVisible();
  await manual.uncheck();
  await expect(dialog.getByText("Количество дней отпуска: 5")).toBeVisible();
});
