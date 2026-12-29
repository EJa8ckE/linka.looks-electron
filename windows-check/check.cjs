/* eslint-disable -- throwaway check scripts, not part of the app */
// Drives the built app in a real window, on throwaway folders only.
const { createRequire } = require("node:module");
const {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync
} = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const project = process.argv[2];
const shots = process.argv[3];
const req = createRequire(join(project, "package.json"));
const { _electron } = req("playwright-core");
const AdmZip = req("adm-zip");

const root = require("node:fs").realpathSync.native(mkdtempSync(join(tmpdir(), "linka-check-")));
const home = join(root, "LINKa");
const data = join(root, "userData");
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(ok ? "OK  " : "FAIL", name, extra);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function writeSet(name, title) {
  const zip = new AdmZip();
  const config = {
    version: "3.0",
    withoutSpace: false,
    directSet: false,
    quizAutoNext: true,
    quizReadQuestion: false,
    pages: [
      {
        id: "p",
        mode: "standard",
        columns: 2,
        rows: 1,
        cards: [
          { id: "c1", cardType: 0, title },
          { id: "c2", cardType: 0, title: title + " 2" }
        ]
      }
    ]
  };
  zip.addFile("config.json", Buffer.from(JSON.stringify(config)));
  zip.writeZip(join(home, name));
}

async function launch() {
  const env = {
    ...process.env,
    LINKA_HOME_DIR: home,
    NODE_ENV: "production",
    LOCALAPPDATA: root,
    TOBIIFREE_SERVICE_SOCKET: join(root, "tracker.sock"),
    TOBIIFREE_HELPER_COMMAND: process.platform === "win32" ? "where.exe" : "/usr/bin/true"
  };
  delete env.IS_TEST;
  delete env.VITE_DEV_SERVER_URL;
  delete env.ELECTRON_OVERRIDE_DIST_PATH;
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath: req("electron"),
    args: [project, `--user-data-dir=${data}`],
    env,
    cwd: project,
    timeout: 20000
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(8000);
  page.on("dialog", () => {}); // Electron answers beforeunload itself; stop Playwright from doing it too.
  await page.route(/^https?:/, (route) => route.abort());
  await page.locator(".root").waitFor({ state: "visible", timeout: 15000 });
  // The native question cannot be clicked from here, so record it and answer from a queue.
  await app.evaluate(({ dialog, app: a }, dir) => {
    if (a.getPath("userData") !== dir) throw new Error("wrong userData " + a.getPath("userData"));
    globalThis.asked = [];
    globalThis.answers = [];
    dialog.showMessageBoxSync = (_w, o) => {
      globalThis.asked.push(o.message);
      return globalThis.answers.shift() ?? 0;
    };
  }, data);
  return { app, page };
}
const answer = (app, value) =>
  app.evaluate((_e, v) => {
    globalThis.answers = [v];
    globalThis.asked = [];
  }, value);
const asked = (app) => app.evaluate(() => globalThis.asked.length);
const windows = (app) =>
  app.evaluate(
    ({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length
  );
const close = (app) =>
  app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()
      .find((w) => w.isVisible())
      .close();
  });

async function edit(page, name, title) {
  await page.evaluate((n) => {
    location.hash = `/edit/§§${n}`;
  }, name);
  await page.locator(".editor .cards .eyebtn").first().click();
  const field = page.getByLabel("Название карточки", { exact: true });
  if (title) await field.fill(title);
  return field;
}

