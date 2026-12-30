<template>
  <setting-row
    v-slot="{ id, hintId }"
    title="Запоминать мои слова"
    hint="После кнопки «Говорить» слова из фразы учитываются только на этом компьютере. Сами фразы не сохраняются."
  >
    <v-switch
      :id="id"
      :model-value="data.enabled"
      :aria-describedby="hintId"
      @update:model-value="change(() => setRemembering($event === true))"
    />
  </setting-row>
  <setting-row
    v-slot="{ id, hintId }"
    stacked
    title="Добавить слово"
    hint="Имя, кличка или любимое слово. Другие формы, например «Мурзика», добавляются отдельно."
  >
    <form class="add-word" @submit.prevent="add">
      <v-text-field
        :id="id"
        v-model="text"
        variant="outlined"
        autocomplete="off"
        hide-details="auto"
        :aria-describedby="hintId"
        :error-messages="invalid ? 'Введите одно слово русскими буквами.' : undefined"
        @update:model-value="invalid = false"
      />
      <v-btn type="submit" color="primary" variant="flat">Добавить</v-btn>
    </form>
  </setting-row>
  <div class="words">
    <h3 id="personal-words-title">Мои слова</h3>
    <p v-if="!words.length">Пока пусто.</p>
    <ul v-else aria-labelledby="personal-words-title">
      <li v-for="item in words" :key="item.word">
        <b>{{ item.word }}</b>
        <span>{{ describe(item) }}</span>
        <v-btn
          variant="text"
          color="primary"
          :aria-label="`Удалить «${item.word}»`"
          @click="change(() => removePersonalWord(item.word))"
          >Удалить</v-btn
        >
      </li>
    </ul>
  </div>
  <setting-row
    v-if="words.length"
    action
    title="Забыть все слова"
    hint="Удалит весь список, и добавленные вручную слова тоже. Вернуть его будет нельзя."
  >
    <div v-if="confirming" class="confirm">
      <v-btn variant="outlined" @click="confirming = false">Отмена</v-btn>
      <v-btn color="error" variant="flat" @click="forget">Да, забыть всё</v-btn>
    </div>
    <v-btn v-else variant="outlined" @click="confirming = true">Забыть всё</v-btn>
  </setting-row>
  <p v-if="failed" role="alert">Не удалось сохранить. Список не изменён.</p>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import {
  addPersonalWord,
  forgetPersonalWords,
  isSuggested,
  loadPersonalWords,
  rankPersonalWords,
  removePersonalWord,
  setRemembering,
  type PersonalWord
} from "@/frontend/services/personalWords";
import SettingRow from "./SettingRow.vue";

const data = ref(loadPersonalWords());
const words = computed(() => rankPersonalWords(data.value.words));
const text = ref("");
const invalid = ref(false);
const failed = ref(false);
const confirming = ref(false);

function change<T>(action: () => T): T | undefined {
  try {
    const result = action();
    data.value = loadPersonalWords();
    failed.value = false;
    return result;
  } catch {
    failed.value = true;
    return undefined;
  }
}

function add() {
  const added = change(() => addPersonalWord(text.value));
  invalid.value = added === false;
  if (added) text.value = "";
}

function forget() {
  change(forgetPersonalWords);
  confirming.value = false;
}

function describe(item: PersonalWord) {
  const teens = item.count % 100 >= 12 && item.count % 100 <= 14;
  const few = item.count % 10 >= 2 && item.count % 10 <= 4 && !teens;
  const said = `сказано ${item.count} ${few ? "раза" : "раз"}`;
  if (item.manual) return item.count ? `добавлено вручную, ${said}` : "добавлено вручную";
  return isSuggested(item) ? said : `${said}, пока не подсказывается`;
}
</script>

<style scoped>
.add-word,
.confirm {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 12px;
}
.add-word > :first-child {
  flex: 1 1 260px;
}
.words {
  padding: 16px 0;
  border-top: 1px solid var(--linka-border);
}
.words h3 {
  font-size: 1rem;
}
.words ul {
  max-height: 340px;
  margin: 8px 0 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.words li {
  display: flex;
  align-items: center;
  gap: 16px;
  border-top: 1px solid var(--linka-border);
}
.words b {
  flex: 0 1 220px;
  overflow-wrap: anywhere;
}
.words span {
  flex: 1;
  font-size: 0.875rem;
}
</style>
