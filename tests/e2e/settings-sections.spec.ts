import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { SETTINGS_SECTIONS } from "../../src/frontend/views/settingsSections";
import {
  cleanupE2EContext,
  createE2EContext,
  devServerUrl,
  firstTestWindow,
  launchTestElectron
} from "./helpers";

const screenshotDir = resolve(process.env.UX_SCREENSHOT_DIR || "test-results/settings");

test("settings sections stay readable in every scheme and window size", async () => {
  test.setTimeout(120000);
  mkdirSync(screenshotDir, { recursive: true });
  const context = createE2EContext(true, "meadow");
  const app = await launchTestElectron(context);
  try {
    const page = await firstTestWindow(app);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const scheme of ["Солнечный луг", "Спокойная", "Чёрно-белая"]) {
      await page.goto(`${devServerUrl}/#/settings?section=appearance`);
      await page.getByRole("button", { name: scheme, exact: true }).click();
      for (const [width, height] of [
        [1280, 800],
        [800, 600]
      ]) {
        await page.setViewportSize({ width, height });
        for (const { id, title } of SETTINGS_SECTIONS) {
          const item = page.locator(".settings-nav").getByRole("button", { name: title });
          await item.click();
          await expect(item).toHaveAttribute("aria-current", "page");
          await expect(page.getByRole("heading", { name: title, exact: true })).toBeInViewport();
          const heading = await page
            .getByRole("heading", { name: title, exact: true })
            .boundingBox();
          expect(heading!.y, `${scheme} ${width} ${id}: heading under the app bar`).toBeGreaterThan(
            64
          );
          const problems = await page.locator(".settings-view").evaluate((view) => {
            const found: string[] = [];
            const limit = document.documentElement.clientWidth;
            const channels = (color: string) => (color.match(/[\d.]+/g) ?? []).map(Number);
            const luminance = (color: number[]) =>
              color
                .slice(0, 3)
                .map((value) => value / 255)
                .map((value) =>
                  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
                )
                .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
            const contrast = (element: Element) => {
              let parent: Element | null = element;
              while (parent && (channels(getComputedStyle(parent).backgroundColor)[3] ?? 1) < 1)
                parent = parent.parentElement;
              const back = luminance(channels(getComputedStyle(parent!).backgroundColor));
              const front = luminance(channels(getComputedStyle(element).color));
              return (Math.max(back, front) + 0.05) / (Math.min(back, front) + 0.05);
            };
            for (const element of view.querySelectorAll<HTMLElement>("*")) {
              if (!element.getClientRects().length) continue;
              const box = element.getBoundingClientRect();
              const text = [...element.childNodes].some(
                (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()
              );
              const hidden = getComputedStyle(element).visibility === "hidden";
              if (text && !hidden && parseFloat(getComputedStyle(element).fontSize) < 14)
                found.push(`small: ${element.textContent}`);
              if (text && box.right > limit + 1) found.push(`outside: ${element.textContent}`);
              if (text && !hidden && !element.closest("[disabled], .v-btn--disabled")) {
                const ratio = contrast(element);
                if (ratio < 4.5) found.push(`pale ${ratio.toFixed(1)}: ${element.textContent}`);
              }
              if (element.matches("button, a.v-btn") && box.height < 47.5)
                found.push(`low button: ${element.textContent}`);
            }
            return found;
          });
          expect(problems, `${scheme} ${width} ${id}`).toEqual([]);
          const name = `${id}-${looksName(scheme)}-${width}.png`;
          await page.screenshot({ path: join(screenshotDir, name), animations: "disabled" });
        }
      }
    }
  } finally {
    await app.close();
    cleanupE2EContext(context);
  }
});

test("settings controls are named and the address opens the right place", async () => {
  test.setTimeout(60000);
  const context = createE2EContext(true, "meadow");
  const app = await launchTestElectron(context);
  try {
    const page = await firstTestWindow(app);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${devServerUrl}/#/`);
    await page.getByRole("link", { name: "Настройки приложения" }).click();
    const eyes = page.getByRole("checkbox", { name: "Нажимать взглядом", exact: true });
    await expect(eyes).toBeChecked();
    await eyes.click();
    await expect(page.getByText("Сколько удерживать взгляд")).toHaveCount(0);
    await page.getByText("Нажимать взглядом", { exact: true }).click();
    await expect(eyes).toBeChecked();
    await expect(page.getByRole("slider", { name: "Сколько удерживать взгляд" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Как показывать ожидание" })).toBeVisible();
    await page.locator(".settings-nav").getByRole("button", { name: "Голос" }).click();
    await expect(page.getByRole("combobox", { name: "Русский голос" })).toBeVisible();
    await page.getByRole("button", { name: "Назад", exact: true }).click();
    await expect(page).not.toHaveURL(/settings/);

    await page.goto(`${devServerUrl}/#/settings?section=voice`);
    await page.evaluate(() => {
      location.hash = "/settings?section=bubble";
    });
    await expect(page.getByRole("heading", { name: "Точка взгляда на экране" })).toBeInViewport();
  } finally {
    await app.close();
    cleanupE2EContext(context);
  }
});

function looksName(scheme: string) {
  return { "Солнечный луг": "meadow", Спокойная: "calm" }[scheme] ?? "mono";
}
