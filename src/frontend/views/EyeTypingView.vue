<template>
  <section
    v-if="draftLoaded"
    class="typing variant-C"
    :class="{ 'has-error': error, 'output-bottom': outputAtBottom }"
    aria-label="Печать глазами"
  >
    <header class="commands" aria-label="Наборы, управление и речь">
      <eye-button aria-label="К наборам" @click="leave"
        ><typing-icon name="sets" /><small>Наборы</small></eye-button
      >
      <gaze-pause-button compact />
      <eye-button
        class="speech"
        color="primary"
        :aria-label="speaking ? 'Стоп' : 'Озвучить всё'"
        :disabled="!model.draft.text"
        @click="speaking ? stop() : speak()"
      >
        <typing-icon :name="speaking ? 'stop' : 'speak'" />
        <small>{{ speaking ? "Стоп" : "Говорить" }}</small>
      </eye-button>
    </header>

    <div
      ref="output"
      class="draft"
      role="textbox"
      aria-label="Черновик"
      aria-readonly="true"
      aria-multiline="true"
      tabindex="0"
    >
      <span>{{ beforeCaret }}</span
      ><span ref="caret" class="caret" aria-label="Курсор"></span><span>{{ afterCaret }}</span>
    </div>
    <eye-button
      class="clear"
      aria-label="Очистить всё"
      :disabled="!model.draft.text"
      @click="clearDraft"
      ><typing-icon name="clear" /><small>Очистить</small></eye-button
    >
    <p v-if="error" role="alert" class="status error">{{ error }}</p>

    <div class="predictions" aria-label="Подсказки слов">
      <eye-button
        v-for="index in SUGGESTION_SLOTS"
        :key="index"
        :disabled="!suggestions[index - 1]"
        :class="{
          'prediction-empty': !suggestions[index - 1],
          'prediction-personal': suggestions[index - 1]?.personal,
          'prediction-long': (suggestions[index - 1]?.word.length ?? 0) > 12
        }"
        :aria-label="suggestions[index - 1]?.word ?? predictionStatus"
        @click="acceptSuggestion(suggestions[index - 1])"
        ><template v-if="suggestions[index - 1]">{{ suggestions[index - 1]?.word }}</template
        ><template v-else
          ><span aria-hidden="true">—</span
          ><small>{{ index === 1 ? "Нет подсказок" : "Пусто" }}</small></template
        ></eye-button
      >
    </div>

    <nav class="modes" aria-label="Экран клавиатуры">
      <eye-button
        :aria-label="model.screen === 'letters' ? 'Цифры и знаки' : 'Буквы'"
        @click="model.show(model.screen === 'letters' ? 'symbols' : 'letters')"
        ><span aria-hidden="true">{{
          model.screen === "letters" ? "123 ?!" : model.language === "ru" ? "АБВ" : "ABC"
        }}</span
        ><small>{{ model.screen === "letters" ? "Цифры" : "Буквы" }}</small></eye-button
      >
      <eye-button
        :aria-label="letterCase.label"
        :aria-pressed="model.letterCase !== 'lower'"
        @click="model.nextLetterCase()"
        ><span aria-hidden="true">{{ letterCase.sign }}</span
        ><small>{{ letterCase.caption }}</small></eye-button
      >
      <eye-button
        aria-label="Ещё"
        :aria-pressed="model.screen === 'more'"
        @click="model.show('more')"
        ><span aria-hidden="true">•••</span><small>Ещё</small></eye-button
      >
    </nav>

    <div v-if="model.screen === 'more'" class="navigation" aria-label="Курсор и язык">
      <eye-button aria-label="В начало" @click="model.move(0)"
        ><typing-icon name="start" /><small>В начало</small></eye-button
      >
      <eye-button aria-label="Слово влево" @click="model.moveWord(-1)"
        ><typing-icon name="wordLeft" /><small>Слово влево</small></eye-button
      >
      <eye-button aria-label="Символ влево" @click="model.move(model.draft.caret - 1)"
        ><typing-icon name="left" /><small>Символ влево</small></eye-button
      >
      <eye-button
        class="language"
        :aria-label="model.language === 'ru' ? 'RU → EN' : 'EN → RU'"
        @click="changeLanguage"
        ><span aria-hidden="true">{{ model.language === "ru" ? "RU → EN" : "EN → RU" }}</span
        ><small>Язык</small></eye-button
      >
      <eye-button aria-label="В конец" @click="model.move(model.characters.length)"
        ><typing-icon name="end" /><small>В конец</small></eye-button
      >
      <eye-button aria-label="Слово вправо" @click="model.moveWord(1)"
        ><typing-icon name="wordRight" /><small>Слово вправо</small></eye-button
      >
      <eye-button aria-label="Символ вправо" @click="model.move(model.draft.caret + 1)"
        ><typing-icon name="right" /><small>Символ вправо</small></eye-button
      >
    </div>
    <template v-else>
      <div class="keys" aria-label="Клавиши">
        <div
          v-for="(row, index) in model.rows"
          :key="`${model.screen}-${index}`"
          class="key-row"
          :style="{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }"
        >
          <eye-button
            v-for="key in row"
            :key="key"
            :aria-label="key === '\n' ? 'Новая строка' : key"
            @click="model.insert(key)"
            ><template v-if="key === '\n'"
              ><typing-icon name="enter" /><small>Строка</small></template
            ><template v-else>{{ key }}</template></eye-button
          >
        </div>
      </div>
    </template>
    <eye-button class="space" aria-label="Пробел" @click="model.insert(' ')"
      ><typing-icon name="space" /><small>{{
        model.language === "ru" ? "Пробел" : "Space"
      }}</small></eye-button
    >
    <div class="editing" role="group" aria-label="Редактирование текста">
      <eye-button aria-label="Отменить" :disabled="!model.history.length" @click="model.undo()"
        ><typing-icon name="undo" /><small>Отмена</small></eye-button
      >
      <eye-button
        aria-label="Убрать символ"
        :disabled="model.draft.caret === 0"
        @click="model.backspace()"
        ><typing-icon name="character" /><small>Символ</small></eye-button
      >
      <eye-button
        aria-label="Убрать слово"
        :disabled="model.draft.caret === 0"
        @click="model.backspaceWord()"
        ><typing-icon name="word" /><small>Слово</small></eye-button
      >
    </div>
  </section>
  <section v-else class="typing typing-unavailable">
    <p role="alert">{{ error }}</p>
    <div class="commands">
      <gaze-pause-button />
      <eye-button @click="leave">К наборам</eye-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useRouter } from "vue-router";
