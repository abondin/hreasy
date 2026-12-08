<template>
  <v-app>
    <v-navigation-drawer v-model="drawer" temporary class="app-navigation">
      <div class="d-flex flex-column h-100">
        <v-list density="comfortable" nav>
          <v-list-item
            v-for="item in profileNavigationItems"
            :key="item.key"
            :prepend-icon="item.icon"
            :to="item.to"
            link
            @click="drawer = false"
          >
            <v-list-item-title>{{ item.label }}</v-list-item-title>
          </v-list-item>

          <v-divider v-if="isAuthenticated" class="my-2" />

          <v-list-item
            v-for="item in primaryNavigationItems"
            :key="item.key"
            :prepend-icon="item.icon"
            :to="item.to"
            link
            @click="drawer = false"
          >
            <v-list-item-title>{{ item.label }}</v-list-item-title>
          </v-list-item>

          <v-list-group v-if="managerNavigationItems.length" value="manager-navigation-group">
            <template #activator="{ props }">
              <v-list-item v-bind="props" prepend-icon="mdi-account-tie">
                <v-list-item-title>{{ t("Менеджерам") }}</v-list-item-title>
              </v-list-item>
            </template>
            <v-list-item
              v-for="item in managerNavigationItems"
              :key="item.key"
              :to="item.to"
              link
              @click="drawer = false"
            >
              <v-list-item-title>{{ item.label }}</v-list-item-title>
            </v-list-item>
          </v-list-group>

          <v-list-group v-if="salaryNavigationItems.length" value="salary-navigation-group">
            <template #activator="{ props }">
              <v-list-item v-bind="props" prepend-icon="mdi-currency-rub">
                <v-list-item-title>{{ t("Повышения") }}</v-list-item-title>
              </v-list-item>
            </template>
            <v-list-item
              v-for="item in salaryNavigationItems"
              :key="item.key"
              :to="item.to"
              link
              @click="drawer = false"
            >
              <v-list-item-title>{{ item.label }}</v-list-item-title>
            </v-list-item>
          </v-list-group>

          <v-list-item
            v-for="item in postSalaryNavigationItems"
            :key="item.key"
            :prepend-icon="item.icon"
            :to="item.to"
            link
            @click="drawer = false"
          >
            <v-list-item-title>{{ item.label }}</v-list-item-title>
          </v-list-item>

          <v-list-group v-if="adminNavigationItems.length" value="admin-navigation-group">
            <template #activator="{ props }">
              <v-list-item v-bind="props" prepend-icon="mdi-cogs">
                <v-list-item-title>{{ t("Админка") }}</v-list-item-title>
              </v-list-item>
            </template>
            <v-list-item
              v-for="item in adminNavigationItems"
              :key="item.key"
              :to="item.to"
              link
              @click="drawer = false"
            >
              <v-list-item-title>{{ item.label }}</v-list-item-title>
            </v-list-item>
          </v-list-group>

          <v-divider v-if="isAuthenticated" class="my-2" />
          <v-list-item
            v-if="isAuthenticated"
            prepend-icon="mdi-logout"
            data-testid="logout-button"
            @click="logout"
          >
            <v-list-item-title>{{ t("Выход") }}</v-list-item-title>
          </v-list-item>
        </v-list>

        <v-spacer />

        <div class="border-t px-4 py-3 text-body-2">
          <div>{{ currentYear }} - <strong>Alexander Bondin</strong></div>
          <a
            :href="vue2Url"
            class="d-inline-block mt-2 text-body-small text-primary"
          >
            {{ t("Перейти_в_старую_версию_интерфейса") }}
          </a>
        </div>
      </div>
    </v-navigation-drawer>

    <v-app-bar app elevation="1" density="comfortable">
      <v-app-bar-nav-icon
        :aria-label="t('Открыть_меню')"
        @click="drawer = !drawer"
      />
      <v-app-bar-title class="font-weight-medium" data-testid="app-title">
        HR Easy
      </v-app-bar-title>
      <v-spacer />
      <template v-if="!isAuthenticated">
        <v-btn variant="tonal" color="primary" :to="{ name: 'login' }">
          {{ t("Вход") }}
        </v-btn>
      </template>
      <template v-else>
        <notifications-menu />
        <template v-if="isMobile">
          <v-menu location="bottom end">
            <template #activator="{ props }">
              <v-btn
                v-bind="props"
                icon="mdi-account-circle-outline"
                variant="text"
                color="primary"
                :aria-label="t('Профиль')"
              />
            </template>
            <v-list density="comfortable">
              <v-list-item>
                <v-list-item-title>{{ displayName }}</v-list-item-title>
              </v-list-item>
            </v-list>
          </v-menu>
        </template>
        <v-chip v-else class="mr-2" color="primary" variant="outlined">
          {{ displayName }}
        </v-chip>
        <about-dialog />
        <v-btn variant="text" color="primary" data-testid="logout-button" @click="logout">
          {{ t("Выход") }}
        </v-btn>
      </template>
    </v-app-bar>

    <v-main>
      <RouterView v-slot="{ Component }">
        <KeepAlive :include="keepAliveComponentNames">
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
    </v-main>
  </v-app>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterView, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import AboutDialog from "@/components/shared/AboutDialog.vue";
import NotificationsMenu from "@/components/notifications/NotificationsMenu.vue";
import { useAuthStore } from "@/stores/auth";
import { usePermissions } from "@/lib/permissions";

const authStore = useAuthStore();
const permissions = usePermissions();
const router = useRouter();
const { t } = useI18n();
const display = useDisplay();

