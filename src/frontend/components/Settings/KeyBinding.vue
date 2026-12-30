<template>
  <setting-row action :title="titles[side]">
    <div class="keys">
      <p v-if="isCurrent" role="status">Ожидание клавиши… Escape — отменить.</p>
      <span v-else-if="!keys.length">Не назначено</span>
      <v-btn
        v-for="key of keys"
        :key="key"
        variant="outlined"
        :aria-label="`Удалить назначение ${key}`"
        @click="remove(key)"
      >
        {{ key }}
        <v-icon end aria-hidden="true">mdi-close</v-icon>
      </v-btn>
      <v-btn
        v-if="!isCurrent"
        class="assign-key"
        variant="tonal"
        :aria-label="`Назначить: ${titles[side]}`"
        @click="select()"
        >Назначить</v-btn
      >
      <v-btn v-else variant="tonal" @click="selected = undefined">Отменить</v-btn>
    </div>
  </setting-row>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted } from "vue";
import { useLooksStore } from "@/frontend/store";
import SettingRow from "./SettingRow.vue";
import { Side } from "@/frontend/store/LINKaStore";

const store = useLooksStore();

const props = defineProps<{ side: Side }>();

const titles: { [key in Side]: string } = {
  up: "Вверх",
  down: "Вниз",
  left: "Влево",
  right: "Вправо",
  enter: "Выбрать"
};

onMounted((): void => {
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("joystick-keydown", onJoystickKeyDown);
});

onUnmounted((): void => {
  if (isCurrent.value) selected.value = undefined;
  document.removeEventListener("keydown", onKeyDown);
  document.removeEventListener("joystick-keydown", onJoystickKeyDown);
});

const keys = computed(() => {
  return store.keyMapping[props.side];
});

const selected = computed({
  get() {
    return store.selectedKey;
  },
  set(side: Side | undefined) {
    store.setSelectedKey(side);
  }
});

const isCurrent = computed(() => {
  return selected.value === props.side;
});

function onKeyDown(ev: KeyboardEvent) {
  if (isCurrent.value) {
    ev.preventDefault();
    if (ev.code === "Escape") {
      selected.value = undefined;
      return;
    }
    store.addKeyBinding(ev.code);
  }
}

function onJoystickKeyDown() {
  // Listener is intentionally empty: PageWatcher consumes joystick events globally.
}

function remove(code: string) {
  store.removeKeyBinding(props.side, code);
}

function select() {
  selected.value = props.side;
}
</script>

<style scoped>
.keys {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
</style>
