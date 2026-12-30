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
  writeGrid("Сетка.linka");
  let before = readFileSync(file);
  const same = () => readFileSync(file).equals(before);
  const saved = () =>
    JSON.parse(new AdmZip(file).readAsText("config.json")).pages[1].cards.map((c) => c.title);
  const { app, page } = await launch();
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
    // --- editor
    await page.evaluate(() => {
      location.hash = "/edit/§§Сетка.linka";
    });
    await page.locator(".editor .cards .eyebtn").first().waitFor();
    const E = ".editor .cards";
    await page
      .locator("[aria-label*='ледующая страница'], [aria-label*='траница 2']")
      .first()
      .click();
    await page.getByText("Слово 5").first().waitFor();
    await button("Открыть настройки набора").click();
    const cols = page.getByLabel("Количество колонок");
    await cols.click();
    await cols.press("End");
    await cols.press("Backspace");
    await shot("grid-empty");
    check(
      "editor: empty field keeps all cards",
      (await cols.inputValue()) === "" && (await cards(E)) === "12345",
      await cards(E)
    );
    await cols.press("Tab");
    check("editor: leaving the empty field restores 5", (await cols.inputValue()) === "5");
    await cols.fill("3");
    await wait(200);
    check("editor: 3 columns show 3 cards", (await cards(E)) === "123", await cards(E));
    await cols.fill("5");
    await wait(200);
    check("editor: 5 columns bring cards back", (await cards(E)) === "12345", await cards(E));
    await cols.fill("3");
    await button("Закрыть настройки набора").click();
    await wait(400);
    await button("Сохранить").click();
    await dialog.waitFor();
    await shot("grid-dialog");
    check(
      "editor: question names 2 cards",
      (await dialog.innerText()).includes(": 2") &&
        (await page.getByText("После сохранения они будут удалены.").isVisible())
    );
    await button("Вернуться к набору").click();
    await dialog.waitFor({ state: "hidden" });
    check("editor: refusal leaves the file", same());
    await button("Открыть настройки набора").click();
    await cols.fill("5");
    await wait(200);
    check("editor: cards return after refusal", (await cards(E)) === "12345");
    await cols.fill("3");
    await button("Закрыть настройки набора").click();
    await wait(400);
    await button("Сохранить").click();
    await dialog.waitFor();
    await page.getByRole("dialog").getByRole("button", { name: "Сохранить", exact: true }).click();
    await page.getByText("Набор сохранён", { exact: true }).waitFor();
    check(
      "editor: agreement saves 3 cards",
      saved().join() === "Слово 1,Слово 2,Слово 3",
      saved().join()
    );

    // --- viewer
    writeGrid("Сетка.linka");
    before = readFileSync(file);
    await page.evaluate(() => {
      location.hash = "/set/§§Сетка.linka";
    });
    await page.getByText("Первая").first().waitFor();
    await page.locator("[aria-label*='ледующая страница']").first().click();
    await page.getByText("Слово 5").first().waitFor();
    const layout = button("Настройки отображения");
    await layout.click();
    await cols.waitFor();
    await cols.fill("");
    await wait(200);
    check(
      "viewer: empty field keeps all cards",
      await page.getByText("Слово 5").first().isVisible()
    );
    await cols.fill("3");
    await wait(200);
    await page.getByRole("button", { name: /Сохранить и закрыть/ }).click();
    await dialog.waitFor();
    await shot("grid-viewer-dialog");
    check(
      "viewer: cards behind the question are not gaze targets",
      (await page.locator(".eye:not([data-eye-disabled='1'])").count()) === 0,
      String(await page.locator(".eye:not([data-eye-disabled='1'])").count())
    );
    await button("Вернуться к набору").focus();
    await page.keyboard.press("Enter");
    await wait(500);
    check("viewer: Enter works on the question", !(await dialog.isVisible()));
    if (await dialog.isVisible()) await button("Вернуться к набору").click();
    await dialog.waitFor({ state: "hidden" });
    check(
      "viewer: control works again after the answer",
      (await page.locator(".eye:not([data-eye-disabled='1'])").count()) > 0
    );
    check("viewer: refusal keeps settings open and the file", same() && (await cols.isVisible()));
    await page.getByLabel("Вернуться к наборам").click();
    await page.locator(".item-tools").first().waitFor();
    await wait(500);
    check("viewer: leaving with hidden cards keeps the file", same());
    await page.evaluate(() => {
      location.hash = "/set/§§Сетка.linka";
    });
    await page.getByText("Первая").first().waitFor();
    await page.locator("[aria-label*='ледующая страница']").first().click();
    await layout.click();
    await cols.fill("3");
    await layout.click();
    await dialog.waitFor();
    await page.getByRole("dialog").getByRole("button", { name: "Сохранить", exact: true }).click();
    await cols.waitFor({ state: "hidden" });
    await wait(300);
    await shot("grid-viewer-saved");
    check(
      "viewer: agreement saves and stays on page 2",
      saved().length === 3 && /2 из 2/.test(await page.locator(".page-indicator").innerText()),
      await page.locator(".page-indicator").innerText()
    );
    const z = new AdmZip();
    const c4 = [1, 2, 3, 4].map((n) => ({ id: "k" + n, cardType: 0, title: "Слово " + n }));
    for (let i = 5; i < 10; i++) c4.push({ id: "k" + i, cardType: 2 });
    z.addFile(
      "config.json",
      Buffer.from(
        JSON.stringify({
          version: "3.0",
          pages: [{ id: "q", mode: "standard", columns: 3, rows: 3, cards: c4 }]
        })
      )
    );
    z.writeZip(join(home, "Пустые.linka"));
    await page.evaluate(() => {
      location.hash = "/edit/§§Пустые.linka";
    });
    await page.getByText("Слово 4").first().waitFor();
    await button("Открыть настройки набора").click();
    await page.getByLabel("Количество строк").fill("2");
    await button("Закрыть настройки набора").click();
    await wait(400);
    await button("Сохранить").click();
    await page.getByText("Набор сохранён", { exact: true }).waitFor();
    check("editor: removing free cells asks nothing", !(await dialog.isVisible()));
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
