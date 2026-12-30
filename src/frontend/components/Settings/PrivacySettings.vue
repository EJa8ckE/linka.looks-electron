<template>
  <setting-row
    v-slot="{ titleId, hintId }"
    action
    title="Отправка статистики"
    hint="Отправляются только названия действий и версия приложения. Содержимое карточек, названия файлов, пути и тексты ошибок не отправляются."
  >
    <v-radio-group
      v-model="telemetryConsent"
      hide-details
      :aria-labelledby="titleId"
      :aria-describedby="hintId"
    >
      <v-radio label="Не отправлять" value="disabled" />
      <v-radio label="Отправлять" value="enabled" />
    </v-radio-group>
  </setting-row>
  <setting-row
    v-slot="{ id, titleId }"
    action
    title="Политика конфиденциальности"
    hint="Откроется в браузере."
  >
    <v-btn :id="id" variant="outlined" :aria-labelledby="`${titleId} ${id}`" @click="openPrivacy"
      >Открыть</v-btn
    >
  </setting-row>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { shell } from "electron";
import { useLooksStore } from "@/frontend/store";
import type { TelemetryConsent } from "@/frontend/utils/TelemetryConsent";
import SettingRow from "./SettingRow.vue";

const store = useLooksStore();
const telemetryConsent = computed({
  get: () => store.telemetryConsent,
  set(value: TelemetryConsent) {
    if (value !== "unknown") void store.setTelemetryPreference(value);
  }
});

function openPrivacy() {
  shell.openExternal("https://metric.linka.su/privacy");
}
</script>
