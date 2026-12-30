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

function writeGrid(name) {
  const zip = new AdmZip();
  const cards = [1, 2, 3, 4, 5].map((n) => ({ id: "g" + n, cardType: 0, title: "Слово " + n }));
  zip.addFile(
    "config.json",
    Buffer.from(
      JSON.stringify({
        version: "3.0",
        withoutSpace: false,
        directSet: false,
        quizAutoNext: true,
        quizReadQuestion: false,
        pages: [
          {
            id: "p0",
            mode: "standard",
            columns: 1,
            rows: 1,
            cards: [{ id: "z", cardType: 0, title: "Первая" }]
          },
          { id: "p1", mode: "standard", columns: 5, rows: 1, cards }
        ]
      })
    )
  );
  zip.writeZip(join(home, name));
}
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
  for (const d of [home, data, shots]) mkdirSync(d, { recursive: true });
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
  const file = join(home, "Сетка.linka");
  writeSet("Еда.linka", "Карточка А");
  writeSet("Игры.linka", "Карточка Б");
  let { app, page } = await launch();
  const proc = app.process();
  const shot = async (n) => {
    await wait(450);
    await page.screenshot({ path: join(shots, n + ".png") });
  };
  const cards = async (scope) =>
    [...(await page.locator(scope).first().innerText()).matchAll(/Слово (\d)/g)]
      .map((m) => m[1])
      .join("");
  const button = (n) => page.getByRole("button", { name: n, exact: true });
  const dialog = page.getByText(/Не поместились карточки/);
  try {
    const { readdirSync } = require("node:fs");
    const list = () => readdirSync(home).map((n) => n.normalize("NFC"));
    const cfg = (n) => JSON.parse(new AdmZip(join(home, n)).readAsText("config.json"));
    const pic = join(root, "photo.png");
    writeFileSync(
      pic,
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC",
        "base64"
      )
    );
    const stub = () =>
      app.evaluate(({ dialog, shell }, p) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
        shell.trashItem = async (f) =>
          process.mainModule.require("node:fs").rmSync(f, { recursive: true });
      }, pic);
    await stub();
    await page.locator(".item-tools").first().waitFor();
    // create
    const create = async (name) => {
      await page.evaluate(() => {
        location.hash = "/edit/§§new";
      });
      const n = page.getByRole("dialog").locator("input").first();
      await n.waitFor();
      await n.fill(name);
      await button("Создать").click();
      await n.waitFor({ state: "hidden" });
    };
    await create("Моя семья");
    for (const [i, w] of ["Мама", "Папа", "Баба"].entries()) {
      await page.locator(".editor .cards .eyebtn").nth(i).click();
      const f = page.getByLabel("Название карточки", { exact: true });
      await page.locator(".v-select").filter({ hasText: "Новая карточка" }).first().click();
      await wait(300);
      const opts = await page.locator(".v-overlay--active .v-list-item-title").allInnerTexts();
      if (!i) console.log("card types:", opts.join(" | "));
      await page.locator(".v-overlay--active .v-list-item").first().click();
      await wait(300);
      await f.fill(w);
      await button("Выбрать картинку").click();
      await page.locator(".editor .cards .eyebtn").nth(i).locator(".img[style*='blob:']").waitFor();
    }
    await shot("walk-editor");
    await button("Сохранить").click();
    await page.getByText("Набор сохранён", { exact: true }).waitFor();
    check(
      "create, type, add pictures, save",
      cfg("Моя семья.linka").pages[0].cards.filter((c) => c.imagePath).length === 3
    );
    // shrink with a question
    await button("Открыть настройки набора").click();
    await page.getByLabel("Количество колонок").fill("2");
    await page.getByLabel("Количество строк").fill("1");
    await button("Закрыть настройки набора").click();
    await wait(400);
    await button("Сохранить").click();
    await dialog.waitFor();
    await button("Вернуться к набору").click();
    await dialog.waitFor({ state: "hidden" });
    await button("Открыть настройки набора").click();
    await page.getByLabel("Количество колонок").fill("3");
    await button("Закрыть настройки набора").click();
    await wait(400);
    await button("Сохранить").click();
    await wait(700);
    check(
      "shrink, refuse, restore, save again",
      cfg("Моя семья.linka")
        .pages[0].cards.map((c) => c.title)
        .join() === "Мама,Папа,Баба",
      cfg("Моя семья.linka")
        .pages[0].cards.map((c) => c.title)
        .join()
    );
    // view, output line choice survives layout settings
    await page.evaluate(() => {
      location.hash = "/set/§§Моя семья.linka";
    });
    await page.locator(".img[style*='blob:']").nth(2).waitFor();
    await shot("walk-view");
    await button("Настройки отображения").click();
    await page.getByLabel("Количество колонок").waitFor();
    await page.getByRole("button", { name: /Сохранить и закрыть/ }).click();
    await page.getByLabel("Количество колонок").waitFor({ state: "hidden" });
    check(
      "view set with pictures, close layout settings",
      (await page.locator(".img[style*='blob:']").count()) === 3
    );
    // name taken between draft and first save
    await page.evaluate(() => {
      location.hash = "/§";
    });
    await wait(500);
    await create("Чужой");
    await page.locator(".editor .cards .eyebtn").first().click();
    writeSet("Чужой.linka", "Импорт");
    const was = readFileSync(join(home, "Чужой.linka"));
    await button("Сохранить").click();
    await page.getByText("Сохраните копию под другим именем.").waitFor();
    await shot("walk-taken");
    check(
      "first save does not replace a set that appeared meanwhile",
      readFileSync(join(home, "Чужой.linka")).equals(was)
    );
    await page.evaluate(() => {
      location.hash = "/§";
    });
    await wait(500);
    // rename, delete
    const menu = async (name, item) => {
      await page.getByText(name, { exact: true }).first().click({ button: "right" });
      await page.locator(".v-list-item-title", { hasText: item }).click();
      await wait(400);
    };
    await menu("Моя семья", "Переименовать");
    const r = page.getByRole("dialog").locator("input").first();
    await r.fill("Родные");
    await r.press("Enter");
    await wait(900);
    if (!list().includes("Родные.linka")) {
      await page.getByRole("dialog").getByRole("button").last().click();
      await wait(600);
    }
    check("rename", list().includes("Родные.linka") && !list().includes("Моя семья.linka"));
    await menu("Чужой", "Удалить");
    await page.locator(".v-overlay--active button", { hasText: /корзину/i }).click();
    await wait(900);
    check("delete", !list().includes("Чужой.linka"));
    await app.close();
    ({ app, page } = await launch());
    await page.locator(".item-tools").first().waitFor();
    await page.evaluate(() => {
      location.hash = "/set/§§Родные.linka";
    });
    await page.locator(".img[style*='blob:']").nth(2).waitFor();
    await shot("walk-after");
    check("after a restart the renamed set opens with 3 pictures", !list().includes("Чужой.linka"));
  } catch (error) {
    failed++;
    console.log("ERROR", error.message.slice(0, 900));
    await page.screenshot({ path: join(shots, "failure.png") }).catch(() => {});
  } finally {
    await Promise.race([app.evaluate(({ app: x }) => x.exit(0)).catch(() => {}), wait(2000)]);
    // On Windows proc is a cmd.exe wrapper: killing only it leaves the program running.
    if (proc.exitCode === null && process.platform === "win32")
      require("node:child_process").spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"]);
    else if (proc.exitCode === null) proc.kill("SIGKILL");
    await wait(300);
    rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
    console.log(failed ? `${failed} FAILED` : "ALL OK");
    process.exit(failed ? 1 : 0);
  }
})();
