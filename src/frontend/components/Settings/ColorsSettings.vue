<template>
  <setting-row
    stacked
    action
    title="Готовые схемы"
    hint="Заменяют текущие цвета только после нажатия."
  >
    <div class="schemes">
      <v-btn
        v-for="scheme in COLOR_SCHEMES"
        :key="scheme.title"
        variant="outlined"
        :aria-pressed="isCurrent(scheme)"
        @click="apply(scheme)"
      >
        <span class="swatch" aria-hidden="true">
          <i
            v-for="color in swatch(scheme)"
            :key="color"
            :style="{ background: color, borderColor: scheme.colors.secondary }"
          />
        </span>
        {{ scheme.title }}
      </v-btn>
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
import { BASE_COLORS, COLOR_SCHEMES, MONO_COLORS } from "@/frontend/plugins/visualDefaults";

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

type Scheme = (typeof COLOR_SCHEMES)[number];

function swatch({ appearance, colors }: Scheme) {
  return [BASE_COLORS[appearance].background, colors.accent, colors.primary];
}

function isCurrent({ appearance, colors }: Scheme) {
  return (
    store.appearance === appearance &&
    (["primary", "accent", "secondary"] as const).every(
      (role) => store.colors[role].toLowerCase() === colors[role].toLowerCase()
    )
  );
}

function apply({ appearance, colors }: Scheme) {
  store.applyColorScheme(appearance, colors);
  borders.value = colors === MONO_COLORS ? Math.max(1, borders.value) : 1;
}
</script>

<style scoped>
.schemes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.schemes [aria-pressed="true"] {
  outline: 3px solid rgb(var(--v-theme-on-surface));
  outline-offset: -3px;
}
.swatch {
  display: inline-flex;
  margin-right: 8px;
}
.swatch i {
  width: 20px;
  height: 20px;
  border: 1px solid;
  border-radius: 50%;
}
.swatch i + i {
  margin-left: -6px;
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
