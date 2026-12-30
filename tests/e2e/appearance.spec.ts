import { expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Appearance } from "../../src/frontend/plugins/visualDefaults";
import {
  cleanupE2EContext,
  createE2EContext,
  devServerUrl,
  firstTestWindow,
  launchTestElectron,
  standardConfig,
  writeLinkaSet,
  type E2EContext
} from "./helpers";

type Rect = { x: number; y: number; width: number; height: number };
type Targets = { id: string; bounds: Rect[] };

const screenshotDir = resolve(process.env.UX_SCREENSHOT_DIR || "test-results/appearance");
const looks: Appearance[] = ["neutral", "meadow"];
const words = ["Я", "хочу", "обниматься", "мультфильм", "читать", "гулять на улице"];
const cards = (count: number, extra: (index: number) => object = () => ({})) =>
  Array.from({ length: count }, (_, index) => ({
    id: `card-${index}`,
    cardType: 0,
    title: words[index % words.length],
    ...extra(index)
  }));

function writeSets(context: E2EContext) {
  for (const [columns, rows] of [
    [3, 2],
    [6, 4],
    [10, 6]
  ]) {
    const page = cards(columns * rows);
    writeLinkaSet(
      context.homeDir,
      `Сетка ${columns}x${rows}.linka`,
      standardConfig(page, {
        pages: [{ id: "page", mode: "standard", rows, columns, cards: page }]
      })
    );
  }
  const quiz = cards(4, (index) => ({ answer: index === 0 }));
  writeLinkaSet(
    context.homeDir,
    "Викторина.linka",
    standardConfig(quiz, {
      pages: [{ id: "quiz", mode: "quiz", rows: 2, columns: 2, question: "Кто это?", cards: quiz }]
    })
  );
  const items = cards(8, (index) => ({
    categoryId: index % 2 ? "b" : "a",
    ...(index < 2 ? { categoryHeader: true } : {})
  }));
  writeLinkaSet(
    context.homeDir,
    "Категории.linka",
    standardConfig(items, {
      pages: [{ id: "categories", mode: "categories", rows: 2, columns: 2, cards: items }]
    })
  );
}

async function open(app: ElectronApplication) {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.on("eye-elements", (_event, targets) => {
      Reflect.set(globalThis, "appearanceTargets", targets);
    });
  });
  const page = await firstTestWindow(app);
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    window.unmaximize();
    window.setContentSize(1280, 800);
  });
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(1280);
  await page.emulateMedia({ reducedMotion: "reduce" });
  return page;
}

async function show(page: Page, path: string, appearance: Appearance) {
  await page.goto(`${devServerUrl}/#${path}`);
  await expect(page.locator("html")).toHaveAttribute("data-appearance", appearance);
  const decline = page.getByTestId("telemetry-disable");
  if (await decline.isVisible()) await decline.click();
  await page.evaluate(() => document.fonts.ready);
}

const recorded = (app: ElectronApplication) =>
  app.evaluate(() => Reflect.get(globalThis, "appearanceTargets") as Targets);

/** Returns the zones the tracker uses once they match what is on screen right now. */
async function gazeZones(app: ElectronApplication, page: Page): Promise<Targets> {
  let previous = "";
  await expect
    .poll(async () => {
      const current = await page.locator(".eye").evaluateAll((elements) =>
        elements.map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        })
      );
      const sent = (await recorded(app)).bounds.map(({ x, y, width, height }) => ({
        x,
        y,
        width,
        height
      }));
      const key = JSON.stringify(current);
      const settled = current.length > 0 && key === previous && key === JSON.stringify(sent);
      previous = key;
      return settled;
    })
    .toBe(true);
  return recorded(app);
}

