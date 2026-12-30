<template>
  <setting-row
    stacked
    action
    title="Готовые схемы"
    hint="Заменяют текущие цвета только после нажатия."
  >
    <div class="schemes">
      <v-btn variant="tonal" @click="makeMeadow">Солнечный луг</v-btn>
      <v-btn variant="outlined" @click="makeCalm">Спокойная</v-btn>
      <v-btn variant="outlined" @click="makeBG">Чёрно-белая</v-btn>
    </div>
  </setting-row>

  <h3>Свои цвета</h3>
  <setting-row v-slot="{ id }" title="Основной акцент и выбор">
    <v-text-field :id="id" v-model="colorPrimary" class="color-field" type="color" hide-details />
  </setting-row>
  <setting-row v-slot="{ id }" title="Фон вспомогательных кнопок">
    <v-text-field :id="id" v-model="colorAccent" class="color-field" type="color" hide-details />
  </setting-row>
  <setting-row v-slot="{ id }" title="Цвет границ">
    <v-text-field :id="id" v-model="colorSecondary" class="color-field" type="color" hide-details />
  </setting-row>
  <setting-row v-slot="{ titleId }" stacked action title="Ширина границ">
    <div class="slider-line">
      <v-slider
        v-model="borders"
        hide-details
        step="0.1"
        min="0"
        max="5"
        :aria-labelledby="titleId"
      />
      <output class="slider-value">{{ borders.toFixed(1).replace(".", ",") }} px</output>
    </div>
  </setting-row>
  <setting-row stacked action title="Как это выглядит">
    <div class="color-preview" aria-label="Предпросмотр цветов карточек">
      <eye-button preview>Карточка</eye-button>
      <eye-button preview color="accent">Навигация</eye-button>
      <eye-button preview color="primary">Действие</eye-button>
    </div>
  </setting-row>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { useLooksStore } from "@/frontend/store";
import EyeButton from "../EyeButton.vue";
import SettingRow from "./SettingRow.vue";
import { CALM_COLORS, MEADOW_COLORS, MONO_COLORS } from "@/frontend/plugins/visualDefaults";

const store = useLooksStore();

const borders = computed({
  get() {
    return store.button.borders;
  },
  set(value: number) {
    store.updateButton({ borders: value });
  }
});

const colorPrimary = computed({
  get() {
    return store.colors.primary;
  },
  set(v: string) {
    store.updateColors({ primary: v });
  }
});

const colorAccent = computed({
  get() {
    return store.colors.accent;
  },
  set(v: string) {
    store.updateColors({ accent: v });
  }
});

const colorSecondary = computed({
  get() {
    return store.colors.secondary;
  },
  set(v: string) {
    store.updateColors({ secondary: v });
  }
});

function makeMeadow() {
  store.applyColorScheme("meadow", MEADOW_COLORS);
  borders.value = 1;
}

function makeCalm() {
  store.applyColorScheme("neutral", CALM_COLORS);
  borders.value = 1;
}

function makeBG() {
  store.applyColorScheme("neutral", MONO_COLORS);
  borders.value = Math.max(1, borders.value);
}
</script>

<style scoped>
.schemes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.color-field {
  width: 120px;
}
.color-preview {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.color-preview :deep(.eyebtn) {
  min-height: 80px;
  padding: 12px;
  border-radius: 12px;
}
</style>
