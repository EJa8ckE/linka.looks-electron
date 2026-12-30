import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BASE_COLORS, CALM_COLORS, COLOR_SCHEMES } from "@/frontend/plugins/visualDefaults";

function luminance(hex: string) {
  const rgb = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  return rgb.reduce(
    (sum, value, index) =>
      sum +
      (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) *
        [0.2126, 0.7152, 0.0722][index],
    0
  );
}

function contrast(first: string, second: string) {
  const [dark, light] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

describe("calm visual defaults", () => {
  it("keeps text and functional boundaries readable on the standard surfaces", () => {
    expect(contrast(CALM_COLORS.primary, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#243431", "#F6F7F4")).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#536761", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(CALM_COLORS.secondary, "#FFFFFF")).toBeGreaterThanOrEqual(3);
    expect(contrast(CALM_COLORS.secondary, "#F6F7F4")).toBeGreaterThanOrEqual(3);
  });

  const css = readFileSync(resolve("src/frontend/styles/meadow.css"), "utf8");

  it.each(COLOR_SCHEMES.filter((scheme) => scheme.appearance !== "neutral"))(
    "keeps the palette readable on every surface it paints: $title",
    ({ appearance, colors }) => {
      const base = BASE_COLORS[appearance];
      const { surface, background, "on-surface": text } = base;
      const block = css.split(`:root[data-appearance="${appearance}"] {`)[1].split("}")[0];
      const variable = (name: string) =>
        block.match(new RegExp(`--linka-${name}: (#[0-9a-f]{6});`))![1].toUpperCase();
      expect([variable("canvas"), variable("surface"), variable("text")]).toEqual([
        background,
        surface,
        text
      ]);
      for (const fill of [surface, background, colors.accent]) {
        expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(variable("muted"), fill)).toBeGreaterThanOrEqual(4.5);
      }
      for (const fill of [surface, background]) {
        expect(contrast(colors.primary, fill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors.secondary, fill)).toBeGreaterThanOrEqual(3);
        for (const role of ["error", "success", "warning", "info"])
          expect(contrast(base[role], fill), role).toBeGreaterThanOrEqual(4.5);
      }
    }
  );
});