(async () => {
  mkdirSync(home, { recursive: true });
  mkdirSync(data, { recursive: true });
  mkdirSync(shots, { recursive: true });
  writeFileSync(
    join(data, "config.json"),
    JSON.stringify({
      pcHash: "test",
      telemetryConsent: "disabled",
      first_calibrate: true,
      defaultSetsDownloaded: 1
    })
  );
  writeFileSync(
    join(data, "telemetry-preference-v3.json"),
    JSON.stringify({ schemaVersion: 3, preference: "disabled" })
  );
  writeSet("Проба А.linka", "Карточка А");
  writeSet("Проба Б.linka", "Карточка Б");
  const a = join(home, "Проба А.linka"),
    b = join(home, "Проба Б.linka");
  const before = [readFileSync(a), readFileSync(b)];
  const same = () =>
    readFileSync(a).equals(before[0]) && existsSync(b) && readFileSync(b).equals(before[1]);

  let { app, page } = await launch();
  try {
    // --- mistake 2: rename over an existing set
    const item = page.locator(".item-tools");
    const labels = await page.locator(".label span").allTextContents();
    await item.nth(labels.indexOf("Проба Б")).click();
    await page.getByRole("menuitem", { name: "Переименовать", exact: true }).click();
    const name = page.getByLabel("Название", { exact: true });
    await name.fill("Проба А");
    await name.press("Enter");
    const taken = page.getByText("Выберите другое имя");
    await taken.waitFor();
    await wait(400);
    await page.screenshot({ path: join(shots, "rename.png") });
    check(
      "rename: message shown, dialog stays, both files untouched",
      (await name.isVisible()) && same()
    );
    await name.fill("Проба В");
    await name.press("Enter");
    await name.waitFor({ state: "hidden" });
    check(
      "rename: free name works",
      existsSync(join(home, "Проба В.linka")) && !existsSync(b) && readFileSync(a).equals(before[0])
    );

    // --- mistake 3: unsaved changes
    let field = await edit(page, "Проба А.linka", "Изменено");
    await answer(app, 0);
    await close(app);
    await wait(500);
    check(
      "close + stay: asked, window and edit kept",
      (await asked(app)) === 1 &&
        (await windows(app)) === 1 &&
        (await field.inputValue()) === "Изменено"
    );
    await answer(app, 0);
    await app.evaluate(({ app: x }) => {
      x.quit();
    });
    await wait(500);
    check(
      "quit + stay: asked, app keeps running",
      (await asked(app)) === 1 && (await windows(app)) === 1
    );
    const open = () =>
      app.evaluate(
        ({ app: x }, f) => {
          x.emit("second-instance", {}, ["linka", f]);
        },
        join(home, "Проба В.linka")
      );
    await answer(app, 0);
    await open();
    await wait(700);
    check(
      "open other set + stay: still in editor",
      (await asked(app)) === 1 &&
        page.url().includes("/edit/") &&
        (await field.inputValue()) === "Изменено"
    );
    await answer(app, 1);
    await open();
    await wait(700);
    check(
      "open other set + leave: set opened",
      (await asked(app)) === 1 && page.url().includes("/set/"),
      decodeURIComponent(page.url().split("#")[1])
    );
    check("abandoned edit did not touch the file", readFileSync(a).equals(before[0]));

    // --- mistake 4: a set that disappeared while the list was open
    writeSet("Пропавший.linka", "Пропавшая");
    await edit(page, "Проба А.linka");
    await page.evaluate(() => {
      location.hash = "/§";
    });
    await page.getByText("Пропавший", { exact: true }).waitFor();
    rmSync(join(home, "Пропавший.linka"));
    const names = await page.locator(".label span").allTextContents();
    await page.locator(".item-tools").nth(names.indexOf("Пропавший")).click();
    await page.getByRole("menuitem", { name: "Редактировать набор", exact: true }).click();
    await page.getByText("Не удалось открыть набор «Пропавший»").waitFor();
    await wait(400);
    await page.screenshot({ path: join(shots, "missing.png") });
    const noSave =
      (await page.getByRole("button", { name: "Сохранить", exact: true }).count()) === 0;
    check(
      "missing set: message, no previous cards, no save",
      noSave && (await page.locator(".editor .cards").count()) === 0
    );
    writeSet("Пропавший.linka", "Вернулась");
    await page.getByRole("button", { name: "Повторить", exact: true }).click();
    await page.locator(".editor .cards .eyebtn").first().waitFor();
    check(
      "missing set: retry opens it",
      (await page.locator(".v-app-bar-title").innerText()).includes("Пропавший")
    );
    rmSync(join(home, "Пропавший.linka"));
    await page.evaluate(() => {
      location.hash = "/§";
    });
    await wait(400);
    await page.evaluate(() => {
      location.hash = "/edit/§§Пропавший.linka";
    });
    await page.getByText("Вернуться к наборам").click();
    await page.locator(".item-tools").first().waitFor();
    check("missing set: back to the list", !page.url().includes("/edit/"));
    check("missing set: other file untouched", readFileSync(a).equals(before[0]));

    field = await edit(page, "Проба А.linka", "Сохранено");
    await answer(app, 0);
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await page.getByText("Набор сохранён", { exact: true }).waitFor();
    const gone = app.waitForEvent("close", { timeout: 8000 }).then(
      () => true,
      () => false
    );
    check("saved: no question so far", (await asked(app)) === 0);
    await close(app).catch(() => {});
    await wait(700);
    const left = await windows(app).catch(() => 0);
    check("saved: window closes at once", left === 0);
    await app
      .evaluate(({ app: x }) => {
        x.quit();
      })
      .catch(() => {});
    check("app exits", await gone);

    ({ app, page } = await launch());
    await edit(page, "Проба А.linka", "Потеряно");
    const exit = app.waitForEvent("close", { timeout: 8000 }).then(
      () => true,
      () => false
    );
    await answer(app, 1);
    await app.evaluate(({ app: x }) => {
      setTimeout(() => x.quit(), 50);
    });
    check("quit + leave: app exits", await exit);
    const title = JSON.parse(new AdmZip(a).readAsText("config.json")).pages[0].cards[0].title;
    check("file holds the saved title only", title === "Сохранено", title);
  } catch (error) {
    failed++;
    console.log("ERROR", error.message.slice(0, 900));
    await page.screenshot({ path: join(shots, "failure.png") }).catch(() => {});
  } finally {
    await app.close().catch(() => {});
    try {
      app.process()?.kill("SIGKILL");
    } catch {
      // Playwright has already let go of a finished app.
    }
    rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
    console.log(failed ? `${failed} FAILED` : "ALL OK");
    process.exit(failed ? 1 : 0);
  }
})();
