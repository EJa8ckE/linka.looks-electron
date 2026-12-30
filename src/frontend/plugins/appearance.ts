import { watch } from "vue";
import type { useLooksStore } from "@/frontend/store";

export function bindAppearance(
  store: ReturnType<typeof useLooksStore>,
  root: HTMLElement = document.documentElement
) {
  return watch(
    () => store.appearance,
    (appearance) => {
      root.dataset.appearance = appearance;
    },
    { immediate: true, flush: "sync" }
  );
}
