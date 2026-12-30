import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { defineComponent } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { createLooksTestContext } from "./helpers/looksStore";
import SettingsView from "@/frontend/views/SettingsView.vue";
import { SETTINGS_SECTIONS, resolveSection } from "@/frontend/views/settingsSections";

vi.mock("electron", () => ({
  shell: { openExternal: vi.fn() },
  ipcRenderer: { invoke: vi.fn(async () => ({ ok: false })), on: vi.fn(), removeListener: vi.fn() }
}));
vi.mock("@/frontend/utils/Telemetry", () => ({ Telemetry: { product: vi.fn() } }));
vi.mock("@/frontend/utils/TTS", () => ({ TTS: { voices: [], instance: {} } }));

const Slot = defineComponent({ template: "<div><slot /></div>" });
const Button = defineComponent({
  template: "<button @click=\"$emit('click')\"><slot /></button>"
});
const control = (name: string) =>
  defineComponent({ name, props: ["modelValue"], template: "<input />" });
const Switch = control("VSwitch");
const Select = control("VSelect");
const Slider = control("VSlider");
const Color = control("VTextField");
const Radios = control("VRadioGroup");
const Toggle = control("VBtnToggle");

const wrappers: VueWrapper[] = [];
afterEach(() => wrappers.splice(0).forEach((wrapper) => wrapper.unmount()));

async function open(section = "") {
  const { pinia, store } = createLooksTestContext();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: Slot },
      { path: "/settings", component: Slot }
    ]
  });
  await router.push("/");
  await router.push(`/settings${section && `?section=${section}`}`);
  const wrapper = mount(SettingsView, {
    global: {
      plugins: [pinia, router],
      provide: { platform: { isWindows: true, isMacOS: false } },
      stubs: {
        EyeButton: false,
        VSwitch: Switch,
        VSelect: Select,
        VSlider: Slider,
        VTextField: Color,
        VRadioGroup: Radios,
        VBtnToggle: Toggle,
        VBtn: Button,
        VIcon: Slot,
        VRadio: true
      }
    }
  });
  wrappers.push(wrapper);
  await flushPromises();
  return { wrapper, store, router };
}

const titles = (wrapper: VueWrapper) =>
  wrapper.findAll(".setting-title").map((title) => title.text());

const expected = {
  gaze: [
    "Выделять карточку взглядом",
    "Нажимать взглядом",
    "Сколько удерживать взгляд",
    "Как показывать ожидание",
    "Пробная карточка",
    "Калибровка Tobii",
    "Масштаб экрана",
    "Показывать точку взгляда",
    "Размер точки",
    "Яркость точки",
    "Плавность движения",
    "Вид точки по умолчанию"
  ],
  input: [
    "Нажимать мышью",
    "Нажимать клавиатурой",
    "Нажимать джойстиком",
    "Вверх",
    "Вниз",
    "Влево",
    "Вправо",
    "Выбрать"
  ],
  viewing: [
    "Способ перелистывания",
    "Кнопка выхода из набора глазами",
    "Положение строки вывода",
    "Звук щелчка",
    "Анимация изображений"
  ],
  words: ["Запоминать мои слова", "Добавить слово"],
  appearance: [
    "Готовые схемы",
    "Основной акцент и выбор",
    "Фон вспомогательных кнопок",
    "Цвет границ",
    "Ширина границ",
    "Как это выглядит"
  ],
  voice: ["Русский голос", "Английский голос"],
  privacy: ["Отправка статистики", "Политика конфиденциальности"]
};

