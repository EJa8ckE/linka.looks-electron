<template>
  <setting-row v-slot="{ id }" title="Нажимать мышью">
    <v-switch :id="id" v-model="mouseActivation" />
  </setting-row>
  <setting-row v-slot="{ id }" title="Нажимать клавиатурой">
    <v-switch :id="id" v-model="keyboardActivation" />
  </setting-row>
  <setting-row v-slot="{ id }" title="Нажимать джойстиком">
    <v-switch :id="id" v-model="joystickActivation" />
  </setting-row>

  <h3>Клавиши и кнопки джойстика</h3>
  <p class="keys-hint">
    Нажмите «Назначить», затем нужную клавишу или кнопку джойстика. Escape отменяет ожидание.
    Стрелки перемещают выделение между карточками, «Выбрать» нажимает выделенную.
  </p>
  <key-binding v-for="side in sides" :key="side" :side="side" />
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import KeyBinding from "./KeyBinding.vue";
import SettingRow from "./SettingRow.vue";
import { useLooksStore } from "@/frontend/store";

const store = useLooksStore();

const sides = ref(Object.keys(store.keyMapping));

const mouseActivation = computed({
  get: () => store.button.mouseActivation,
  set: (value: boolean) => store.updateButton({ mouseActivation: value })
});
const keyboardActivation = computed({
  get: () => store.button.keyboardActivation,
  set: (value: boolean) => store.updateButton({ keyboardActivation: value })
});
const joystickActivation = computed({
  get: () => store.button.joystickActivation,
  set: (value: boolean) => store.updateButton({ joystickActivation: value })
});
</script>

<style scoped>
.keys-hint {
  margin: 4px 0 8px;
  color: var(--linka-muted);
}
</style>
