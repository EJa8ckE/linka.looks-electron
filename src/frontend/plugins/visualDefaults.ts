export type Appearance = "meadow" | "neutral";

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

export const MEADOW_MUTED_TEXT = "#3F5F4B";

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
    error: "#A72D3B",
    success: "#286442",
    warning: "#80521B",
    info: "#315C87"
  }
};
