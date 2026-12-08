<!--
  Planned vacations for the current employee.
-->
<template>
  <v-card>
    <v-card-item>
      <template #title>
        <span>{{ t("Планируемые отпуска") }}</span>
      </template>
      <template #append>
        <v-menu v-if="openedPeriods.length" location="bottom">
          <template #activator="{ props: menuProps }">
            <v-tooltip location="top">
              <template #activator="{ props: tooltipProps }">
                <v-btn
                  color="primary"
                  variant="outlined"
                  size="small"
                  :loading="loading"
                  v-bind="{ ...menuProps, ...tooltipProps }"
                >
                  {{ t("Запланировать") }}
                </v-btn>
              </template>
              <span>{{ t("Запланировать отпуск на будущий год") }}</span>
            </v-tooltip>
          </template>
          <v-list density="compact">
            <v-list-item
              v-for="period in openedPeriods"
              :key="period.year"
              @click="openRequestDialog(period.year)"
            >
              <v-list-item-title>{{ period.year }}</v-list-item-title>
            </v-list-item>
          </v-list>
        </v-menu>
      </template>
    </v-card-item>

    <v-card-text>
      <v-alert
        v-if="loadError"
        type="error"
        variant="tonal"
        border="start"
        class="mb-4"
      >
        {{ loadError }}
      </v-alert>
      <HREasyTableBase
        class="vacations-table"
        :loading="loading"
        :loading-text="t('Загрузка_данных')"
        :no-data-text="t('Отсутствуют данные')"
        :headers="headers"
        :items="filteredVacations"
        :height="filteredVacations.length > 8 ? 360 : undefined"
        fixed-header
        density="compact"
      >
        <template v-slot:[`item.startDate`]="{ item }">
          {{ formatDate(item.startDate) }}
        </template>
        <template v-slot:[`item.endDate`]="{ item }">
          {{ formatDate(item.endDate) }}
        </template>
        <template v-slot:[`item.status`]="{ item }">
          {{ t(`VACATION_STATUS_ENUM.${item.status}`) }}
        </template>
        <template v-slot:[`item.actions`]="{ item }">
          <v-btn
            v-if="vacationCanBeRejected(item)"
            variant="text"
            size="small"
            @click="openRejectDialog(item.id)"
          >
            {{ t("Отозвать") }}
          </v-btn>
        </template>
      </HREasyTableBase>
    </v-card-text>

    <v-dialog ref="initialFocusDialog1" @after-enter="focusDialog($refs.initialFocusDialog1)" v-model="requestDialogOpen" max-width="640">
      <v-card>
        <v-card-title>
          {{ t("Запланировать отпуск на X год", { year: requestAction.formData.year }) }}
        </v-card-title>
        <v-card-text>
          <request-vacations-form-fields :data="requestAction" :calendar-events="calendarEvents" />
          <v-alert
            v-if="requestError"
            type="error"
            variant="tonal"
            border="start"
            class="mt-4"
          >
            {{ requestError }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="requestAction.closeDialog">
            {{ t("Закрыть") }}
          </v-btn>
          <v-btn
            color="primary"
            :loading="requestLoading"
            :disabled="requestLoading || requestAction.formData.dates.length < 2"
            @click="submitRequest"
          >
            {{ t("Создать") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <confirm-delete-dialog
      :open="rejectDialogOpen"
      :title="t('Отозвать отпуск')"
      :message="t('Вы уверены, что хотите отозвать отпуск?')"
      :confirm-label="t('Да')"
      :cancel-label="t('Нет')"
      :loading="rejectLoading"
      :error-message="rejectError"
      @close="closeRejectDialog"
      @confirm="confirmReject"
    />
  </v-card>
</template>

<script setup lang="ts">
import { focusDialog } from "@/lib/dialog-focus";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import RequestVacationsFormFields from "@/components/vacations/RequestVacationsFormFields.vue";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog.vue";
import HREasyTableBase from "@/components/shared/HREasyTableBase.vue";
import {
  fetchMyVacations,
  openPlanningPeriods,
  rejectVacationRequest,
  type MyVacation,
  type VacPlanningPeriod,
} from "@/services/vacation.service";
import { formatDate } from "@/lib/datetime";
import { fetchNotWorkingDays } from "@/services/dict.service";
import { useRequestVacationAction } from "@/components/vacations/useRequestVacationAction";
import { errorUtils } from "@/lib/errors";
import { useVacationsDictionaries } from "@/components/vacations/useVacationsDictionaries";

const { t } = useI18n();

const headers = computed(() => [
  { title: t("Год"), key: "year" },
  { title: t("Начало"), key: "startDate" },
  { title: t("Окончание"), key: "endDate" },
  { title: t("Количество дней"), key: "daysNumber", align: "end" as const },
  { title: t("Статус"), key: "status" },
  { title: t("Примечание"), key: "notes" },
  { title: "", key: "actions", sortable: false, align: "end" as const },
]);

const loading = ref(false);
const vacations = ref<MyVacation[]>([]);
const openedPeriods = ref<VacPlanningPeriod[]>([]);
const requestAction = useRequestVacationAction();
const { daysNotIncludedInVacations, loadDaysNotIncluded } = useVacationsDictionaries();
const calendarEvents = ref<Record<string, string>>({});
const loadError = ref("");
const requestDialogOpen = computed({
  get: () => requestAction.open.value,
  set: (value) => {
    requestAction.open.value = value;
  },
});
const requestLoading = computed(() => requestAction.loading.value);
const requestError = computed(() => requestAction.error.value);

const rejectDialogOpen = ref(false);
const rejectLoading = ref(false);
const rejectError = ref("");
const rejectId = ref<number | null>(null);

const filteredVacations = computed(() =>
  vacations.value.filter((vacation) =>
    ["PLANNED", "REQUESTED"].includes(vacation.status),
  ),
);

onMounted(() => {
  fetchData().catch(() => undefined);
});

async function fetchData() {
  loading.value = true;
  loadError.value = "";
  try {
    const [periods, data] = await Promise.all([openPlanningPeriods(), fetchMyVacations()]);
    openedPeriods.value = periods;
    vacations.value = data.filter((item) => item.startDate && item.endDate);
  } catch (error) {
    loadError.value = errorUtils.shortMessage(error);
  } finally {
    loading.value = false;
  }
}

async function openRequestDialog(year: number) {
  loading.value = true;
  loadError.value = "";
  try {
    const [nonWorkingDays] = await Promise.all([fetchNotWorkingDays(year), loadDaysNotIncluded([year])]);
    const holidays = daysNotIncludedInVacations.value.filter((day) => day.startsWith(`${year}-`));
    calendarEvents.value = Object.fromEntries([
      ...nonWorkingDays.map((day) => [day, "info"]),
      ...holidays.map((day) => [day, "warning"]),
    ]);
    requestAction.setDaysNotIncluded(holidays);
    requestAction.openRequestVacationDialog(year);
  } catch (error) {
    loadError.value = errorUtils.shortMessage(error);
  } finally {
    loading.value = false;
  }
}

function vacationCanBeRejected(vacation: MyVacation): boolean {
  if (vacation.status !== "REQUESTED") {
    return false;
  }
  return openedPeriods.value.some((period) => period.year === vacation.year);
}

function openRejectDialog(id: number) {
  rejectId.value = id;
  rejectDialogOpen.value = true;
}

function closeRejectDialog() {
  rejectDialogOpen.value = false;
  rejectLoading.value = false;
  rejectError.value = "";
  rejectId.value = null;
}

async function confirmReject() {
  if (!rejectId.value || rejectLoading.value) {
    return;
  }
  rejectLoading.value = true;
  rejectError.value = "";
  try {
    await rejectVacationRequest(rejectId.value);
    closeRejectDialog();
    await fetchData();
  } catch (error) {
    rejectError.value = errorUtils.shortMessage(error);
  } finally {
    rejectLoading.value = false;
  }
}

async function submitRequest() {
  await requestAction.submit();
  if (!requestDialogOpen.value) {
    await fetchData();
  }
}
</script>
