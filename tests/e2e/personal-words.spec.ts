import { expect, test, type Page } from "@playwright/test";
import {
  cleanupE2EContext,
  createE2EContext,
  firstTestWindow,
  launchTestElectron
} from "./helpers";

async function navigate(page: Page, path: string) {
  await page.evaluate((path) => {
    location.hash = path;
  }, path);
}

/** A tenth of a second of silence: words are remembered only after a finished playback. */
function silence() {
  const samples = 800;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);
  return wav;
}

test("personal words: adding, remembering after speech, restart and forgetting", async () => {
  test.setTimeout(90000);
  const context = createE2EContext();
  let app = await launchTestElectron(context);
  try {
    let page = await firstTestWindow(app);
    await page.route("https://tts.linka.su/tts", (route) =>
      route.fulfill({ body: silence(), contentType: "audio/wav" })
    );
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const suggestion = (index: number) => page.locator(".predictions button").nth(index);
    // Playwright's dispatchEvent drops "detail", which the button reads.
    const gaze = (type: string) =>
      suggestion(0).evaluate(
        (element, type) => element.dispatchEvent(new CustomEvent(type, { detail: { eye: true } })),
        type
      );
    const speak = async () => {
      const speech = page.waitForRequest("https://tts.linka.su/**");
      await button("Озвучить всё").click();
      await speech;
      await expect(button("Озвучить всё")).toBeVisible();
    };

    await navigate(page, "/settings?section=words");
    await page.getByLabel("Добавить слово").fill("Мурзик");
    await button("Добавить").click();
    await expect(page.locator(".words li")).toHaveText(/Мурзик.*добавлено вручную/);
    const remember = page.getByLabel("Запоминать мои слова");
    await expect(remember).not.toBeChecked();
    await remember.check();

    await navigate(page, "/eye-typing");
    await button("м").click();
    await expect(suggestion(0)).toHaveText("Мурзик");
    await expect(suggestion(0)).toHaveClass(/prediction-personal/);
    await expect(suggestion(0)).toHaveCSS("background-image", /gradient/);
    await expect(suggestion(1)).toHaveCSS("background-image", "none");
    await page.mouse.move(0, 0);
    await page.screenshot({ path: test.info().outputPath("keyboard.png") });
    // The gaze mark must stay visible on a personal word.
    await gaze("eye-enter");
    await expect(suggestion(0)).toHaveCSS("box-shadow", /inset/);
    await gaze("eye-exit");
    await expect(suggestion(0)).not.toHaveCSS("box-shadow", /inset/);
    await suggestion(0).click();
    const draft = page.getByRole("textbox", { name: "Черновик" });
    await expect(draft).toHaveText(/^Мурзик\s$/);

    // "щщщ" is in no dictionary, so only remembering can offer it.
    for (let phrase = 0; phrase < 2; phrase++) {
      for (let letter = 0; letter < 3; letter++) await button("щ").click();
      await speak();
      await button("Пробел").click();
      await button("щ").click();
      if (phrase) await expect(suggestion(0)).toHaveText("щщщ");
      else await expect(page.locator(".prediction-personal")).toHaveCount(0);
      await button("Убрать символ").click();
    }

    await app.close();
    app = await launchTestElectron(context);
    page = await firstTestWindow(app);
    await navigate(page, "/settings?section=words");
    await expect(page.locator(".words li")).toHaveText([/Мурзик/, /щщщ.*сказано 2 раза/]);
    for (const size of [
      { width: 1280, height: 720 },
      { width: 800, height: 600 }
    ]) {
      await page.setViewportSize(size);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      ).toBe(true);
      await page.screenshot({ path: test.info().outputPath(`settings-${size.width}.png`) });
    }
    await button("Забыть всё").click();
    await button("Да, забыть всё").click();
    await expect(page.getByText("Пока пусто.")).toBeVisible();
    await navigate(page, "/eye-typing");
    await button("щ").click();
    await expect(page.locator(".prediction-personal")).toHaveCount(0);
  } finally {
    await app.close();
    cleanupE2EContext(context);
  }
});
