import { nextTick } from "vue";
import { describe, expect, it, vi } from "vitest";
import { createLooksTestContext } from "./helpers/looksStore";
import { eStore } from "@/frontend/store/eStore";
import { bindAppearance } from "@/frontend/plugins/appearance";
import { createVuetifyPlugin } from "@/frontend/plugins/vuetify";
import {
  BASE_COLORS,
  CALM_COLORS,
  COLOR_SCHEMES,
  MEADOW_COLORS
} from "@/frontend/plugins/visualDefaults";

// Node cannot load the component styles; the theme under test does not use them.
vi.mock("vuetify/components", () => ({}));
vi.mock("vuetify/directives", () => ({}));

function start() {
  const { store } = createLooksTestContext();
  store.initializeSettings();
  return store;
}

describe("appearance", () => {
  it("gives a new installation the meadow", () => {
    const store = start();
    expect(store.appearance).toBe("meadow");
    expect(store.colors).toEqual(MEADOW_COLORS);
  });

  it("moves saved calm defaults to the meadow whatever their letter case", () => {
    eStore.set("colors_primary", "#197377");
    eStore.set("colors_accent", "#e2eeea");
    eStore.set("colors_secondary", "#778c84");
    const store = start();
    expect(store.appearance).toBe("meadow");
    expect(store.colors).toEqual(MEADOW_COLORS);
  });

  it("keeps the previous look when one saved color differs", () => {
    eStore.set("colors_primary", "#112233");
    const store = start();
    expect(store.appearance).toBe("neutral");
    expect(store.colors).toEqual({ ...CALM_COLORS, primary: "#112233" });
  });

  it("keeps the meadow after one color is changed by hand", () => {
    start().updateColors({ primary: "#112233" });
    const store = start();
    expect(store.appearance).toBe("meadow");
    expect(store.colors).toEqual({ ...MEADOW_COLORS, primary: "#112233" });
  });

  it("keeps a calm color picked by hand inside the meadow", () => {
    start().updateColors({ primary: "#197377" });
    const store = start();
    expect(store.appearance).toBe("meadow");
    expect(store.colors.primary).toBe("#197377");
  });

  it("treats an unknown saved appearance as missing", () => {
    eStore.set("appearance", "junk");
    expect(start().appearance).toBe("meadow");
    eStore.set("appearance", "junk");
    eStore.set("colors_primary", "#112233");
    expect(start().appearance).toBe("neutral");
  });

  it.each([1, 2, 3])("survives a first start interrupted after %i writes", (completed) => {
    for (const [key, value] of Object.entries(CALM_COLORS)) eStore.set(`colors_${key}`, value);
    const write = vi.mocked(eStore.set).getMockImplementation()!;
    let writes = 0;
    vi.mocked(eStore.set).mockImplementation((key, value) => {
      if (++writes > completed) throw new Error("interrupted");
      write(key, value);
    });
    try {
      expect(start).toThrow("interrupted");
    } finally {
      vi.mocked(eStore.set).mockImplementation(write);
    }
    const store = start();
    expect(store.appearance).toBe("meadow");
    expect(store.colors).toEqual(MEADOW_COLORS);
  });

  it.each(COLOR_SCHEMES)(
    "restores the chosen scheme after a restart: $title",
    ({ appearance, colors }) => {
      start().applyColorScheme(appearance, colors);
      const store = start();
      expect(store.appearance).toBe(appearance);
      expect(store.colors).toEqual(colors);
    }
  );

  it("completes missing saved colors from the chosen palette", () => {
    const sky = COLOR_SCHEMES.find((scheme) => scheme.appearance === "sky")!;
    eStore.set("appearance", "sky");
    eStore.set("colors_primary", "#112233");
    const store = start();
    expect(store.appearance).toBe("sky");
    expect(store.colors).toEqual({ ...sky.colors, primary: "#112233" });
  });

  it("does not take an inherited object key for a saved appearance", () => {
    eStore.set("appearance", "toString");
    expect(start().appearance).toBe("meadow");
  });

  it("repaints the theme for every palette", async () => {
    const store = start();
    const theme = createVuetifyPlugin(store).theme.themes.value.light.colors;
    for (const { appearance, colors } of COLOR_SCHEMES) {
      store.applyColorScheme(appearance, colors);
      await nextTick();
      expect(theme).toMatchObject({ ...BASE_COLORS[appearance], ...colors });
    }
  });

  it("marks the document and restores the previous surfaces with the calm scheme", async () => {
    const store = start();
    const root = document.createElement("div");
    const stop = bindAppearance(store, root);
    const theme = createVuetifyPlugin(store).theme.themes.value.light.colors;
    expect(root.dataset.appearance).toBe("meadow");
    expect(theme).toMatchObject({ background: "#EAF7DE", surface: "#FFFBED", primary: "#24633B" });
    store.applyColorScheme("neutral", CALM_COLORS);
    await nextTick();
    expect(root.dataset.appearance).toBe("neutral");
    expect(theme).toMatchObject({
      background: "#F6F7F4",
      surface: "#FFFFFF",
      "on-surface": "#243431",
      primary: "#197377"
    });
    stop();
  });
});
