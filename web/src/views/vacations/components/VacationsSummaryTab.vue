<template>
  <div v-click-outside="{
    handler: () => { detailsOpen = false; },
    closeConditional: () => detailsOpen && !editing,
  }" class="d-flex flex-column">
    <HREasyTableBase
      data-testid="vacations-summary-table"
      class="flex-grow-1 min-h-0 text-truncate"
      height="fill"
      item-key="employee"
      fixed-header
      :loading="loading"
      :loading-text="t('Загрузка_данных')"
      :no-data-text="t('Отсутствуют данные')"
      :headers="headers"
      :items="items"
      :row-props="rowProps"
      density="compact"
      multi-sort
      hover
      @click:row="onClickRow"
    >
      <template #[`item.upcomingVacation`]="{ item }">
        <span v-if="item.upcomingVacation">
          {{ formatDate(item.upcomingVacation.startDate) }} -
          {{ formatDate(item.upcomingVacation.endDate) }}
          ({{ t(`VACATION_STATUS_ENUM.${item.upcomingVacation.status}`) }})
        </span>
      </template>
    </HREasyTableBase>

    <v-navigation-drawer
      v-model="detailsOpen"
      location="right"
      temporary
      floating
      disable-route-watcher
      :scrim="false"
      :width="Math.min(width, 640)"
      :aria-label="selectedEmployee?.employeeDisplayName"
    >
      <v-toolbar density="comfortable" border="b">
        <v-toolbar-title>{{ selectedEmployee?.employeeDisplayName }}</v-toolbar-title>
        <v-btn v-if="canEdit && selectedEmployee" icon="mdi-plus" variant="text" color="primary"
          :aria-label="t('Добавить отпуск')"
          @click="emit('add', { id: selectedEmployee.employee, name: selectedEmployee.employeeDisplayName })" />
        <v-btn icon="mdi-close" variant="text" :aria-label="t('Закрыть')" @click="detailsOpen = false" />
      </v-toolbar>
      <v-table v-if="vacations.length" density="compact">
        <thead>
          <tr>
            <th scope="col">{{ t("Начало") }}</th>
            <th scope="col">{{ t("Окончание") }}</th>
            <th scope="col">{{ t("Количество дней") }}</th>
            <th scope="col">{{ t("Статус") }}</th>
            <th v-if="canEdit" scope="col"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="vacation in vacations" :key="vacation.id">
            <td>{{ formatDate(vacation.startDate) }}</td>
            <td>{{ formatDate(vacation.endDate) }}</td>
            <td>{{ vacation.daysNumber }}</td>
            <td>{{ t(`VACATION_STATUS_ENUM.${vacation.status}`) }}</td>
            <td v-if="canEdit">
              <v-btn icon="mdi-pencil-outline" variant="text" size="small"
                :aria-label="t('Редактировать')" @click="emit('edit', vacation)" />
            </td>
          </tr>
        </tbody>
      </v-table>
      <p v-else class="pa-4">{{ t("Отсутствуют данные") }}</p>
    </v-navigation-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useDisplay } from "vuetify";
import { ClickOutside as vClickOutside } from "vuetify/directives";
import { useI18n } from "vue-i18n";
import type { VDataTable } from "vuetify/components";
import HREasyTableBase from "@/components/shared/HREasyTableBase.vue";
import { formatDate } from "@/lib/datetime";
import { extractDataTableRow } from "@/lib/data-table";
import type { EmployeeVacationSummary } from "@/components/vacations/employeeVacationSummaryService";
import type { Vacation } from "@/services/vacation.service";
import type { Dict } from "@/services/employee.service";

const props = defineProps<{
  loading: boolean;
  canEdit: boolean;
  editing: boolean;
  headers: VDataTable["$props"]["headers"];
  items: EmployeeVacationSummary[];
}>();

const emit = defineEmits<{ add: [employee: Dict]; edit: [vacation: Vacation] }>();
const { t } = useI18n();
const { width } = useDisplay();
const detailsOpen = ref(false);
const selectedEmployee = ref<Pick<EmployeeVacationSummary, "employee" | "employeeDisplayName"> | null>(null);
const vacations = computed(() =>
  props.items.find((item) => item.employee === selectedEmployee.value?.employee)?.vacations ?? [],
);

function rowProps() {
  return {
    class: "cursor-pointer",
    tabindex: 0,
    onKeydown(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        (event.currentTarget as HTMLElement).click();
      }
    },
  };
}

function onClickRow(_event: Event, payload: unknown) {
  const row = extractDataTableRow<EmployeeVacationSummary>(payload);
  if (!row) {
    return;
  }
  selectedEmployee.value = row;
  detailsOpen.value = true;
}
</script>