test("both looks give the tracker the same zones", async () => {
  test.setTimeout(120000);
  const zones: Record<string, Rect[]>[] = [];
  mkdirSync(screenshotDir, { recursive: true });
  for (const appearance of looks) {
    const context = createE2EContext(true, appearance);
    writeSets(context);
    const app = await launchTestElectron(context);
    try {
      const page = await open(app);
      const found: Record<string, Rect[]> = {};
      for (const [name, path] of [
        ["home", "/"],
        ["grid-3x2", "/set/§Сетка 3x2.linka"],
        ["grid-6x4", "/set/§Сетка 6x4.linka"],
        ["grid-10x6", "/set/§Сетка 10x6.linka"],
        ["quiz", "/set/§Викторина.linka"],
        ["categories", "/set/§Категории.linka"],
        ["typing", "/eye-typing"]
      ]) {
        await show(page, path, appearance);
        if (name === "quiz" || name === "categories")
          await page.getByRole("button", { name: "Начать" }).click();
        await expect(page.locator(".v-overlay--active")).toHaveCount(0);
        // The cards join the zones only after the start dialog has let them go.
        if (name === "quiz") await expect(page.locator(".cards > .eyebtn.eye")).toHaveCount(4);
        if (name === "categories") await expect(page.locator(".category-card")).not.toHaveCount(0);
        found[name] = (await gazeZones(app, page)).bounds;
        await page.screenshot({ path: join(screenshotDir, `${name}-${appearance}.png`) });
      }
      for (const [name, path] of [
        ["editor", "/edit/§Сетка 3x2.linka"],
        ["settings", "/settings"]
      ]) {
        await show(page, path, appearance);
        await expect(page.locator(".eyebtn").first()).toBeVisible();
        await page.screenshot({ path: join(screenshotDir, `${name}-${appearance}.png`) });
      }
      zones.push(found);
    } finally {
      await app.close();
      cleanupE2EContext(context);
    }
  }
  const [neutral, meadow] = zones;
  for (const name of Object.keys(neutral)) {
    expect(meadow[name], name).toHaveLength(neutral[name].length);
    neutral[name].forEach((rect, index) => {
      for (const side of ["x", "y", "width", "height"] as const) {
        const difference = Math.abs(rect[side] - meadow[name][index][side]);
        // Two places follow the width of a page number, which depends on the font: the button in
        // the app bar and the arrows under the categories.
        const sideways = side === "x" || side === "width";
        const allowed = !sideways ? 0.5 : rect.y < 64 ? 4 : name === "categories" ? 1 : 0.5;
        expect(difference, `${name} ${index} ${side}`).toBeLessThan(allowed);
      }
    });
  }
});