import { useLooksStore } from "@/frontend/store";
import EyeButton from "@/frontend/components/EyeButton.vue";
import GazePauseButton from "@/frontend/components/GazePauseButton.vue";
import TypingIcon from "@/frontend/components/TypingIcon.vue";
import { EyeTyping } from "@/frontend/utils/eyeTyping";
import { loadTypingDraft, saveTypingDraft } from "@/frontend/services/typingDraft";
import {
  typingPredictor,
  releaseTypingPredictor,
  type TypingPredictor
} from "@/frontend/services/typingPredictor";
import {
  learnSpoken,
  loadPersonalWords,
  matchPersonalWords,
  resetSpoken,
  type PersonalWord
} from "@/frontend/services/personalWords";
import { TTS } from "@/frontend/utils/TTS";
import type { TypingEdit } from "@/common/typing";

const SUGGESTION_SLOTS = 5;

const props = defineProps<{ predictor?: TypingPredictor; exit?: () => void }>();
const router = useRouter();
const store = useLooksStore();
const outputAtBottom = computed(() => store.ui.outputPosition === "bottom");
const model = reactive(new EyeTyping());
const error = ref("");
const draftLoaded = ref(false);
try {
  model.draft = loadTypingDraft();
  draftLoaded.value = true;
} catch {
  error.value = "Не удалось загрузить черновик. Хранилище не изменено.";
}
const personalWords = shallowRef<readonly PersonalWord[]>([]);
function readPersonalWords() {
  try {
    personalWords.value = loadPersonalWords().words;
  } catch (error) {
    // The words only shorten typing; without them the keyboard works as before.
    console.error("Personal words are unavailable", error);
  }
}
readPersonalWords();
const speaking = ref(false);
let speechStopped = false;
const modelWords = shallowRef<readonly TypingEdit[]>([]);
const suggestions = computed<readonly TypingEdit[]>(() => {
  const personal = personalEdits();
  const words = modelWords.value;
  return [
    ...personal,
    ...words.filter(
      (edit, index) =>
        /^[а-яё]+$/iu.test(edit.word) &&
        words.findIndex((other) => other.word === edit.word) === index &&
        !personal.some(({ word }) => word.toLowerCase() === edit.word.toLowerCase())
    )
  ].slice(0, SUGGESTION_SLOTS);
});
const output = ref<HTMLElement | null>(null);
const caret = ref<HTMLElement | null>(null);
const beforeCaret = computed(() => model.characters.slice(0, model.draft.caret).join(""));
const afterCaret = computed(() => model.characters.slice(model.draft.caret).join(""));
const predictionStatus = "Нет подсказок";

