import http from "@/lib/http";
import type { Dict, OfficeLocationDict } from "@/services/employee.service";

export interface DictItem extends Dict {
  active?: boolean;
}

export interface OfficeDict extends DictItem {
  primaryOffice: boolean;
}

export async function fetchNotWorkingDays(year: number): Promise<string[]> {
  const response = await http.get<string[]>(`v1/dict/calendar/not_working_days/${year}`);
  return response.data;
}

export async function fetchDaysNotIncludedInVacations(
  years: number[],
): Promise<string[]> {
  if (!years.length) {
    return [];
  }
  const response = await http.get<string[]>(
    `v1/dict/calendar/days_not_included_in_vacations/${years.join(",")}`,
  );
  return response.data;
}

export async function fetchDepartments(): Promise<DictItem[]> {
  const response = await http.get<DictItem[]>("v1/dict/departments");
  return response.data;
}

export async function fetchOrganizations(): Promise<DictItem[]> {
  const response = await http.get<DictItem[]>("v1/dict/organizations");
  return response.data;
}

export async function fetchPositions(): Promise<DictItem[]> {
  const response = await http.get<DictItem[]>("v1/dict/positions");
  return response.data;
}

export async function fetchLevels(): Promise<DictItem[]> {
  const response = await http.get<DictItem[]>("v1/dict/levels");
  return response.data;
}

export async function fetchOffices(): Promise<OfficeDict[]> {
  const response = await http.get<OfficeDict[]>("v1/dict/offices");
  return response.data;
}

export async function fetchOfficeLocations(): Promise<OfficeLocationDict[]> {
  const response = await http.get<OfficeLocationDict[]>("v1/dict/office_locations");
  return response.data;
}

export async function fetchBusinessAccounts(): Promise<DictItem[]> {
  const response = await http.get<DictItem[]>("v1/business_account");
  return response.data;
}
