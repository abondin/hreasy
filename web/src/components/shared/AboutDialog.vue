<template>
  <v-dialog
    max-width="440"
    :aria-label="t('О программе')"
    @update:model-value="loadPlatformInfo"
  >
    <template #activator="{ props }">
      <v-btn
        v-bind="props"
        icon="mdi-help-circle-outline"
        variant="text"
        color="primary"
        data-testid="about-button"
        :aria-label="t('О программе')"
        :title="t('О программе')"
      />
    </template>

    <template #default="{ isActive }">
      <v-card title="HR Easy">
        <v-card-text>
          <p>© {{ currentYear }} Alexander Bondin</p>
          <a class="text-primary" href="https://github.com/abondin/hreasy" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <dl class="mt-4">
            <dt class="font-weight-medium">{{ t("Веб-интерфейс") }}</dt>
            <dd>{{ webVersion }} · {{ t("Сборка") }} {{ webBuild }}</dd>
            <dt class="mt-2 font-weight-medium">{{ t("Сервер") }}</dt>
            <dd aria-live="polite">
              <template v-if="platformInfo">
                {{ platformInfo.version }} · {{ t("Сборка") }} {{ platformInfo.buildNumber }}
              </template>
              <template v-else>{{ loading ? t("Загрузка") : t("Версия недоступна") }}</template>
            </dd>
          </dl>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="isActive.value = false">{{ t("Закрыть") }}</v-btn>
        </v-card-actions>
      </v-card>
    </template>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import httpService from "@/lib/http";
import { version as webVersion } from "../../../package.json";

type PlatformInfo = { version: string; buildNumber: string };

const { t } = useI18n();
const currentYear = new Date().getFullYear();
const webBuild = import.meta.env.VITE_BUILD_NUMBER || "dev";
const platformInfo = ref<PlatformInfo>();
const loading = ref(false);

async function loadPlatformInfo(open: boolean) {
  if (!open || loading.value) {
    return;
  }
  loading.value = true;
  try {
    platformInfo.value = (await httpService.get<PlatformInfo>("v1/app-info")).data;
  } catch {
    platformInfo.value = undefined;
  } finally {
    loading.value = false;
  }
}
</script>
