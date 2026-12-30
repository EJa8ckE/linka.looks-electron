<template>
  <setting-row v-slot="{ id }" title="Русский голос">
    <div class="voice">
      <v-select
        :id="id"
        v-model="voiceRu"
        :items="ruVoices"
        item-value="value"
        item-title="text"
        hide-details
      />
      <v-btn
        variant="tonal"
        aria-label="Прослушать русский"
        :loading="playingLanguage === 'ru'"
        :disabled="isPlayingExample || !voiceRu || !ruVoices.length"
        @click="playExample('ru')"
        >Прослушать</v-btn
      >
    </div>
  </setting-row>
  <setting-row v-slot="{ id }" title="Английский голос">
    <div class="voice">
      <v-select
        :id="id"
        v-model="voiceEn"
        :items="enVoices"
        item-value="value"
        item-title="text"
        hide-details
      />
      <v-btn
        variant="tonal"
        aria-label="Прослушать английский"
        :loading="playingLanguage === 'en'"
        :disabled="isPlayingExample || !voiceEn || !enVoices.length"
        @click="playExample('en')"
        >Прослушать</v-btn
      >
    </div>
  </setting-row>
  <p v-if="previewError" role="alert" class="mt-3">{{ previewError }}</p>
</template>

<script lang="ts" setup>
import { TTS } from "@/frontend/utils/TTS";
import { computed, ref } from "vue";
import { useLooksStore } from "@/frontend/store";
import SettingRow from "./SettingRow.vue";

const store = useLooksStore();
const isPlayingExample = ref(false);
const playingLanguage = ref<"ru" | "en">();
const previewError = ref("");

const voices = TTS.voices;

const ruVoices = computed(() => voices.filter((voice) => voice.langCode?.startsWith("ru")));
const enVoices = computed(() => voices.filter((voice) => voice.langCode?.startsWith("en")));

const voiceRu = computed({
  get() {
    return store.voiceRu;
  },
  set(value: string) {
    store.setVoice("ru", value);
  }
});

const voiceEn = computed({
  get() {
    return store.voiceEn;
  },
  set(value: string) {
    store.setVoice("en", value);
  }
});

function playExample(lang: "ru" | "en") {
  if (isPlayingExample.value) return;
  isPlayingExample.value = true;
  playingLanguage.value = lang;
  previewError.value = "";

  const value = lang === "ru" ? voiceRu.value : voiceEn.value;
  const sample = lang === "ru" ? "Привет" : "Hello";
  void TTS.instance
    .playText(sample, value)
    .catch(() => {
      previewError.value = "Не удалось воспроизвести пример. Попробуйте ещё раз.";
    })
    .finally(() => {
      isPlayingExample.value = false;
      playingLanguage.value = undefined;
    });
}
</script>

<style scoped>
.voice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}
</style>
