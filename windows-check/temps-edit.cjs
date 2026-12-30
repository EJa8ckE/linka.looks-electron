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
    const { readdirSync, statSync } = require("node:fs");
    const z = new AdmZip();
    z.addFile("photo.png", require("node:crypto").randomBytes(20 * 1024 * 1024));
    z.addFile(
      "config.json",
      Buffer.from(
        JSON.stringify({
          version: "3.0",
          pages: [
            {
              id: "p",
              mode: "standard",
              columns: 1,
              rows: 1,
              cards: [{ id: "a", cardType: 0, title: "Фото" }]
            }
          ]
        })
      )
    );
    z.writeZip(join(home, "Большой.linka"));
    const left = () => {
      const d = readdirSync(tmp).filter((n) => n.startsWith("linka-set-"));
      let s = 0;
      for (const n of d)
        for (const f of readdirSync(join(tmp, n))) s += statSync(join(tmp, n, f)).size;
      return `${d.length} copies, ${(s / 1048576).toFixed(0)} MB`;
    };
    const open = async (where) => {
      await page.evaluate((h) => {
        location.hash = h;
      }, `/${where}/§§Большой.linka`);
      await page.getByText("Фото").first().waitFor();
      await wait(300);
      await page.evaluate(() => {
        location.hash = "/§";
      });
      await wait(300);
    };
    const big = join(home, "Большой.linka"),
      size = statSync(big).size;
    await page.evaluate(() => {
      location.hash = "/set/§§Большой.linka";
    });
    await page.getByText("Фото").first().waitFor();
    await page.getByText("Редактировать").first().click();
    await page.locator(".editor .cards .eyebtn").first().click();
    const title = page.locator("input").filter({ visible: true }).nth(0);
    const inputs = await page.locator("input:visible").evaluateAll((e) => e.map((x) => x.value));
    const i = inputs.indexOf("Фото");
    await page.locator("input:visible").nth(i).fill("Снимок");
    await button("Сохранить").click();
    await page.getByText("Набор сохранён", { exact: true }).waitFor();
    const saved = new AdmZip(big).readAsText("config.json");
    check("edit and save after viewing", saved.includes("Снимок"), left());
    await page.evaluate(() => {
      location.hash = "/§";
    });
    await wait(300);
    await page.evaluate(() => {
      location.hash = "/set/§§Большой.linka";
    });
    await page.getByText("Снимок").first().waitFor();
    await wait(300);
    check("saved set opens again, one copy kept", left().startsWith("1 copies"), left());
    await app.close();
    check("nothing left after closing", left().startsWith("0 copies"), left());
    ({ app, page } = await launch());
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
