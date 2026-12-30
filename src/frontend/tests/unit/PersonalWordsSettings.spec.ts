import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PersonalWordsSettings from "@/frontend/components/Settings/PersonalWordsSettings.vue";
import { loadPersonalWords } from "@/frontend/services/personalWords";
import { eStore } from "@/frontend/store/eStore";

const word = (word: string, count: number, manual = false) => ({
  word,
  manual,
  count,
  last: 20000
});
const setup = () =>
  mount(PersonalWordsSettings, {
    global: {
      stubs: {
        "v-btn": { template: "<button><slot /></button>" },
        "v-switch": {
          props: ["modelValue"],
          template: `<input type="checkbox" :checked="modelValue" @change="$emit('update:modelValue', $event.target.checked)" />`
        },
        "v-text-field": {
          props: ["modelValue", "errorMessages"],
          template: `<div><input class="text" :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" /><em>{{ errorMessages }}</em></div>`
        }
      }
    }
  });
const press = (wrapper: ReturnType<typeof setup>, text: string) =>
  wrapper
    .findAll("button")
    .find((button) => button.text() === text)!
    .trigger("click");

describe("personal words settings", () => {
  beforeEach(() => eStore.set("personalWordsV1", undefined));

  it("is off by default and saves the switch", async () => {
    const wrapper = setup();
    const toggle = wrapper.get<HTMLInputElement>('input[type="checkbox"]');
    expect(toggle.element.checked).toBe(false);
    await toggle.setValue(true);
    expect(loadPersonalWords().enabled).toBe(true);
  });

  it("adds a word, explains a wrong one and keeps its text", async () => {
    const wrapper = setup();
    await wrapper.get(".text").setValue("два слова");
    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain("одно слово русскими буквами");
    expect(wrapper.get<HTMLInputElement>(".text").element.value).toBe("два слова");
    await wrapper.get(".text").setValue("Мурзик");
    await wrapper.get("form").trigger("submit");
    expect(wrapper.get("li").text()).toContain("добавлено вручную");
    expect(wrapper.get<HTMLInputElement>(".text").element.value).toBe("");
  });

  it("shows how often a word was spoken and deletes only the chosen one", async () => {
    eStore.set("personalWordsV1", {
      enabled: true,
      words: [word("массаж", 4), word("планшет", 12), word("чай", 1)]
    });
    const wrapper = setup();
    expect(wrapper.findAll("li span").map((item) => item.text())).toEqual([
      "сказано 12 раз",
      "сказано 4 раза",
      "сказано 1 раз, пока не подсказывается"
    ]);
    await wrapper.findAll("li button")[0].trigger("click");
    expect(loadPersonalWords().words.map((item) => item.word)).toEqual(["массаж", "чай"]);
  });

  it("forgets everything only after a confirmation", async () => {
    eStore.set("personalWordsV1", { enabled: true, words: [word("массаж", 4)] });
    const wrapper = setup();
    await press(wrapper, "Забыть всё");
    await press(wrapper, "Отмена");
    expect(loadPersonalWords().words).toHaveLength(1);
    await press(wrapper, "Забыть всё");
    await press(wrapper, "Да, забыть всё");
    expect(loadPersonalWords()).toEqual({ enabled: true, words: [] });
  });

  it("reports a failed save", async () => {
    const wrapper = setup();
    vi.mocked(eStore.set).mockImplementationOnce(() => {
      throw new Error("disk");
    });
    await wrapper.get('input[type="checkbox"]').setValue(true);
    expect(wrapper.get('[role="alert"]').text()).toContain("Не удалось сохранить");
  });
});
