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
    // Almost silent WAV files: a 4 s "long phrase" and a 1 s "short" one.
    const wav = (s) => {
      const n = 8000 * s,
        d = Buffer.alloc(44 + n * 2);
      d.write("RIFF", 0);
      d.writeUInt32LE(36 + n * 2, 4);
      d.write("WAVEfmt ", 8);
      d.writeUInt32LE(16, 16);
      d.writeUInt16LE(1, 20);
      d.writeUInt16LE(1, 22);
      d.writeUInt32LE(8000, 24);
      d.writeUInt32LE(16000, 28);
      d.writeUInt16LE(2, 32);
      d.writeUInt16LE(16, 34);
      d.write("data", 36);
      d.writeUInt32LE(n * 2, 40);
      for (let i = 0; i < n; i++) d.writeInt16LE(i % 2 ? 1 : -1, 44 + i * 2);
      return d;
    };
    const z = new AdmZip();
    z.addFile("long.wav", wav(4));
    z.addFile("short.wav", wav(1));
    z.addFile(
      "config.json",
      Buffer.from(
        JSON.stringify({
          version: "3.0",
          withoutSpace: false,
          directSet: true,
          pages: [
            {
              id: "p",
              mode: "standard",
              columns: 2,
              rows: 1,
              cards: [
                { id: "l", cardType: 0, title: "Длинная", audioPath: "long.wav" },
                { id: "s", cardType: 0, title: "Короткая", audioPath: "short.wav" }
              ]
            }
          ]
        })
      )
    );
    z.writeZip(join(home, "Фразы.linka"));
    await page.evaluate(() => {
      const log = (window.__log = []);
      const t0 = performance.now();
      const at = () => ((performance.now() - t0) / 1000).toFixed(1);
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        const len = this.duration.toFixed(0);
        log.push(at() + " start " + len + "s");
        this.addEventListener(
          "pause",
          () => log.push(at() + (this.ended ? " finished " : " CUT OFF ") + len + "s"),
          { once: true }
        );
        return play.call(this);
      };
      location.hash = "/set/§§Фразы.linka";
    });
    const card = (n) => page.locator(".cards .eyebtn").nth(n);
    await card(1).waitFor();
    console.log("output line shown:", await page.getByLabel("Произнести сообщение").count());
    const log = async (title) => {
      console.log(title + ":", (await page.evaluate(() => window.__log.splice(0))).join(" | "));
    };
    const events = async () =>
      (await page.evaluate(() => window.__log.splice(0))).filter((l) => !/ 2s$/.test(l)).join(", ");
    const home9 = async () => {
      await page.getByText("К наборам").first().click();
      await page.locator(".item-tools").first().waitFor();
    };
    const tidy = (s) => s.replace(/[\d.]+ (?=start|finished|CUT|\s)/g, "").trim();
    await page.waitForTimeout(100);
    await card(0).click();
    await wait(1000);
    await home9();
    await wait(1500);
    const one = tidy(await events());
    check("card: silent after leaving", / CUT OFF 4s$/.test(one) && !/finished/.test(one), one);
    await page.evaluate(() => {
      location.hash = "/set/§§Фразы.linka";
    });
    await page.getByRole("button", { name: "Короткая" }).waitFor();
    await page.getByLabel("Показать строку вывода").click();
    await wait(300);
    const grid = (n) => page.getByRole("button", { name: n, exact: true }).last();
    await grid("Короткая").click();
    await grid("Длинная").click();
    await page.getByLabel("Произнести сообщение").click();
    await wait(400);
    await home9();
    await wait(2500);
    const line = tidy(await events());
    check("line of 2 cards: the second never starts", /^start 1s, CUT OFF 1s$/.test(line), line);
    await page.evaluate(() => {
      location.hash = "/set/§§Фразы.linka";
    });
    await page.getByRole("button", { name: "Короткая" }).waitFor();
    await grid("Короткая").click();
    await wait(1600);
    const again = tidy(await events());
    check("sound works in the set opened next", again === "start 1s, finished 1s", again);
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