test("the meadow draws a gap that still answers to gaze", async () => {
  test.setTimeout(60000);
  const context = createE2EContext(true, "meadow");
  writeSets(context);
  const app = await launchTestElectron(context);
  try {
    const page = await open(app);
    await show(page, "/set/§Сетка 3x2.linka", "meadow");
    const card = page.getByRole("button", { name: "хочу", exact: true });
    const target = await gazeZones(app, page);
    const rect = (await card.boundingBox())!;
    const colorAt = async (x: number, y: number) => {
      const image = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
      return app.evaluate(({ nativeImage }, png) => {
        const [blue, green, red] = nativeImage
          .createFromBuffer(Buffer.from(png, "base64"))
          .toBitmap();
        return [red, green, blue];
      }, image.toString("base64"));
    };
    const middle = Math.round(rect.y + rect.height / 2);
    const gap = await colorAt(Math.ceil(rect.x), middle);
    const face = await colorAt(Math.ceil(rect.x) + 12, middle);
    [234, 247, 222].forEach((value, i) => expect(Math.abs(gap[i] - value)).toBeLessThan(8));
    [255, 251, 237].forEach((value, i) => expect(Math.abs(face[i] - value)).toBeLessThan(8));

    const point = { x: rect.x + 1, y: middle };
    const elementIndex = target.bounds.findIndex(
      ({ x, y, width, height }) =>
        point.x >= x && point.x < x + width && point.y >= y && point.y < y + height
    );
    const send = (channel: string, extra = {}) =>
      app.evaluate(
        ({ BrowserWindow }, message) =>
          BrowserWindow.getAllWindows()[0].webContents.send(message.channel, message.data),
        { channel, data: { id: target.id, elementIndex, ...extra } }
      );
    await send("eye-enter");
    await expect(card.locator(".progress-bar")).toBeVisible();
    const inset = await card.evaluate(
      (button) =>
        button.querySelector(".progress-bar")!.getBoundingClientRect().x -
        button.getBoundingClientRect().x
    );
    expect(inset).toBeCloseTo(3, 1);
    await send("eye-click", { count: 1 });
    await expect(page.locator(".output-text .card")).toHaveCount(1);

    // The phrase stays inside its field: more cards than fit, and none of them over the outline.
    for (let i = 0; i < 7; i++) await card.click();
    await expect(page.locator(".output-text .card")).toHaveCount(8);
    const phrase = await page.locator(".output-block").evaluate((block) => {
      const field = block.getBoundingClientRect();
      const strip = block.querySelector(".output-text")!.getBoundingClientRect();
      const phraseCard = block.querySelector(".output-text .card")!;
      const bounds = phraseCard.getBoundingClientRect();
      return {
        top: Math.min(strip.top, bounds.top) - field.top,
        bottom: field.bottom - Math.max(strip.bottom, bounds.bottom),
        right: field.right - strip.right,
        background: getComputedStyle(phraseCard).backgroundColor
      };
    });
    // 3px gap and a 4px gaze frame.
    expect(phrase.top).toBeGreaterThanOrEqual(7);
    expect(phrase.bottom).toBeGreaterThanOrEqual(7);
    expect(phrase.right).toBeGreaterThanOrEqual(7);
    expect(phrase.background).toBe("rgba(0, 0, 0, 0)");
    await page.screenshot({ path: join(screenshotDir, "phrase-meadow.png") });

    await show(page, "/set/§Сетка 10x6.linka", "meadow");
    await expect(page.locator(".cards > .eyebtn")).toHaveCount(60);
    const overflowing = await page.locator(".cards > .eyebtn .text").evaluateAll(
      (labels) =>
        labels.filter((label) => {
          const text = label.getBoundingClientRect();
          const button = label.closest(".eyebtn")!.getBoundingClientRect();
          return (
            text.bottom > button.bottom || text.right > button.right || text.left < button.left
          );
        }).length
    );
    expect(overflowing).toBe(0);

    await show(page, "/edit/§Сетка 3x2.linka", "meadow");
    const editorCard = page.locator(".eyebtn").first();
    await expect(editorCard).toBeVisible();
    const marks = await editorCard.evaluate((element) => {
      element.classList.remove("nonValid", "mergedCard", "pendingMatch");
      const plain = getComputedStyle(element).boxShadow;
      const mark = (name: string) => {
        element.classList.add(name);
        const shadow = getComputedStyle(element).boxShadow;
        const after = getComputedStyle(element, "::after").borderTopStyle;
        element.classList.remove(name);
        return { changed: shadow !== plain, after };
      };
      return {
        invalid: mark("nonValid").changed,
        merged: mark("mergedCard").changed,
        pending: mark("pendingMatch").after
      };
    });
    expect(marks).toEqual({ invalid: true, merged: true, pending: "dashed" });

    const combined = await editorCard.evaluate((element) => {
      const shadow = (names: string[], pressed = false) => {
        element.className = ["eyebtn", ...names].join(" ");
        element.setAttribute("aria-pressed", String(pressed));
        return getComputedStyle(element).boxShadow;
      };
      const width = (value: string) => Number(value.match(/(\d+)px inset/)?.[1] ?? 0);
      return {
        active: width(shadow(["active", "isInside"], true)),
        category: width(shadow(["category-selected", "isInside"], true)),
        pending: shadow(["pendingMatch", "selected"], true)
      };
    });
    // The selection outline covers the first 4px, so the gaze frame has to reach further in.
    expect(combined.active).toBeGreaterThan(4);
    expect(combined.category).toBeGreaterThan(4);
    // A solid frame under the dashed one would fill its gaps.
    expect(combined.pending).toBe("none");
  } finally {
    await app.close();
    cleanupE2EContext(context);
  }
});