describe("settings sections", () => {
  it("keeps every setting in exactly one section", async () => {
    expect(SETTINGS_SECTIONS.map(({ id }) => id)).toEqual(Object.keys(expected));
    for (const [section, rows] of Object.entries(expected)) {
      expect(titles((await open(section)).wrapper), section).toEqual(rows);
    }
  });

  it.each([
    ["gaze", "Выделять карточку взглядом", Switch, false, "button.eyeSelect", false],
    ["gaze", "Нажимать взглядом", Switch, false, "button.eyeActivation", false],
    ["gaze", "Сколько удерживать взгляд", Slider, 2.3, "button.timeout", 2300],
    ["gaze", "Как показывать ожидание", Select, "circle", "button.dwellIndicator", "circle"],
    ["input", "Нажимать мышью", Switch, false, "button.mouseActivation", false],
    ["input", "Нажимать клавиатурой", Switch, false, "button.keyboardActivation", false],
    ["input", "Нажимать джойстиком", Switch, false, "button.joystickActivation", false],
    ["viewing", "Способ перелистывания", Select, "hidden", "button.pageTurnMode", "hidden"],
    ["viewing", "Кнопка выхода из набора глазами", Switch, false, "ui.exitButton", false],
    ["viewing", "Положение строки вывода", Toggle, "bottom", "ui.outputPosition", "bottom"],
    ["viewing", "Звук щелчка", Switch, false, "button.clickSound", false],
    ["viewing", "Анимация изображений", Switch, false, "button.animation", false],
    ["appearance", "Основной акцент и выбор", Color, "#112233", "colors.primary", "#112233"],
    ["appearance", "Фон вспомогательных кнопок", Color, "#112233", "colors.accent", "#112233"],
    ["appearance", "Цвет границ", Color, "#112233", "colors.secondary", "#112233"],
    ["appearance", "Ширина границ", Slider, 2, "button.borders", 2],
    ["voice", "Русский голос", Select, "filipp", "voiceRu", "filipp"],
    ["voice", "Английский голос", Select, "john2", "voiceEn", "john2"]
  ])("%s: «%s» changes the stored value", async (section, title, type, value, path, stored) => {
    const { wrapper, store } = await open(section);
    store.updateButton({
      eyeSelect: true,
      eyeActivation: true,
      mouseActivation: true,
      keyboardActivation: true,
      joystickActivation: true,
      clickSound: true,
      animation: true
    });
    store.updateUI({ exitButton: true });
    await flushPromises();
    const row = wrapper
      .findAll(".setting-row")
      .find((item) => item.get(".setting-title").text() === title)!;
    row.getComponent(type).vm.$emit("update:modelValue", value);
    const read = path
      .split(".")
      .reduce<unknown>((part, key) => (part as Record<string, unknown>)[key], store.$state);
    expect(read).toBe(stored);
  });

  it("hides the dwell time while gaze pressing is off", async () => {
    const { wrapper, store } = await open("gaze");
    store.updateButton({ eyeActivation: false });
    await flushPromises();
    expect(titles(wrapper)).not.toContain("Сколько удерживать взгляд");
  });

  it("keeps the section in the address without adding history", async () => {
    const { wrapper, router } = await open();
    const nav = wrapper.get("nav");
    expect(nav.get('[aria-current="page"]').text()).toContain("Взгляд");
    await nav
      .findAll("button")
      .find((item) => item.text().includes("Голос"))!
      .trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.section).toBe("voice");
    expect(wrapper.get("h2").text()).toBe("Голос");
    router.back();
    await flushPromises();
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/"));
  });

  it("cancels a waiting key assignment when the section changes", async () => {
    const { wrapper, store, router } = await open("input");
    await wrapper.get(".assign-key").trigger("click");
    expect(store.selectedKey).toBe("up");
    await router.replace("/settings?section=voice");
    await flushPromises();
    expect(store.selectedKey).toBeUndefined();
  });

  it("falls back to gaze for unknown sections", () => {
    expect(resolveSection("bubble")).toBe("gaze");
    expect(resolveSection("nonsense")).toBe("gaze");
    expect(resolveSection(["voice", "input"])).toBe("gaze");
    expect(resolveSection(undefined)).toBe("gaze");
    expect(resolveSection("voice")).toBe("voice");
  });
});
