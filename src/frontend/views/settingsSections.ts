export const SETTINGS_SECTIONS = [
  { id: "gaze", title: "Взгляд", icon: "mdi-eye-outline" },
  { id: "input", title: "Клавиатура, мышь, джойстик", icon: "mdi-keyboard-outline" },
  { id: "viewing", title: "Просмотр наборов", icon: "mdi-view-grid-outline" },
  { id: "words", title: "Личные слова", icon: "mdi-book-account-outline" },
  { id: "appearance", title: "Внешний вид", icon: "mdi-palette-outline" },
  { id: "voice", title: "Голос", icon: "mdi-volume-high" },
  { id: "privacy", title: "Конфиденциальность", icon: "mdi-lock-outline" }
] as const;

export type SectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

/** "bubble" is the older address of the gaze point, which now lives in the gaze section. */
export function resolveSection(value: unknown): SectionId {
  return SETTINGS_SECTIONS.find(({ id }) => id === value)?.id ?? "gaze";
}
