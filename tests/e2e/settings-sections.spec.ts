import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { COLOR_SCHEMES, MONO_COLORS } from "../../src/frontend/plugins/visualDefaults";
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
  test.setTimeout(300000);
  mkdirSync(screenshotDir, { recursive: true });
  const context = createE2EContext(true, "meadow");
  const app = await launchTestElectron(context);
  try {
    const page = await firstTestWindow(app);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const { title: scheme } of COLOR_SCHEMES) {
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
  test.setTimeout(90000);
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

    // Enter is also the card key of the app; on a section it has to open the section.
    await page.goto(`${devServerUrl}/#/settings`);
    const viewing = page.locator(".settings-nav").getByRole("button", { name: "Просмотр наборов" });
    await viewing.focus();
    await page.keyboard.press("Enter");
    await expect(viewing).toHaveAttribute("aria-current", "page");
    const focus = await viewing.evaluate((element) => {
      const { outlineStyle, outlineColor, backgroundColor } = getComputedStyle(element);
      return { outlineStyle, differs: outlineColor !== backgroundColor };
    });
    expect(focus).toEqual({ outlineStyle: "solid", differs: true });

    // A pale border color must not hide the switches.
    await page.goto(`${devServerUrl}/#/settings?section=appearance`);
    await page.getByLabel("Цвет границ", { exact: true }).fill("#fffbec");
    await page.locator(".settings-nav").getByRole("button", { name: "Просмотр наборов" }).click();
    await expect(page.locator(".v-switch__track").first()).toHaveCSS(
      "background-color",
      "rgb(21, 61, 41)"
    );

    // The title of an action is not a button.
    await page.goto(`${devServerUrl}/#/settings?section=gaze`);
    await page.getByText("Масштаб экрана", { exact: true }).click();
    await expect(page).toHaveURL(/settings/);
    await expect(page.getByRole("link", { name: "Масштаб экрана Открыть" })).toBeVisible();

    // A second start with the gaze point leaves no extra step on the way back.
    await page.goto(`${devServerUrl}/#/`);
    await page.getByRole("link", { name: "Настройки приложения" }).click();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.send("app:second-instance", [
        "--bubble-settings"
      ])
    );
    await expect(page).toHaveURL(/section=bubble/);
    await page.getByRole("button", { name: "Назад", exact: true }).click();
    await expect(page).not.toHaveURL(/settings/);

    // Many keys on one line in a narrow window stay clear of the title.
    await page.setViewportSize({ width: 640, height: 600 });
    await page.goto(`${devServerUrl}/#/settings?section=input`);
    for (const key of ["KeyW", "KeyQ", "KeyZ", "KeyX"]) {
      await page.getByRole("button", { name: "Назначить: Вверх" }).click();
      await page.keyboard.press(key);
      await expect(page.getByRole("button", { name: `Удалить назначение ${key}` })).toBeVisible();
    }
    const row = page.locator(".setting-row").filter({ hasText: "KeyW" });
    const overlap = await row.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element.querySelector(".setting-title")!);
      const title = range.getBoundingClientRect();
      const keys = element.querySelector(".setting-control")!.getBoundingClientRect();
      return title.right > keys.left && title.bottom > keys.top && keys.bottom > title.top;
    });
    expect(overlap).toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });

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
  const { appearance, colors } = COLOR_SCHEMES.find(({ title }) => title === scheme)!;
  if (appearance !== "neutral") return appearance;
  return colors === MONO_COLORS ? "mono" : "calm";
}