const displayName = computed(() => authStore.displayName);
const isAuthenticated = computed(() => authStore.isAuthenticated);
const isMobile = computed(() => display.smAndDown.value);
const keepAliveComponentNames = [
  "EmployeesView",
  "VacationsView",
  "OvertimesView",
  "AssessmentsView",
  "SalaryRequestsView",
  "SalaryLatestRequestsView",
  "MentorshipView",
  "ResourceAllocationsView",
  "AdminProjectsView",
  "AdminBusinessAccountsView",
  "AdminManagersView",
  "AdminArticlesView",
  "AdminUsersView",
  "AdminEmployeesTabsView",
  "AdminDictsTabsView",
];
const drawer = ref(false);
const currentYear = new Date().getFullYear();
const vue2Url = import.meta.env.VITE_VUE2_UI_URL ?? "/old/";

const profileNavigationItems = computed(() => {
  if (isAuthenticated.value) {
    return [
      {
        key: "profile-main",
        label: t("Профиль"),
        icon: "mdi-account",
        to: { name: "profile-main" },
      },
    ];
  }

  return [
    {
      key: "login",
      label: t("Вход"),
      icon: "mdi-login",
      to: { name: "login" },
    },
  ];
});

const primaryNavigationItems = computed(() => {
  if (!isAuthenticated.value) {
    return [];
  }

  const items = [
    {
      key: "employees",
      label: t("Сотрудники"),
      icon: "mdi-account-group",
      to: { name: "employees" },
    },
    {
      key: "office-maps",
      label: t("Карты кабинетов"),
      icon: "mdi-map",
      to: { name: "office-maps" },
    },
  ];

  if (permissions.canViewAllOvertimes()) {
    items.push({
      key: "overtimes",
      label: t("Овертаймы"),
      icon: "mdi-briefcase-clock",
      to: { name: "overtimes" },
    });
  }

  if (permissions.canViewAllVacations()) {
    items.push({
      key: "vacations",
      label: t("Отпуска"),
      icon: "mdi-calendar-range",
      to: { name: "vacations" },
    });
  }

  return items;
});

const salaryNavigationItems = computed(() => {
  if (!isAuthenticated.value) {
    return [];
  }

  const items = [];

  if (permissions.canReportSalaryRequest()) {
    items.push({
      key: "salary-requests",
      label: t("Повышения и бонусы"),
      to: { name: "salary-requests" },
    });
  }

  if (permissions.canAdminSalaryRequests()) {
    items.push({
      key: "salary-latest",
      label: t("Последние повышения"),
      to: { name: "salary-latest" },
    });
  }

  return items;
});

const managerNavigationItems = computed(() => {
  if (!isAuthenticated.value) {
    return [];
  }

  const items = [];

  if (permissions.canCreateAssessments()) {
    items.push({
      key: "assessments",
      label: t("Ассессменты"),
      to: { name: "assessments" },
    });
  }

  if (permissions.canReadResourceAllocations()) {
    items.push({
      key: "resource-allocations",
      label: t("Аллокация ресурсов"),
      to: { name: "resource-allocations" },
    });
  }

  if (permissions.canAdminProjects()) {
    items.push({
      key: "admin-projects",
      label: t("Все проекты"),
      icon: "mdi-briefcase-edit-outline",
      to: { name: "admin-projects" },
    });
  }

  return items;
});

const postSalaryNavigationItems = computed(() => {
  if (!isAuthenticated.value) {
    return [];
  }

  const items = [];

  if (permissions.canAccessJuniorsRegistry() || permissions.canAdminJuniorRegistry()) {
    items.push({
      key: "mentorship",
      label: t("Менторство"),
      icon: "mdi-account-school",
      to: { name: "mentorship" },
    });
  }

  return items;
});

const adminNavigationItems = computed(() => {
  if (!isAuthenticated.value) {
    return [];
  }

  const items = [];

  if (permissions.canAdminEmployees()) {
    items.push({
      key: "admin-employees",
      label: t("Админка сотрудников"),
      icon: "mdi-account-cog",
      to: { name: "admin-employees-list" },
    });
  }

  if (
    permissions.canAdminDictOrganizations()
    || permissions.canAdminDictDepartments()
    || permissions.canAdminDictPositions()
    || permissions.canAdminDictLevels()
    || permissions.canAdminDictOffices()
    || permissions.canAdminDictOfficeLocations()
  ) {
    items.push({
      key: "admin-dicts",
      label: t("Справочники"),
      icon: "mdi-book-open-variant",
      to: "/admin/dicts",
    });
  }

  if (permissions.canAdminBusinessAccounts()) {
    items.push({
      key: "admin-business-accounts",
      label: t("Бизнес Аккаунты"),
      icon: "mdi-domain",
      to: { name: "admin-business-accounts" },
    });
  }

  if (permissions.canAdminUsers()) {
    items.push({
      key: "admin-users",
      label: t("Пользователи и роли"),
      icon: "mdi-shield-account",
      to: { name: "admin-users" },
    });
  }

  if (permissions.canAdminArticles()) {
    items.push({
      key: "admin-articles",
      label: t("Статьи и новости"),
      icon: "mdi-newspaper-variant-outline",
      to: { name: "admin-articles" },
    });
  }

  if (permissions.canAdminManagers()) {
    items.push({
      key: "admin-managers",
      label: t("Все менеджеры"),
      icon: "mdi-account-tie",
      to: { name: "admin-managers" },
    });
  }

  return items;
});

onMounted(() => {
  authStore.fetchCurrentUser().catch(() => undefined);
});

async function logout() {
  drawer.value = false;
  await authStore.logout();
  await router.push({ name: "login" });
}
</script>
