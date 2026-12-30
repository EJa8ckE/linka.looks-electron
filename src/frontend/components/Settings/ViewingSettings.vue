<template>
  <setting-row
    v-slot="{ id, hintId }"
    title="Способ перелистывания"
    hint="Для стрелок по краям набора."
  >
    <v-select
      :id="id"
      v-model="pageTurnMode"
      :items="pageTurnModeOptions"
      :aria-describedby="hintId"
      hide-details
    />
  </setting-row>
  <setting-row v-slot="{ id }" title="Кнопка выхода из набора глазами">
    <v-switch :id="id" v-model="exitButton" />
  </setting-row>
  <setting-row
    v-slot="{ titleId, hintId }"
    action
    title="Положение строки вывода"
    hint="Где показывать набранный текст: над карточками и клавишами или под ними."
  >
    <v-btn-toggle
      v-model="outputPosition"
      mandatory
      divided
      variant="outlined"
      color="primary"
      role="group"
      :aria-labelledby="titleId"
      :aria-describedby="hintId"
    >
      <v-btn
        v-for="option in outputPositionOptions"
        :key="option.value"
        :value="option.value"
        :aria-pressed="outputPosition === option.value"
        >{{ option.title }}</v-btn
      >
    </v-btn-toggle>
  </setting-row>
  <setting-row v-slot="{ id }" title="Звук щелчка">
    <v-switch :id="id" v-model="clickSound" />
  </setting-row>
  <setting-row v-slot="{ id }" title="Анимация изображений">
    <v-switch :id="id" v-model="animation" />
  </setting-row>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { useLooksStore } from "@/frontend/store";
import type { PageTurnMode } from "@/frontend/store/LINKaStore";
import SettingRow from "./SettingRow.vue";

const store = useLooksStore();
const pageTurnModeOptions: { title: string; value: PageTurnMode }[] = [
  { title: "Стрелки скрыты", value: "hidden" },
  { title: "Только мышь", value: "mouseOnly" },
  { title: "Мышь и глаза", value: "mouseAndEyes" }
];
const outputPositionOptions = [
  { title: "Сверху", value: "top" },
  { title: "Снизу", value: "bottom" }
];

const pageTurnMode = computed({
  get: () => store.button.pageTurnMode,
  set: (value: PageTurnMode) => store.updateButton({ pageTurnMode: value })
});
const exitButton = computed({
  get: () => store.ui.exitButton,
  set: (value: boolean) => store.updateUI({ exitButton: value })
});
const outputPosition = computed({
  get: () => store.ui.outputPosition,
  set: (value: "top" | "bottom") => store.updateUI({ outputPosition: value })
});
const clickSound = computed({
  get: () => store.button.clickSound,
  set: (value: boolean) => store.updateButton({ clickSound: value })
});
const animation = computed({
  get: () => store.button.animation,
  set: (value: boolean) => store.updateButton({ animation: value })
});
</script>

<style scoped>
.v-btn-toggle [aria-pressed="true"] {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary)) !important;
  font-weight: 700;
}
/* Vuetify whitens a selected or hovered button, which would hide its caption. */
.v-btn-toggle [aria-pressed="true"] :deep(.v-btn__overlay) {
  opacity: 0 !important;
}
</style>
