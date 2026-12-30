// Styles
import "@mdi/font/css/materialdesignicons.css";
import "vuetify/styles";
import type { useLooksStore } from "@/frontend/store";
// Vuetify
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import { watch } from "vue";
import { BASE_COLORS } from "./visualDefaults";

export function createVuetifyPlugin(store: ReturnType<typeof useLooksStore>) {
  const vuetify = createVuetify({
    components,
    directives,
    defaults: {
      VAppBar: { elevation: 0, border: "b", color: "surface" },
      VCard: { rounded: "lg", elevation: 0, border: true },
      VSheet: { color: "transparent" },
      VBtn: { rounded: "lg", minHeight: 44 },
      VTextField: { variant: "outlined", density: "comfortable" },
      VTextarea: { variant: "outlined", density: "comfortable" },
      VSelect: { variant: "outlined", density: "comfortable" },
      VCheckbox: { color: "primary" },
      VRadioGroup: { color: "primary" },
      VDialog: { maxWidth: 640 }
    },
    theme: {
      themes: {
        light: {
          colors: {
            ...BASE_COLORS[store.appearance],
            ...store.colors
          }
        }
      }
    }
  });

  watch(
    () => ({ ...BASE_COLORS[store.appearance], ...store.colors }),
    (colors) => Object.assign(vuetify.theme.themes.value.light.colors, colors)
  );

  return vuetify;
}
