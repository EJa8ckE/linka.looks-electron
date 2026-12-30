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
const tmp = join(root, "tmp");
mkdirSync(tmp);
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
    TMPDIR: tmp,
    TEMP: tmp,
    TMP: tmp,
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
    // Twelve cards with 4 MB photos, like a set made from phone pictures.
    const z = new AdmZip(),
      cards = [];
    for (let i = 0; i < 12; i++) {
      z.addFile(`p${i}.jpg`, require("node:crypto").randomBytes(4 * 1024 * 1024));
      z.getEntry(`p${i}.jpg`).header.method = 0;
      cards.push({ id: "c" + i, cardType: 0, title: "Фото" + i, imagePath: `p${i}.jpg` });
    }
    z.addFile(
      "config.json",
      Buffer.from(
        JSON.stringify({
          version: "3.0",
          pages: [{ id: "p", mode: "standard", columns: 4, rows: 3, cards }]
        })
      )
    );
    z.writeZip(join(home, "Семья.linka"));
    await app.evaluate(({ ipcMain }) => {
      const h = ipcMain._invokeHandlers,
        old = h.get("storage:getImage");
      globalThis.reads = { n: 0, ms: 0 };
      h.set("storage:getImage", async (...a) => {
        const s = performance.now();
        try {
          return await old(...a);
        } finally {
          globalThis.reads.n++;
          globalThis.reads.ms += performance.now() - s;
        }
      });
    });
    const reads = (reset) =>
      app.evaluate((_, r) => {
        const v = { ...globalThis.reads };
        if (r) globalThis.reads = { n: 0, ms: 0 };
        return v;
      }, reset);
    await page.evaluate(() => {
      location.hash = "/edit/§§Семья.linka";
    });
    await page.locator(".editor .cards .eyebtn").first().waitFor();
    await wait(3000);
    console.log("opened the editor:", JSON.stringify(await reads(true)));
    await page.locator(".editor .cards .eyebtn").first().click();
    await wait(500);
    console.log("selected a card:", JSON.stringify(await reads(true)));
    const inputs = await page.locator("input:visible").evaluateAll((e) => e.map((x) => x.value));
    const i = inputs.indexOf("Фото0");
    const input = page.locator("input:visible").nth(i);
    await input.fill("");
    await wait(1500);
    await reads(true);
    await input.pressSequentially("Бабушка Маша", { delay: 80 });
    await wait(3000);
    const r = await reads(true);
    console.log(
      "typed 12 letters:",
      r.n,
      "picture reads,",
      Math.round(r.ms / Math.max(1, r.n)),
      "ms each,",
      Math.round(r.n * 48),
      "MB read"
    );
    check("value typed", (await input.inputValue()) === "Бабушка Маша", await input.inputValue());
    await shot("typing");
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
