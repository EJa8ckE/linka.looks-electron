import { eStore } from "@/frontend/store/eStore";

export interface PersonalWord {
  word: string;
  /** Added by hand: suggested at once and never dropped to make room. */
  manual: boolean;
  /** Spoken phrases that contained the word. */
  count: number;
  /** Day of the last use, in whole days since 1970. */
  last: number;
}

export interface PersonalWords {
  enabled: boolean;
  words: PersonalWord[];
}

const key = "personalWordsV1";
const MIN_PHRASES = 2;
const MIN_LEARNED_LENGTH = 3;
const MAX_LENGTH = 25;
const MAX_LEARNED = 500;
const HALF_LIFE_DAYS = 30;
const MAX_SUGGESTIONS = 2;

const today = () => Math.floor(Date.now() / 86_400_000);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const capitalize = (word: string) => word[0].toUpperCase() + word.slice(1);

function isWord(value: unknown): value is PersonalWord {
  if (typeof value !== "object" || value === null) return false;
  const { word, manual, count, last } = value as Record<string, unknown>;
  return (
    typeof word === "string" &&
    word.length <= MAX_LENGTH &&
    /^[а-яё]+$/iu.test(word) &&
    typeof manual === "boolean" &&
    Number.isSafeInteger(count) &&
    (count as number) >= 0 &&
    Number.isSafeInteger(last)
  );
}

export function loadPersonalWords(): PersonalWords {
  const value = eStore.get(key) as Partial<PersonalWords> | null | undefined;
  return {
    enabled: value?.enabled === true,
    words: Array.isArray(value?.words)
      ? value.words.filter(isWord).map((word) => ({ ...word }))
      : []
  };
}

function update(change: (data: PersonalWords) => void) {
  const data = loadPersonalWords();
  change(data);
  eStore.set(key, data);
}

export function setRemembering(enabled: boolean) {
  update((data) => {
    data.enabled = enabled;
  });
}

/** Returns false when the text is not a single Russian word. */
export function addPersonalWord(text: string): boolean {
  const word = text.trim();
  if (word.length > MAX_LENGTH || !/^[а-яё]+$/iu.test(word)) return false;
  update(({ words }) => {
    const known = words.find((item) => same(item.word, word));
    if (known) Object.assign(known, { word, manual: true });
    else words.push({ word, manual: true, count: 0, last: today() });
  });
  return true;
}

export function removePersonalWord(word: string) {
  update((data) => {
    data.words = data.words.filter((item) => !same(item.word, word));
  });
}

export function forgetPersonalWords() {
  update((data) => {
    data.words = [];
  });
}

const score = ({ count, last }: PersonalWord) =>
  count * 0.5 ** (Math.max(0, today() - last) / HALF_LIFE_DAYS);

export const isSuggested = ({ manual, count }: PersonalWord) => manual || count >= MIN_PHRASES;

export function rankPersonalWords(words: readonly PersonalWord[]): PersonalWord[] {
  return [...words].sort(
    (a, b) =>
      Number(b.manual) - Number(a.manual) ||
      score(b) - score(a) ||
      a.word.localeCompare(b.word, "ru")
  );
}

/** The draft stays after speaking, so only what was added since then is a new phrase. */
function newPart(text: string, previous: string) {
  if (!previous || !text.startsWith(previous)) return previous.startsWith(text) ? "" : text;
  // The last spoken word may have been continued: "мам" → "мама".
  const start = /\p{L}$/u.test(previous) && /^\p{L}/u.test(text.slice(previous.length));
  return text.slice(start ? previous.search(/\p{L}+$/u) : previous.length);
}

export function learnPhrase(text: string, previous: string) {
  if (!loadPersonalWords().enabled) return;
  const spoken = new Map<string, string>();
  const part = newPart(text, previous);
  for (const match of part.matchAll(/(?<![\p{L}\p{N}-])[а-яё]+(?![\p{L}\p{N}-])/giu)) {
    const [word] = match;
    if (word.length < MIN_LEARNED_LENGTH || word.length > MAX_LENGTH) continue;
    const lower = word.toLowerCase();
    // A capital inside a sentence means a name; at its start it says nothing.
    const inside = /[\p{L}\p{N},:;]["«(]*\s+["«(]*$/u.test(part.slice(0, match.index));
    const name = inside && word === capitalize(lower);
    if (name || !spoken.has(lower)) spoken.set(lower, name ? word : lower);
  }
  if (!spoken.size) return;
  update((data) => {
    for (const [lower, word] of spoken) {
      const known = data.words.find((item) => same(item.word, lower));
      if (!known) data.words.push({ word, manual: false, count: 1, last: today() });
      else {
        known.count++;
        known.last = today();
        if (!known.manual && word !== lower) known.word = word;
      }
    }
    const kept = rankPersonalWords(data.words.filter(({ manual }) => !manual)).slice(
      0,
      MAX_LEARNED
    );
    data.words = data.words.filter((item) => item.manual || kept.includes(item));
  });
}

let spokenText = "";

/** Called after a phrase was spoken to the end. */
export function learnSpoken(text: string) {
  const previous = spokenText;
  spokenText = text;
  learnPhrase(text, previous);
}

/** An emptied draft starts over: the same phrase typed again is a new one. */
export function resetSpoken() {
  spokenText = "";
}

export function matchPersonalWords(words: readonly PersonalWord[], prefix: string): string[] {
  if (!prefix) return [];
  const lower = prefix.toLowerCase();
  const capital = prefix[0] !== lower[0];
  return rankPersonalWords(
    words.filter((item) => isSuggested(item) && item.word.toLowerCase().startsWith(lower))
  )
    .map(({ word }) => (capital ? capitalize(word) : word))
    .filter((word) => word !== prefix)
    .slice(0, MAX_SUGGESTIONS);
}
