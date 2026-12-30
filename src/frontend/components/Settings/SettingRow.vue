<template>
  <div class="setting-row" :class="{ 'setting-row--stacked': stacked }">
    <div class="setting-text">
      <component
        :is="action ? 'span' : 'label'"
        :id="`${id}-title`"
        class="setting-title"
        :for="action ? undefined : id"
        >{{ title }}</component
      >
      <p v-if="hint" :id="hintId" class="setting-hint">{{ hint }}</p>
    </div>
    <div class="setting-control">
      <slot :id="id" :title-id="`${id}-title`" :hint-id="hintId" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, useId } from "vue";

const props = defineProps<{
  title: string;
  hint?: string;
  stacked?: boolean;
  /** The title only names the control: a click on it must not press a button. */
  action?: boolean;
}>();
const id = `setting-${useId()}`;
const hintId = computed(() => (props.hint ? `${id}-hint` : undefined));
</script>

<style scoped>
.setting-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px 24px;
  min-height: 72px;
  padding: 12px 0;
}
.setting-row + .setting-row {
  border-top: 1px solid var(--linka-border);
}
.setting-row--stacked {
  flex-direction: column;
  flex-wrap: nowrap;
  align-items: stretch;
}
.setting-text {
  flex: 1 1 240px;
  min-width: 0;
}
.setting-row--stacked .setting-text {
  flex: none;
}
.setting-title {
  font-weight: 600;
  line-height: 1.4;
}
.setting-hint {
  margin-top: 2px;
  color: var(--linka-muted);
  font-size: 0.875rem;
  line-height: 1.5;
}
.setting-control {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
}
.setting-control :deep(.v-select) {
  width: 260px;
  max-width: 100%;
}
</style>
