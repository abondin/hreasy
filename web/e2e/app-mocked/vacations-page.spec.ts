import { expect, test } from "@playwright/test";
import {
  appMockedAuthorities,
  installUnhandledApiGuard,
  mockAppRouteAuth,
  mockVacationsManagementApi,
} from "../support/app-mocked-api";
import { appPath } from "../support/navigation";
import { selectors } from "../support/selectors";
import { routes } from "../support/test-data";
import {
  expectDocumentNotToScroll,
  expectTableToScroll,
} from "../support/test-helpers";

test.describe("App Mocked Vacations Page", () => {
  test("opens only the vacations counted in the summary without changing tabs or search", async ({ page }) => {
    await installUnhandledApiGuard(page);
    await mockAppRouteAuth(page, appMockedAuthorities.vacations);
    await mockVacationsManagementApi(page);
    const year = new Date().getFullYear();
    const vacations = ["PLANNED", "REQUESTED", "COMPENSATION", "CANCELED"].map((status, index) => ({
      id: index + 1,
      employee: 101,
      employeeDisplayName: "Alex Morgan",
      year,
      status,
      startDate: `${year}-0${index + 2}-01`,
      endDate: `${year}-0${index + 2}-05`,
      daysNumber: 5,
      notes: "",
      documents: "",
    }));
    await page.route(/\/api\/v1\/vacations\?/, route => route.fulfill({ json: vacations }));
    await page.route("**/api/v1/vacations/101/1", async route => {
      expect(route.request().method()).toBe("PUT");
      const { status } = route.request().postDataJSON();
      expect(status).toBe("TAKEN");
      vacations[0].status = status;
      await route.fulfill({ json: 1 });
    });

    await page.goto(appPath(routes.vacations));
    const search = page.getByTestId(selectors.vacationsFilterSearch).locator("input");
    await search.fill("Morgan");
    const tab = page.getByTestId(selectors.vacationsTabSummary);
    await tab.click();
    const table = page.getByTestId(selectors.vacationsSummaryTable);
    const panel = page.getByRole("navigation", { name: "Alex Morgan" });
    const details = panel.getByRole("table");
    const employee = table.getByRole("row").filter({ hasText: "Alex Morgan" });
    await expect(employee.getByRole("cell", { name: "2", exact: true })).toBeVisible();
    await employee.getByRole("cell", { name: "Alex Morgan", exact: true }).click();
    await expect(details.getByRole("row")).toHaveCount(3);
    await expect(details.getByText(`01.04.${year}`)).toHaveCount(0);
    const firstVacation = details.getByRole("row").filter({ hasText: `01.02.${year}` });
    await firstVacation.getByText(`01.02.${year}`, { exact: true }).click();
    await expect(panel).toBeInViewport();
    await firstVacation.getByRole("button", { name: "Редактировать" }).click();
    const editor = page.getByRole("dialog");
    await expect(editor.getByText("Изменение отпуска")).toBeVisible();
    await editor.locator(".v-select").filter({ has: page.getByRole("combobox", { name: "Статус" }) })
      .locator(".v-field").click({ timeout: 5000 });
    await page.getByRole("option", { name: "Отгулян", exact: true }).click({ timeout: 5000 });
    await editor.getByRole("button", { name: "Изменить" }).click();
    await expect(editor).toBeHidden();
    await expect(firstVacation.getByText("Отгулян", { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Закрыть" }).click();
    await expect(panel).not.toBeInViewport();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(search).toHaveValue("Morgan");

    await page.getByTestId("adaptive-filter-overflow").click();
    await page.getByRole("button", { name: "Очистить Статус" }).click({ timeout: 5000 });
    await tab.click();
    await expect(employee.getByRole("cell", { name: "20", exact: true })).toBeVisible();
    await employee.press("Enter");
    await expect(details.getByRole("row")).toHaveCount(5);
    await expect(details.getByText("Отменён", { exact: true })).toBeVisible();
    await tab.click();
    await expect(panel).not.toBeInViewport();
    await employee.press("Enter");
    await expect(panel).toBeInViewport();
    await page.getByTestId(selectors.vacationsFilterYear).click({ timeout: 5000 });
    await expect(panel).not.toBeInViewport();
    await expect(employee).toBeVisible();
  });

  test("renders list tab in real app shell and switches between vacation tabs without backend", async ({ page }) => {
    await installUnhandledApiGuard(page);
    await mockAppRouteAuth(page, appMockedAuthorities.vacations);
    await mockVacationsManagementApi(page);

    await page.goto(appPath(routes.vacations), { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId(selectors.vacationsView)).toBeVisible();
    await expect(page.getByTestId(selectors.vacationsFilterYear)).toBeVisible();
    await expect(page.getByTestId(selectors.vacationsFilterSearch)).toBeVisible();

    const listTable = page.getByTestId(selectors.vacationsListTable);
    await expect(listTable).toBeVisible();
    await expectTableToScroll(listTable);
    await expectDocumentNotToScroll(page);
    await expect(listTable.locator(".v-data-table-header__sort-badge")).toHaveCount(0);
    await listTable.getByRole("columnheader", { name: "Начало", exact: true }).click();
    await expect(listTable.getByRole("columnheader", { name: "Начало 1", exact: true }))
      .toHaveAttribute("aria-sort", "ascending");

    await page.getByTestId(selectors.vacationsTabSummary).click();
    const summaryTable = page.getByTestId(selectors.vacationsSummaryTable);
    await expect(summaryTable).toBeVisible();
    await expect(summaryTable.locator(".v-data-table-header__sort-badge")).toHaveCount(0);

    await page.getByTestId(selectors.vacationsTabTimeline).click();
    await expect(page.getByTestId(selectors.vacationsTabTimeline)).toHaveAttribute("aria-selected", "true");

    await page.getByTestId(selectors.vacationsTabList).click();
    await expect(listTable).toBeVisible();
  });
});