watch(
  () => model.draft,
  (draft) => {
    if (!draft.text.trim()) resetSpoken();
    try {
      saveTypingDraft(draft);
      error.value = "";
    } catch {
      error.value = "Черновик не сохранён. Не закрывайте приложение.";
    }
  },
  { flush: "sync" }
);

watch(() => model.draft, scrollToCaret, { flush: "post" });
watch(outputAtBottom, scrollToCaret, { flush: "post" });

watch(
  () => [model.draft.text, model.draft.caret, model.language],
  async (_, __, onCleanup) => {
    let active = true;
    const controller = new AbortController();
    onCleanup(() => {
      active = false;
      controller.abort();
    });
    modelWords.value = [];
    if (!draftLoaded.value || model.language !== "ru" || !model.wordRange.prefix) return;
    try {
      const words = await (props.predictor ?? typingPredictor).suggest(
        { text: model.draft.text, caret: beforeCaret.value.length, language: model.language },
        controller.signal
      );
      if (active) modelWords.value = words;
    } catch {
      // Manual typing remains available when the predictor fails.
    }
  },
  { immediate: true, flush: "sync" }
);

function personalEdits(): TypingEdit[] {
  const { start, end, prefix } = model.wordRange;
  if (!draftLoaded.value || model.language !== "ru" || end !== model.draft.caret) return [];
  const before = model.characters.slice(0, start).join("");
  const after = model.characters.slice(end).join("");
  return matchPersonalWords(personalWords.value, prefix).map((word) => {
    // As with the model's words: a space is added only at the end of the text.
    const typed = before + word + (after ? "" : " ");
    const caret = Array.from(typed).length + (after.startsWith(" ") ? 1 : 0);
    return { word, personal: true, draft: { text: typed + after, caret } };
  });
}

function leave() {
  if (props.exit) props.exit();
  else void router.push("/§");
}

function acceptSuggestion(edit: TypingEdit | undefined) {
  if (!edit) return;
  if (suggestions.value.includes(edit)) model.accept(edit.draft);
}

const letterCase = computed(
  () =>
    ({
      lower: { label: "Большая буква", sign: "Аа", caption: "Большая" },
      once: { label: "Все буквы большие", sign: "А", caption: "Одна" },
      upper: { label: "Маленькие буквы", sign: "АА", caption: "Все" }
    })[model.letterCase]
);

// Both are one-off actions, so typing continues without an extra step back.
function changeLanguage() {
  model.language = model.language === "ru" ? "en" : "ru";
  model.show("letters");
}

function clearDraft() {
  model.clear();
  // An empty draft has nothing to move the caret over.
  if (model.screen === "more") model.show("letters");
}

function scrollToCaret() {
  if (output.value && caret.value) output.value.scrollTop = caret.value.offsetTop;
}

onMounted(scrollToCaret);

async function speak() {
  if (speaking.value || !model.draft.text) return;
  speaking.value = true;
  speechStopped = false;
  const text = model.draft.text;
  try {
    const result = await TTS.instance.playText(text);
    if (result === "completed" && !speechStopped) rememberWords(text);
  } catch {
    if (!speechStopped) error.value = "Не удалось озвучить текст. Текст не изменён.";
  } finally {
    speaking.value = false;
  }
}

function rememberWords(text: string) {
  try {
    learnSpoken(text);
    readPersonalWords();
  } catch (error) {
    console.error("Personal words were not saved", error);
  }
}

function stop() {
  speechStopped = true;
  TTS.instance.stop();
}

