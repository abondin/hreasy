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
  test("keeps the graph window through filtering, details, and tab switches", async ({ page }) => {
    await installUnhandledApiGuard(page);
    await mockAppRouteAuth(page, ["vacation_view"]);
    await mockVacationsManagementApi(page);
    const year = new Date().getFullYear();
    const requestedYears: string[] = [];
    await page.route(/\/api\/v1\/vacations\?/, async route => {
      const selectedYear = new URL(route.request().url()).searchParams.get("years[]") ?? "";
      requestedYears.push(selectedYear);
      await route.fulfill({ json: [{
        id: 1,
        employee: 101,
        employeeDisplayName: "Alex Morgan",
        startDate: `${selectedYear}-07-10`,
        endDate: `${selectedYear}-07-20`,
        year: Number(selectedYear),
        status: "PLANNED",
        daysNumber: 11,
      }] });
    });

    await page.goto(appPath(routes.vacations));
    const graph = page.getByTestId(selectors.vacationsTabTimeline);
    await graph.click();
    await expect(page.getByText("Ctrl + колёсико — масштаб")).toBeVisible();
    await expect(page.getByText("Компенсация", { exact: true })).toBeVisible();
    const bar = page.locator(".vis-item.vis-range");
    const barWidth = async () => (await bar.boundingBox())?.width ?? 0;
    await expect(bar).toBeVisible();
    const annualWidth = await barWidth();
    await bar.hover();
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -350);
    await page.keyboard.up("Control");
    await expect.poll(barWidth).toBeGreaterThan(annualWidth);
    const zoomedWidth = await barWidth();

    await page.getByTestId(selectors.vacationsFilterSearch).locator("input").fill("Morgan");
    await expect.poll(barWidth).toBeCloseTo(zoomedWidth, 0);
    await bar.click();
    const details = page.getByRole("dialog");
    await expect(details.getByText(`10.07.${year} - 20.07.${year}`)).toBeVisible();
    await details.getByRole("button", { name: "Закрыть" }).click();
    await page.getByTestId(selectors.vacationsTabSummary).click();
    await graph.click();
    await expect.poll(barWidth).toBeCloseTo(zoomedWidth, 0);
    expect(requestedYears).toEqual([String(year)]);

    await page.getByTestId(selectors.vacationsFilterYear).click();
    await page.getByRole("option", { name: String(year + 1), exact: true }).click();
    await expect.poll(barWidth).toBeCloseTo(annualWidth, 0);
    expect(requestedYears).toEqual([String(year), String(year + 1)]);

    const listTab = page.getByTestId(selectors.vacationsTabList);
    const startDate = page.getByRole("textbox", { name: "Дата начала отпуска" });
    const list = page.getByTestId(selectors.vacationsListTable);
    await listTab.click();
    await expect(list.getByText(`10.07.${year + 1}`, { exact: true })).toBeVisible();
    await startDate.click();
    await page.getByRole("button", { name: "Год", exact: true }).click();
    await page.getByRole("button", { name: "Применить", exact: true }).click();
    await expect(list.getByText(`10.07.${year + 1}`, { exact: true })).toHaveCount(0);

    await graph.click();
    await expect(startDate).toHaveCount(0);
    await expect(bar).toBeVisible();
    await listTab.click();
    await expect(startDate).toHaveValue(new RegExp(`01\\.01\\.${year}.*31\\.12\\.${year}`));
    await expect(list.getByText(`10.07.${year + 1}`, { exact: true })).toHaveCount(0);
  });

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
    await page.route("**/api/v1/vacations/101", async route => {
      expect(route.request().method()).toBe("POST");
      vacations.push({ ...vacations[0], ...route.request().postDataJSON(), id: 5 });
      await route.fulfill({ json: 5 });
    });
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
    await page.keyboard.press("Escape");

    await employee.press("Enter");
    await panel.getByRole("button", { name: "Добавить отпуск" }).click();
    await expect(editor.getByText("Добавление отпуска")).toBeVisible();
    await expect(editor.getByText("Alex Morgan", { exact: true })).toBeVisible();
    await editor.getByRole("textbox", { name: "Начало*" }).fill(`10.05.${year}`);
    await editor.getByRole("textbox", { name: "Окончание*" }).fill(`12.05.${year}`);
    await editor.getByRole("button", { name: "Создать" }).click();
    await expect(editor).toBeHidden();
    await expect(details.getByText(`10.05.${year}`, { exact: true })).toBeVisible();
  });

  test("renders list tab in real app shell and switches between vacation tabs without backend", async ({ page }) => {
    await installUnhandledApiGuard(page);
    await mockAppRouteAuth(page, appMockedAuthorities.vacations);
    await mockVacationsManagementApi(page);

    await page.goto(appPath(routes.vacations), { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId(selectors.vacationsView)).toBeVisible();
    await expect(page.getByTestId(selectors.vacationsFilterYear)).toBeVisible();
    await expect(page.getByTestId(selectors.vacationsFilterSearch)).toBeVisible();
    await expect(page.getByTestId(selectors.vacationsTabs).getByRole("tab")).toHaveText([
      "Сводная по сотрудникам", "График отпусков", "Все отпуска",
    ]);
    await expect(page.getByTestId(selectors.vacationsTabSummary)).toHaveAttribute("aria-selected", "true");

    await page.getByTestId(selectors.vacationsTabList).click();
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
    const names = (await summaryTable.locator("tbody tr td:first-child").allTextContents())
      .map((name) => name.trim()).filter(Boolean);
    expect(names.length).toBeGreaterThan(1);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "ru")));

    await page.getByTestId(selectors.vacationsTabTimeline).click();
    await expect(page.getByTestId(selectors.vacationsTabTimeline)).toHaveAttribute("aria-selected", "true");

    await page.getByTestId(selectors.vacationsTabList).click();
    await expect(listTable).toBeVisible();
  });
});
