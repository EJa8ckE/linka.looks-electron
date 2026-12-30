import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eStore } from "@/frontend/store/eStore";
import {
  addPersonalWord,
  forgetPersonalWords,
  learnPhrase,
  loadPersonalWords,
  matchPersonalWords,
  removePersonalWord,
  setRemembering
} from "@/frontend/services/personalWords";

const match = (prefix: string) => matchPersonalWords(loadPersonalWords().words, prefix);
const names = () => loadPersonalWords().words.map(({ word }) => word);

describe("personal words", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-30T12:00:00Z") });
    eStore.set("personalWordsV1", undefined);
  });
  afterEach(() => vi.useRealTimers());

  it("does not remember anything until it is switched on", () => {
    learnPhrase("позови Мурзика", "");
    expect(loadPersonalWords()).toEqual({ enabled: false, words: [] });
  });

  it("suggests a word after two spoken phrases and keeps the capital of a name", () => {
    setRemembering(true);
    learnPhrase("позови Мурзика", "");
    expect(match("м")).toEqual([]);
    learnPhrase("где Мурзика миска", "позови Мурзика");
    expect(match("м")).toEqual(["Мурзика"]);
  });

  it("does not take a capital at the start of a sentence for a name", () => {
    setRemembering(true);
    learnPhrase("Хочу чай. Массаж потом", "");
    expect(names()).toEqual(["хочу", "чай", "массаж", "потом"]);
  });

  it("counts a word once per phrase and only the text added since the last speech", () => {
    setRemembering(true);
    learnPhrase("масаж масаж", "");
    learnPhrase("масаж масаж", "масаж масаж");
    learnPhrase("масаж", "масаж масаж");
    learnPhrase("масаж масаж сегодня", "масаж масаж");
    expect(loadPersonalWords().words.map(({ word, count }) => [word, count])).toEqual([
      ["масаж", 1],
      ["сегодня", 1]
    ]);
    learnPhrase("планшеты", "планшет");
    expect(names()).toContain("планшеты");
  });

  it("skips short words, other alphabets and parts of mixed words", () => {
    setRemembering(true);
    learnPhrase("я и ты hello 5мин кое-кто дом", "");
    expect(names()).toEqual(["дом"]);
  });

  it("suggests a manual word at once, first, in the typed case and without remembering", () => {
    expect(addPersonalWord("  Мурзик ")).toBe(true);
    expect(loadPersonalWords().enabled).toBe(false);
    expect(match("м")).toEqual(["Мурзик"]);
    addPersonalWord("массаж");
    expect(match("Мас")).toEqual(["Массаж"]);
    expect(match("массаж")).toEqual([]);
    expect(match("")).toEqual([]);
  });

  it("rejects what is not one Russian word", () => {
    for (const text of ["", " ", "два слова", "cat", "а1", "я".repeat(41)])
      expect(addPersonalWord(text)).toBe(false);
    expect(names()).toEqual([]);
  });

  it("does not duplicate a word that differs only in case", () => {
    addPersonalWord("мурзик");
    addPersonalWord("Мурзик");
    expect(names()).toEqual(["Мурзик"]);
  });

  it("gives at most two words, frequent first, and lets old ones sink", () => {
    const day = Math.floor(Date.now() / 86_400_000);
    eStore.set("personalWordsV1", {
      enabled: true,
      words: [
        { word: "меня", manual: false, count: 3, last: day },
        { word: "мост", manual: false, count: 8, last: day - 120 },
        { word: "массаж", manual: false, count: 5, last: day }
      ]
    });
    expect(match("м")).toEqual(["массаж", "меня"]);
  });

  it("keeps at most 500 remembered words and every manual one", () => {
    const words = Array.from({ length: 500 }, (_, index) => ({
      word: "слово" + "а".repeat(index % 30) + String.fromCharCode(0x430 + (index % 32)),
      manual: false,
      count: 2,
      last: 1
    }));
    eStore.set("personalWordsV1", { enabled: true, words });
    addPersonalWord("Мурзик");
    learnPhrase("новинка", "");
    expect(loadPersonalWords().words).toHaveLength(501);
    expect(names()).toEqual(expect.arrayContaining(["Мурзик", "новинка"]));
  });

  it("deletes one word or all of them and leaves the switch alone", () => {
    setRemembering(true);
    addPersonalWord("Мурзик");
    addPersonalWord("массаж");
    removePersonalWord("Мурзик");
    expect(names()).toEqual(["массаж"]);
    forgetPersonalWords();
    expect(loadPersonalWords()).toEqual({ enabled: true, words: [] });
  });

  it("ignores damaged stored data", () => {
    for (const value of [null, "x", 5, { words: 1 }, { words: [null, { word: "<b>" }, 3] }]) {
      eStore.set("personalWordsV1", value);
      expect(loadPersonalWords()).toEqual({ enabled: false, words: [] });
    }
  });
});
