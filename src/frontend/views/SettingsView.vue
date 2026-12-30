<template>
  <div class="settings-view">
    <!-- PageWatcher takes Enter on the whole window for cards; here it has to press the button. -->
    <nav class="settings-nav" aria-label="Разделы настроек" @keydown.enter.stop>
      <button
        v-for="item in SETTINGS_SECTIONS"
        :key="item.id"
        type="button"
        class="settings-nav-item"
        :aria-current="item.id === section ? 'page' : undefined"
        @click="open(item.id)"
      >
        <v-icon aria-hidden="true">{{ item.icon }}</v-icon>
        <span>{{ item.title }}</span>
      </button>
    </nav>
    <section ref="panel" class="settings-panel" aria-labelledby="settings-section-title">
      <h2 id="settings-section-title">{{ title }}</h2>
      <v-defaults-provider :defaults="controlDefaults">
        <component :is="panels[section]" />
      </v-defaults-provider>
    </section>
  </div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onMounted, ref, watch, type Component } from "vue";
import { useRoute, useRouter } from "vue-router";

import GazeSettings from "@/frontend/components/Settings/GazeSettings.vue";
import InputSettings from "@/frontend/components/Settings/InputSettings.vue";
import ViewingSettings from "@/frontend/components/Settings/ViewingSettings.vue";
import PersonalWordsSettings from "@/frontend/components/Settings/PersonalWordsSettings.vue";
import ColorSettings from "@/frontend/components/Settings/ColorsSettings.vue";
import VoiceSettings from "@/frontend/components/Settings/VoiceSettings.vue";
import PrivacySettings from "@/frontend/components/Settings/PrivacySettings.vue";
import { Telemetry } from "@/frontend/utils/Telemetry";
import { SETTINGS_SECTIONS, resolveSection, type SectionId } from "./settingsSections";

const route = useRoute();
const router = useRouter();
const panel = ref<HTMLElement>();
const panels: Record<SectionId, Component> = {
  gaze: GazeSettings,
  input: InputSettings,
  viewing: ViewingSettings,
  words: PersonalWordsSettings,
  appearance: ColorSettings,
  voice: VoiceSettings,
  privacy: PrivacySettings
};
const controlDefaults = {
  VBtn: { rounded: "lg", minHeight: 48 },
  VSwitch: { inset: true, hideDetails: true },
  VRadioGroup: { color: "on-surface" }
};
const section = computed(() => resolveSection(route.query.section));
const title = computed(() => SETTINGS_SECTIONS.find(({ id }) => id === section.value)?.title);

function open(id: SectionId) {
  // Replaced, not pushed: "Назад" leaves the settings in one step.
  void router.replace({ path: route.path, query: { ...route.query, section: id } });
}

async function showStart() {
  await nextTick();
  if (route.query.section === "bubble")
    panel.value?.querySelector("#settings-system-interaction")?.scrollIntoView?.();
  else panel.value?.closest(".app-main")?.scrollTo?.({ top: 0 });
}

watch(() => route.query.section, showStart);
onMounted(() => {
  Telemetry.product("openSettings");
  if (route.query.section === "bubble") void showStart();
});
</script>

<style scoped>
.settings-view {
  display: grid;
  grid-template-columns: 280px minmax(0, 860px);
  align-items: start;
  gap: 24px;
  padding: 24px;
  font-size: 1rem;
  line-height: 1.5;
}
.settings-nav {
  position: sticky;
  top: 24px;
  display: grid;
  gap: 4px;
}
.settings-nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding: 8px 16px;
  border-radius: 12px;
  color: rgb(var(--v-theme-on-background));
  line-height: 1.3;
  text-align: left;
}
.settings-nav-item:hover {
  background: rgba(var(--v-theme-primary), 0.12);
}
.settings-nav-item:focus-visible {
  outline-color: rgb(var(--v-theme-on-background));
}
.settings-nav-item[aria-current]:focus-visible {
  outline-color: rgb(var(--v-theme-on-primary));
}
.settings-nav-item[aria-current] {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-weight: 700;
}
.settings-panel {
  padding: 24px 28px;
  border: 1px solid var(--linka-border);
  border-radius: 16px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
}
.settings-panel h2 {
  margin-bottom: 8px;
  font-size: 1.375rem;
  font-weight: 700;
  line-height: 1.3;
}
.settings-panel :deep(h3) {
  margin-top: 28px;
  font-size: 1.125rem;
  font-weight: 700;
}
.settings-panel :deep(#settings-system-interaction) {
  /* The app bar covers the top of the scrolled area. */
  scroll-margin-top: 88px;
}
.settings-panel :deep(.v-btn) {
  letter-spacing: 0;
  text-transform: none;
  font-size: 1rem;
}
.settings-panel :deep(.v-selection-control) {
  min-height: 48px;
}
/* The text color: any of the hand-picked colors may be too pale to see. */
.settings-panel :deep(.v-switch__track) {
  background: transparent;
  box-shadow: inset 0 0 0 2px rgb(var(--v-theme-on-surface));
  opacity: 1;
}
.settings-panel :deep(.v-switch__thumb) {
  background: rgb(var(--v-theme-on-surface));
  box-shadow: none;
}
.settings-panel :deep(.v-selection-control--dirty .v-switch__track) {
  background: rgb(var(--v-theme-on-surface));
}
.settings-panel :deep(.v-selection-control--dirty .v-switch__thumb) {
  background: rgb(var(--v-theme-surface));
}
.settings-panel :deep(.v-label) {
  opacity: 1;
}
.settings-panel :deep(.slider-line) {
  display: flex;
  align-items: center;
  gap: 16px;
}
.settings-panel :deep(.slider-value) {
  min-width: 64px;
  font-weight: 700;
  text-align: right;
}
@media (max-width: 959px) {
  .settings-view {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    padding: 16px;
  }
  .settings-nav {
    position: static;
    display: flex;
    flex-wrap: wrap;
  }
  .settings-nav-item {
    min-height: 48px;
    padding: 8px 12px;
    gap: 8px;
  }
  .settings-panel {
    padding: 16px;
  }
}
</style>
