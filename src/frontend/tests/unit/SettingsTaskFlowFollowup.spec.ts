import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createLooksTestContext } from "./helpers/looksStore";
import { defineComponent } from "vue";
import GazeSettings from "@/frontend/components/Settings/GazeSettings.vue";

vi.mock("electron", () => ({ shell: { openExternal: vi.fn() } }));
vi.mock("@/frontend/utils/Telemetry", () => ({ Telemetry: { product: vi.fn() } }));
vi.mock("@/frontend/utils/TTS", () => ({ TTS: { voices: [], instance: {} } }));

const Slot = defineComponent({ template: "<div><slot /></div>" });
const control = (name: string) =>
  defineComponent({ name, props: ["modelValue"], template: "<input />" });
const Slider = control("VSlider");

describe("settings task flow follow-up", () => {
  it("keeps mixed saved inputs and dwell timing while the safe trial only reports activation", async () => {
    const { pinia, store } = createLooksTestContext();
    store.$patch({
      button: {
        enabled: true,
        eyeSelect: true,
        eyeActivation: true,
        mouseActivation: true,
        keyboardActivation: false,
        joystickActivation: true,
        timeout: 1700,
        clickSound: false,
        animation: false,
        borders: 1,
        pageTurnMode: "mouseAndEyes"
      },
      ui: { exitButton: true },
      telemetryConsent: "disabled"
    });
    // @ts-expect-error a legacy layout must remain untouched by the safe trial
    store.typingLayout = "A";
    const actions = vi.fn();
    store.$onAction(actions);
    const before = JSON.parse(JSON.stringify(store.$state));
    const wrapper = mount(GazeSettings, {
      global: {
        plugins: [pinia],
        stubs: {
          SystemInteractionSettings: true,
          VSwitch: control("VSwitch"),
          VSelect: control("VSelect"),
          VSlider: Slider,
          VBtn: Slot
        }
      }
    });
    expect(store.$state).toEqual(before);
    await wrapper.get('[data-testid="settings-trial-button"]').trigger("click");
    expect(wrapper.get('[data-testid="settings-trial-status"]').text()).toBe("Сработало: 1");
    expect(actions).not.toHaveBeenCalled();
    expect(store.$state).toEqual(before);

    wrapper.getComponent(Slider).vm.$emit("update:modelValue", 2.3);
    await wrapper.vm.$nextTick();
    expect(store.button).toEqual({
      ...before.button,
      timeout: 2300
    });
    expect(wrapper.find(".keyboard-options").exists()).toBe(false);
    expect(store.typingLayout).toBe("A");
    wrapper.unmount();
  });
});
