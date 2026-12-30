<template>
  <setting-row
    v-slot="{ id, hintId }"
    title="Выделять карточку взглядом"
    hint="Карточка только выделяется, действие не запускается."
  >
    <v-switch :id="id" v-model="eyeSelect" :aria-describedby="hintId" />
  </setting-row>
  <setting-row
    v-slot="{ id, hintId }"
    title="Нажимать взглядом"
    hint="Действие запускается, если удержать взгляд на карточке."
  >
    <v-switch :id="id" v-model="eyeActivation" :aria-describedby="hintId" />
  </setting-row>
  <setting-row
    v-if="eyeActivation"
    v-slot="{ titleId, hintId }"
    stacked
    action
    title="Сколько удерживать взгляд"
    hint="Увеличьте время, если карточки срабатывают раньше, чем нужно."
  >
    <div class="slider-line">
      <v-slider
        v-model="timeout"
        hide-details
        max="5"
        min="0.1"
        step="0.1"
        :aria-labelledby="titleId"
        :aria-describedby="hintId"
      />
      <output class="slider-value" data-testid="dwell-time"
        >{{ timeout.toFixed(1).replace(".", ",") }} с</output
      >
    </div>
  </setting-row>
  <setting-row
    v-slot="{ id, hintId }"
    title="Как показывать ожидание"
    hint="Меняется только анимация, время удержания остаётся прежним."
  >
    <v-select
      :id="id"
      v-model="dwellIndicator"
      :items="dwellIndicatorOptions"
      :aria-describedby="hintId"
      hide-details
      data-testid="dwell-indicator-select"
    />
  </setting-row>

  <h3>Проверка</h3>
  <setting-row
    action
    title="Пробная карточка"
    hint="Нажмите её привычным способом: взглядом, мышью или кнопкой. Она ничего не произнесёт и не откроет."
  >
    <eye-button class="settings-trial" data-testid="settings-trial-button" @click="trialCount += 1">
      Пробная карточка
    </eye-button>
    <p class="mt-2" role="status" data-testid="settings-trial-status">
      {{ trialCount ? `Сработало: ${trialCount}` : "Ожидание активации" }}
    </p>
    <p v-if="!store.button.enabled" class="setting-note">
      Управление приостановлено. Включите его в наборе, затем вернитесь к проверке.
    </p>
  </setting-row>

  <h3>Экран и Tobii</h3>
  <setting-row
    v-slot="{ id, titleId }"
    action
    title="Калибровка Tobii"
    hint="Если взгляд попадает мимо карточек."
  >
    <v-btn :id="id" variant="tonal" to="/tobii-calibration" :aria-labelledby="`${titleId} ${id}`"
      >Открыть</v-btn
    >
  </setting-row>
  <setting-row
    v-slot="{ id, titleId }"
    action
    title="Масштаб экрана"
    hint="Размер экрана, по которому программа определяет место взгляда."
  >
    <v-btn :id="id" variant="outlined" to="/calibration" :aria-labelledby="`${titleId} ${id}`"
      >Открыть</v-btn
    >
  </setting-row>

  <system-interaction-settings />
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { useLooksStore } from "@/frontend/store";
import type { DwellIndicatorMode } from "@/frontend/store/LINKaStore";
import EyeButton from "@/frontend/components/EyeButton.vue";
import SettingRow from "./SettingRow.vue";
import SystemInteractionSettings from "./SystemInteractionSettings.vue";

const store = useLooksStore();
const trialCount = ref(0);
const dwellIndicatorOptions = [
  { title: "От краёв к центру", value: "inward" },
  { title: "Круг по центру", value: "circle" }
];

const eyeSelect = computed({
  get: () => store.button.eyeSelect,
  set: (value: boolean) => store.updateButton({ eyeSelect: value })
});
const eyeActivation = computed({
  get: () => store.button.eyeActivation,
  set: (value: boolean) => store.updateButton({ eyeActivation: value })
});
const timeout = computed({
  get: () => store.button.timeout / 1000,
  set: (value: number) => store.updateButton({ timeout: value * 1000 })
});
const dwellIndicator = computed({
  get: (): DwellIndicatorMode => store.button.dwellIndicator ?? "inward",
  set: (value: DwellIndicatorMode) => store.updateButton({ dwellIndicator: value })
});
</script>

<style scoped>
.settings-trial {
  width: 260px;
  max-width: 100%;
  height: 100px;
  font-size: 1.125rem;
}
.setting-note {
  max-width: 260px;
  color: var(--linka-muted);
  font-size: 0.875rem;
}
</style>
