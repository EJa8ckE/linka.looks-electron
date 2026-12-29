// Opens .linka files the way Windows does: the path arrives as a command line argument.
// Usage: node openfile-args.cjs <project> <shots> [packaged exe]
const { createRequire } = require("node:module");
const fs = require("node:fs");
const { join, resolve } = require("node:path");
const { spawn } = require("node:child_process");
const [project, shots, packaged] = process.argv.slice(2).map((path) => resolve(path));
const req = createRequire(join(project, "package.json"));
const { chromium } = req("playwright-core");
const AdmZip = req("adm-zip");
const exe = packaged || req("electron");
const root = fs.realpathSync.native(
  fs.mkdtempSync(join(require("node:os").tmpdir(), "linka-check-"))
);
// The page ignores LINKA_HOME_DIR in a production build, so the whole user folder is replaced.
const home = join(root, "Documents", "LINKa");
const data = join(root, "userData");
const desk = join(root, "Рабочий стол");
for (const d of [home, data, desk, shots]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(
  join(data, "config.json"),
  JSON.stringify({
    pcHash: "test",
    telemetryConsent: "disabled",
    first_calibrate: true,
    defaultSetsDownloaded: 1
  })
);
fs.writeFileSync(
  join(data, "telemetry-preference-v3.json"),
  JSON.stringify({ schemaVersion: 3, preference: "disabled" })
);
const make = (name, title) => {
  const zip = new AdmZip();
  const page = {
    id: "p",
    mode: "standard",
    columns: 1,
    rows: 1,
    cards: [{ id: "a", cardType: 0, title }]
  };
  zip.addFile("config.json", Buffer.from(JSON.stringify({ version: "3.0", pages: [page] })));
  const path = join(desk, name);
  zip.writeZip(path);
  return path;
};
const first = make("Первый набор.linka", "Карточка один");
const second = make("Второй набор.linka", "Карточка два");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const env = {
  ...process.env,
  HOME: root,
  USERPROFILE: root,
  NODE_ENV: "production",
  LOCALAPPDATA: root,
  TOBIIFREE_SERVICE_SOCKET: join(root, "t.sock"),
  TOBIIFREE_HELPER_COMMAND: process.platform === "win32" ? "where.exe" : "/usr/bin/true"
};
for (const k of [
  "LINKA_HOME_DIR",
  "IS_TEST",
  "VITE_DEV_SERVER_URL",
  "ELECTRON_OVERRIDE_DIST_PATH",
  "ELECTRON_RUN_AS_NODE"
])
  delete env[k];
const port = 9341;
const start = (file) =>
  spawn(
    exe,
    [
      ...(packaged ? [] : [project]),
      `--user-data-dir=${data}`,
      `--remote-debugging-port=${port}`,
      file
    ],
    { env, stdio: "ignore" }
  );
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(ok ? "OK  " : "FAIL", name, extra);
};
(async () => {
  let browser;
  const app = start(first);
  try {
    for (let i = 0; i < 60 && !browser; i++) {
      await wait(300);
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => undefined);
    }
    const seen = async (title, shot) => {
      let page;
      for (let i = 0; i < 40 && !page; i++) {
        page = browser
          .contexts()[0]
          .pages()
          .find((p) => p.url().includes("index.html"));
        if (!page) await wait(200);
      }
      if (!page) return false;
      await page
        .getByText(title)
        .first()
        .waitFor({ timeout: 6000 })
        .catch(() => {});
      await page.screenshot({ path: join(shots, `${shot}.png`) });
      return (await page.getByText(title).count()) > 0;
    };
    check("program closed, file opened", await seen("Карточка один", "open-start"));
    const again = start(second);
    const gone = await Promise.race([
      new Promise((done) => again.once("exit", () => done(true))),
      wait(8000).then(() => false)
    ]);
    check("program running, file opened", await seen("Карточка два", "open-running"));
    check("no second copy of the program stays", gone);
    if (!gone) again.kill();
    console.log("LINKa folder:", fs.readdirSync(home).join(", ") || "(empty)");
  } catch (error) {
    failed++;
    console.log("ERROR", error.message.slice(0, 500));
  } finally {
    await browser?.close().catch(() => {});
    app.kill();
    await wait(1500);
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
    console.log(failed ? `${failed} FAILED` : "ALL OK");
    process.exit(failed ? 1 : 0);
  }
})();
