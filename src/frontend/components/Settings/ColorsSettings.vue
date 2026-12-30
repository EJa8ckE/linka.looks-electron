<template>
  <v-sheet>
    <v-card>
      <v-card-title> Цвета карточек </v-card-title>
      <v-card-text>
        <v-text-field v-model="colorPrimary" label="Основной акцент и выбор" type="color" />
        <v-text-field v-model="colorAccent" label="Фон вспомогательных кнопок" type="color" />
        <v-text-field v-model="colorSecondary" label="Цвет границ" type="color" />
        <v-slider
          v-model="borders"
          :label="`Ширина границ сетки ${borders.toFixed(1)}px`"
          step="0.1"
          min="0"
          max="5"
        />
        <p class="mb-2">Предпросмотр карточек — без активации взглядом</p>
        <div class="color-preview" aria-label="Предпросмотр цветов карточек">
          <eye-button preview>Карточка</eye-button>
          <eye-button preview color="accent">Навигация</eye-button>
          <eye-button preview color="primary">Действие</eye-button>
        </div>
      </v-card-text>
    </v-card>
    <v-card>
      <v-card-title> Готовые цветовые схемы </v-card-title>
      <v-card-text>
        <p class="mb-3">Заменяют текущие цвета только после нажатия.</p>
        <v-btn block variant="tonal" min-height="48" @click="makeMeadow">Солнечный луг</v-btn>
        <v-btn block variant="outlined" min-height="48" class="mt-2" @click="makeCalm"
          >Спокойная</v-btn
        >
        <v-btn block variant="outlined" min-height="48" class="mt-2" @click="makeBG"
          >Чёрно-белая</v-btn
        >
      </v-card-text>
    </v-card>
  </v-sheet>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { useLooksStore } from "@/frontend/store";
import EyeButton from "../EyeButton.vue";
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
.color-preview {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.color-preview :deep(.eyebtn) {
  min-height: 80px;
  padding: 12px;
  border-radius: 12px;
}
</style>
