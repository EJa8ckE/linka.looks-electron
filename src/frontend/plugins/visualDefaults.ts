export type Appearance = "meadow" | "mist" | "sky" | "sand" | "lavender" | "rose" | "neutral";

export const CALM_COLORS = {
  primary: "#197377",
  accent: "#E2EEEA",
  secondary: "#778C84"
};

export const MONO_COLORS = {
  primary: "#DDDDDD",
  accent: "#FFFFFF",
  secondary: "#000000"
};

// Sunny Meadow from linkasu/linka.plays-electron. Its yellow accent and blue secondary have other
// roles there, so the service button fill and the card outline come from other tokens.
export const MEADOW_COLORS = {
  primary: "#24633B",
  accent: "#E0EBCC",
  secondary: "#3E7443"
};

const STATUS_COLORS = {
  error: "#A72D3B",
  success: "#286442",
  warning: "#80521B",
  info: "#315C87"
};

export const BASE_COLORS: Record<Appearance, Record<string, string>> = {
  neutral: {
    background: "#F6F7F4",
    surface: "#FFFFFF",
    "on-surface": "#243431",
    "on-background": "#243431",
    error: "#A33838",
    success: "#28675F",
    warning: "#835B16",
    info: "#197377"
  },
  meadow: {
    background: "#EAF7DE",
    surface: "#FFFBED",
    "on-surface": "#153D29",
    "on-background": "#153D29",
    ...STATUS_COLORS
  },
  mist: {
    background: "#F4F8EF",
    surface: "#FFFFFC",
    "on-surface": "#24402F",
    "on-background": "#24402F",
    ...STATUS_COLORS
  },
  sky: {
    background: "#EEF5FA",
    surface: "#FFFFFF",
    "on-surface": "#1D3448",
    "on-background": "#1D3448",
    ...STATUS_COLORS
  },
  sand: {
    background: "#F8F2E7",
    surface: "#FFFDF8",
    "on-surface": "#3F3020",
    "on-background": "#3F3020",
    ...STATUS_COLORS
  },
  lavender: {
    background: "#F4F1FA",
    surface: "#FFFFFF",
    "on-surface": "#2E2847",
    "on-background": "#2E2847",
    ...STATUS_COLORS
  },
  rose: {
    background: "#FBF2EF",
    surface: "#FFFEFD",
    "on-surface": "#452B28",
    "on-background": "#452B28",
    ...STATUS_COLORS
  }
};

type SchemeColors = typeof MEADOW_COLORS;

// The order here is the order of the buttons in the settings.
export const COLOR_SCHEMES: readonly {
  title: string;
  appearance: Appearance;
  colors: SchemeColors;
}[] = [
  { title: "Солнечный луг", appearance: "meadow", colors: MEADOW_COLORS },
  {
    title: "Бледный луг",
    appearance: "mist",
    colors: { primary: "#3A6B52", accent: "#E8F0E1", secondary: "#77937B" }
  },
  {
    title: "Утреннее небо",
    appearance: "sky",
    colors: { primary: "#2F6690", accent: "#DCE9F4", secondary: "#728EA6" }
  },
  {
    title: "Тёплый песок",
    appearance: "sand",
    colors: { primary: "#85582C", accent: "#F0E4D0", secondary: "#A38663" }
  },
  {
    title: "Лаванда",
    appearance: "lavender",
    colors: { primary: "#61549A", accent: "#E6E0F3", secondary: "#8F85B0" }
  },
  {
    title: "Пыльная роза",
    appearance: "rose",
    colors: { primary: "#96504C", accent: "#F5E1DB", secondary: "#A9817B" }
  },
  { title: "Спокойная", appearance: "neutral", colors: CALM_COLORS },
  { title: "Чёрно-белая", appearance: "neutral", colors: MONO_COLORS }
];

export function isAppearance(value: unknown): value is Appearance {
  return typeof value === "string" && Object.hasOwn(BASE_COLORS, value);
}

export function defaultColors(appearance: Appearance): SchemeColors {
  return COLOR_SCHEMES.find((scheme) => scheme.appearance === appearance)!.colors;
}
