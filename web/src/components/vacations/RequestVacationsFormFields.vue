<!--
  Form fields for requesting or updating planned vacations.
-->
<template>
  <div class="d-flex flex-column ga-3">
    <v-date-picker
      tabindex="-1"
      data-dialog-initial-focus
      v-model="pickerRange"
      :min="`${data.formData.year}-01-01`"
      :max="`${data.formData.year}-12-31`"
      :events="nonWorkingDays"
      event-color="info"
      multiple="range"
      hide-header
      :first-day-of-week="1"
      show-adjacent-months
      width="100%"
      max-width="100%"
    />
    <div class="d-flex align-center ga-2 text-body-2">
      <span v-if="formattedDates" class="text-medium-emphasis"
        :class="!manualDays && daysNumber > 28 ? 'text-warning' : undefined">
        {{ formattedDates }}<template v-if="!manualDays"> ({{ t("vacationDayCount", daysNumber) }})</template>
      </span>
      <span v-else class="text-error">
        {{ t("Выберите даты") }}
      </span>
      <v-tooltip :text="t('Выходной или нерабочий день')" location="top" open-on-click>
        <template #activator="{ props: tooltipProps }">
          <v-btn v-bind="tooltipProps" icon="mdi-information-outline" color="info"
            variant="text" density="compact" size="x-small" :aria-label="t('Обозначения календаря')" />
        </template>
      </v-tooltip>
    </div>

    <div
        v-if="manualDays"
        class="text-body-2 text-no-wrap"
        :class="{ 'text-warning': daysMismatch || (formattedDates && daysNumber > 28) }"
        aria-live="polite"
    >
      <template v-if="daysMismatch">
        {{ t("По календарю: {calculated} · Вручную: {entered}", {
          calculated: calculatedDays,
          entered: daysNumber,
        }) }}
      </template>
      <template v-else>
        {{ t("Дней в заявке (вручную)") }}:
        {{ formattedDates ? daysNumber : "—" }}
      </template>
    </div>

    <v-checkbox
      v-model="manualDays"
      density="compact"
      class="mt-2"
      :label="t('Скорректировать количество дней вручную')"
      @update:model-value="handleManualToggle"
    />

    <v-slider
      v-if="manualDays"
      v-model="daysNumber"
      min="0"
      max="31"
      step="1"
      thumb-label="always"
      :label="t('Количество дней')"
    />

    <v-textarea
        v-model="notes"
        rows="3"
        :label="t('Примечание')"
        :counter="255"
        :rules="[validateLength]"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { useI18n } from "vue-i18n";
import type { RequestVacationAction } from "@/components/vacations/useRequestVacationAction";
import { addDays, formatDateOnly, parseDateOnly } from "@/lib/vacation-dates";

const props = defineProps<{
  data: RequestVacationAction;
  nonWorkingDays: string[];
}>();

const {t} = useI18n();
const draftDates = ref<string[]>([]);

watch(
  () => props.data.formData.dates,
  (value) => {
    draftDates.value = expandBoundaryRange(value);
  },
  { immediate: true },
);

const formattedDates = computed(() => props.data.formattedDates());
const calculatedDays = computed(() => props.data.calculatedDaysNumber());
const manualDays = computed({
  get: () => props.data.daysNumberSetManually.value,
  set: (value: boolean | null) => {
    props.data.setDaysNumberManually(Boolean(value));
  },
});
const daysNumber = computed({
  get: () => props.data.formData.daysNumber,
  set: (value: number) => {
    props.data.setDaysNumber(value);
  },
});
const daysMismatch = computed(() =>
  manualDays.value && calculatedDays.value !== null && calculatedDays.value !== daysNumber.value,
);
const notes = computed({
  get: () => props.data.formData.notes,
  set: (value: string) => {
    props.data.setNotes(value);
  },
});

const pickerRange = computed({
  get: () =>
    draftDates.value
      .map((value) => (value ? parseDateOnly(value) : null))
      .filter((value): value is Date => Boolean(value)),
  set: (value: Date[] | null) => {
    draftDates.value = normalizeSelection(value);
    props.data.setDates(normalizeBoundaryRange(draftDates.value));
    props.data.datesUpdated();
  },
});

function normalizeSelection(value: unknown): string[] {
  const asArray = Array.isArray(value) ? value : [];
  return asArray
    .map((item) => normalizeToIsoDate(item))
    .filter((item): item is string => Boolean(item))
    .sort((left, right) => left.localeCompare(right))
    .filter((item, index, arr) => index === 0 || item !== arr[index - 1]);
}

function normalizeBoundaryRange(value: unknown): string[] {
  const normalized = normalizeSelection(value);
  if (normalized.length === 0) {
    return [];
  }
  if (normalized.length === 1) {
    const single = normalized[0];
    return single ? [single] : [];
  }
  const start = normalized[0];
  const end = normalized[normalized.length - 1];
  if (!start || !end) {
    return [];
  }
  return [start, end];
}

function normalizeToIsoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatDateOnly(value);
  }
  if (typeof value === "string") {
    const parsed = parseDateOnly(value);
    return parsed ? formatDateOnly(parsed) : null;
  }
  return null;
}

function buildRangeSelection(start: Date, end: Date): string[] {
  const from = start <= end ? start : end;
  const to = start <= end ? end : start;
  const dates: string[] = [];
  for (let cursor = new Date(from); cursor <= to; cursor = addDays(cursor, 1)) {
    dates.push(formatDateOnly(cursor));
  }
  return dates;
}

function expandBoundaryRange(value: unknown): string[] {
  const boundary = normalizeBoundaryRange(value);
  if (boundary.length !== 2) {
    return boundary;
  }
  const start = parseDateOnly(boundary[0]);
  const end = parseDateOnly(boundary[1]);
  if (!start || !end) {
    return boundary;
  }
  return buildRangeSelection(start, end);
}


function handleManualToggle(value: boolean | null) {
  if (!value) {
    props.data.updateDaysNumber();
  }
}

function validateLength(value: string | null): true | string {
  if (!value || value.length <= 255) {
    return true;
  }
  return t("Не более N символов", {n: 255});
}
</script>