onBeforeUnmount(() => {
  // Other screens cannot resume control, so a pause must not outlive this one.
  store.updateButton({ enabled: true });
  if (speaking.value) stop();
  if (!props.predictor)
    void releaseTypingPredictor().catch((error) => console.error("Typing cleanup failed", error));
});
</script>

<style scoped>
.typing {
  --output-row: 1;
  --error-row: 2;
  --suggestion-row: 2;
  --key-row: 3;
  --edit-row: 6;
  --clear-width: calc((100% - 80px) / 8);
  --output-height: clamp(96px, calc(var(--typing-height, 100dvh) / 6), 180px);
  box-sizing: border-box;
  height: 100%;
  display: grid;
  /* Eleven letters and one side key; the wide gap keeps gaze on the last letter off the side key. */
  grid-template-columns: minmax(0, 11fr) minmax(0, 1fr);
  grid-template-rows: var(--output-height) repeat(5, minmax(0, 1fr));
  gap: 6px 16px;
  padding: 8px;
  color: rgb(var(--v-theme-on-surface));
  background: color-mix(in srgb, rgb(var(--v-theme-secondary)) 12%, rgb(var(--v-theme-background)));
  overflow: hidden;
}
.has-error {
  --suggestion-row: 3;
  --key-row: 4;
  --edit-row: 7;
  grid-template-rows: var(--output-height) 36px repeat(5, minmax(0, 1fr));
}
.output-bottom {
  --suggestion-row: 1;
  --key-row: 2;
  --edit-row: 5;
  --output-row: 6;
  grid-template-rows: repeat(5, minmax(0, 1fr)) var(--output-height);
}
.output-bottom.has-error {
  --suggestion-row: 2;
  --key-row: 3;
  --edit-row: 6;
  --output-row: 7;
  --error-row: 1;
  grid-template-rows: 36px repeat(5, minmax(0, 1fr)) var(--output-height);
}
.typing-unavailable {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(129px, 1fr);
}
.typing-unavailable .commands {
  grid-column: 1;
  width: 100%;
  grid-row: 2;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.commands,
.modes,
.editing,
.predictions,
.keys,
.key-row,
.navigation {
  display: grid;
  gap: 6px;
  min-height: 0;
  min-width: 0;
}
/* The bottom row shares its width as 3 + 2 + 3 keys, with the space bar in the middle. */
.commands,
.editing {
  grid-column: 1 / -1;
  width: calc((100% - 20px) * 3 / 8);
}
.commands {
  grid-row: var(--edit-row);
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 10px;
}
.modes {
  grid-column: 2;
  grid-row: var(--key-row) / span 3;
  grid-template-rows: repeat(3, minmax(0, 1fr));
}
.editing {
  justify-self: end;
  grid-row: var(--edit-row);
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 10px;
}
.predictions {
  grid-column: 1 / -1;
  grid-row: var(--suggestion-row);
  grid-template-columns: repeat(5, minmax(0, 1fr));
  column-gap: 10px;
}
.keys,
.navigation {
  grid-column: 1;
  grid-row: var(--key-row) / span 3;
}
.error {
  grid-column: 1 / -1;
  grid-row: var(--error-row);
  font-size: 16px;
  line-height: 18px;
}
.key-row {
  width: 100%;
}
.status {
  align-self: center;
  margin: 0;
}
.keys {
  grid-template-rows: repeat(3, minmax(0, 1fr));
}
.navigation {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
}
/* Seven actions in eight cells: the language key takes the whole last column. */
.navigation :deep(.language) {
  grid-column: 4;
  grid-row: 1 / -1;
}
.typing :deep(.eyebtn) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-radius: 10px;
  font-size: clamp(24px, 3vw, 40px);
  line-height: 1.1;
  white-space: nowrap;
  padding: 4px;
}
.typing :deep(small) {
  font-size: clamp(14px, 1.35vw, 18px);
  font-weight: 600;
  line-height: 1.2;
  white-space: normal;
  overflow-wrap: anywhere;
}
.predictions,
.modes,
.commands,
.editing,
.keys,
.navigation {
  border-radius: 10px;
  outline: 1px solid color-mix(in srgb, rgb(var(--v-theme-secondary)) 55%, transparent);
  outline-offset: 2px;
}
.modes :deep(.eyebtn),
.navigation :deep(.eyebtn) {
  background: color-mix(in srgb, rgb(var(--v-theme-secondary)) 24%, rgb(var(--v-theme-surface)));
  font-size: clamp(20px, 2.4vw, 34px);
  font-weight: 600;
}
.modes :deep(.eyebtn) {
  font-size: clamp(16px, 2.1vw, 34px);
  padding: 4px 0;
}
.modes :deep(small) {
  font-size: clamp(12px, 1.3vw, 18px);
}
.commands :deep(.eyebtn:not(.speech)) {
  background: color-mix(in srgb, rgb(var(--v-theme-secondary)) 8%, rgb(var(--v-theme-surface)));
}
.editing :deep(.eyebtn) {
  background: color-mix(in srgb, rgb(var(--v-theme-primary)) 9%, rgb(var(--v-theme-surface)));
}
.typing :deep(.space) {
  grid-column: 1 / -1;
  grid-row: var(--edit-row);
  justify-self: center;
  width: calc((100% - 20px) / 4);
  border: 2px solid rgb(var(--v-theme-primary));
  background: color-mix(in srgb, rgb(var(--v-theme-primary)) 9%, rgb(var(--v-theme-surface)));
}
.typing :deep(.typing-icon) {
  font-size: clamp(28px, 3vw, 40px);
}
.typing :deep(.space .typing-icon) {
  width: 2em;
}
.typing :deep(.eyebtn:focus-visible),
.draft:focus-visible {
  outline: 3px solid rgb(var(--v-theme-on-surface));
  outline-offset: -5px;
}
.typing :deep(.eyebtn.isInside) {
  box-shadow: inset 0 0 0 4px rgb(var(--v-theme-primary));
}
.typing :deep(.gaze-pause strong) {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.predictions :deep(.eyebtn) {
  background: color-mix(in srgb, rgb(var(--v-theme-primary)) 12%, rgb(var(--v-theme-surface)));
  font-size: clamp(20px, 2.4vw, 42px);
  font-weight: 600;
  white-space: normal;
  overflow-wrap: anywhere;
}
/* The button hides what does not fit, and a word must be readable before it is chosen. */
.predictions :deep(.prediction-long) {
  font-size: clamp(16px, 1.7vw, 30px);
  line-height: 1.15;
}
.predictions :deep(.prediction-personal) {
  /* A frame would look like the button under the gaze, so the mark is a strip at the bottom. */
  background-image: linear-gradient(rgb(var(--v-theme-primary)), rgb(var(--v-theme-primary)));
  background-position: bottom;
  background-repeat: no-repeat;
  background-size: 100% 8px;
}
.predictions :deep(.prediction-empty) {
  background: color-mix(in srgb, rgb(var(--v-theme-secondary)) 5%, rgb(var(--v-theme-surface)));
  border-style: dashed;
  color: color-mix(in srgb, rgb(var(--v-theme-on-surface)) 75%, rgb(var(--v-theme-surface)));
}
.keys :deep(.eyebtn) {
  font-size: clamp(32px, 4vw, 56px);
  line-height: 1.1;
}
.typing :deep([aria-pressed="true"]) {
  box-shadow: inset 0 0 0 3px rgb(var(--v-theme-primary));
}
/* As wide as the keys of the bottom row and away from the other erasing keys. */
.typing :deep(.clear) {
  grid-column: 1 / -1;
  grid-row: var(--output-row);
  justify-self: end;
  width: var(--clear-width);
  background: color-mix(in srgb, rgb(var(--v-theme-error)) 10%, rgb(var(--v-theme-surface)));
}
.draft {
  grid-column: 1 / -1;
  grid-row: var(--output-row);
  box-sizing: border-box;
  width: calc(100% - var(--clear-width) - 10px);
  min-height: 0;
  position: relative;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: clamp(32px, 3vw, 56px);
  line-height: 1.2;
  padding: 8px 12px;
  border: 2px solid rgb(var(--v-theme-secondary));
  border-left: 6px solid rgb(var(--v-theme-primary));
  background: rgb(var(--v-theme-surface));
  border-radius: 10px;
}
.caret {
  position: relative;
  display: inline-block;
  width: 0;
  height: 1em;
  vertical-align: text-bottom;
}
.caret::after {
  content: "";
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  border-inline-start: 2px solid rgb(var(--v-theme-primary));
  pointer-events: none;
}
</style>
