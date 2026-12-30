/* eslint-disable -- throwaway check scripts, not part of the app */
// Windows-only details: letter case, long paths, busy files, temporary copies, minimized window.
const { createRequire } = require("node:module");
const fs = require("node:fs");
const { join, dirname, basename } = require("node:path");
const { spawn } = require("node:child_process");
const project = process.argv[2];
const shots = process.argv[3];
const req = createRequire(join(project, "package.json"));
const { _electron } = req("playwright-core");
const AdmZip = req("adm-zip");

const root = fs.realpathSync.native(
  fs.mkdtempSync(join(require("node:os").tmpdir(), "linka-check-"))
);
const home = join(root, "Documents", "LINKa");
const data = join(root, "userData");
const temp = join(root, "Temp");
const desk = join(root, "Рабочий стол");
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(ok ? "OK  " : "FAIL", name, extra);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const config = (title) => ({
  version: "3.0",
  withoutSpace: false,
  directSet: false,
  quizAutoNext: true,
  quizReadQuestion: false,
  pages: [
    { id: "p", mode: "standard", columns: 1, rows: 1, cards: [{ id: "c", cardType: 0, title }] }
  ]
});
const write = (path, title) => {
  const zip = new AdmZip();
  zip.addFile("config.json", Buffer.from(JSON.stringify(config(title))));
  fs.writeFileSync(path, zip.toBuffer());
  return path;
};
const titleOf = (path) =>
  JSON.parse(new AdmZip(fs.readFileSync(path)).readAsText("config.json")).pages[0].cards[0].title;
const leftovers = (dir) => fs.readdirSync(dir).filter((n) => n.endsWith(".tmp"));

// Another program holds the file; share says what it lets others do meanwhile.
async function hold(path, share) {
  const child = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      "$f=[IO.File]::Open($env:HELD,'Open','Read',$env:SHARE);'held';[Console]::ReadLine()|Out-Null;$f.Close()"
    ],
    { env: { ...process.env, HELD: path, SHARE: share }, stdio: ["pipe", "pipe", "inherit"] }
  );
  await new Promise((done, reject) => {
    child.stdout.once("data", done);
    child.once("exit", () => reject(new Error("could not hold the file")));
  });
  return async () => {
    const gone = new Promise((done) => child.once("exit", done));
    child.stdin.end("\n");
    await gone;
  };
}

(async () => {
  for (const d of [home, data, temp, desk, shots]) fs.mkdirSync(d, { recursive: true });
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
  const env = {
    ...process.env,
    USERPROFILE: root,
    HOME: root,
    TEMP: temp,
    TMP: temp,
    NODE_ENV: "production",
    LOCALAPPDATA: root,
    TOBIIFREE_SERVICE_SOCKET: join(root, "tracker.sock"),
    TOBIIFREE_HELPER_COMMAND: "where.exe"
  };
  for (const k of [
    "LINKA_HOME_DIR",
    "IS_TEST",
    "VITE_DEV_SERVER_URL",
    "ELECTRON_OVERRIDE_DIST_PATH",
    "ELECTRON_RUN_AS_NODE"
  ])
    delete env[k];
  const args = [project, `--user-data-dir=${data}`];
  const app = await _electron.launch({
    executablePath: req("electron"),
    args,
    env,
    cwd: project,
    timeout: 20000
  });
  const proc = app.process();
  let page;
  // Returns { value } or { error }, so a refusal can be checked too.
  const call = (method, ...rest) =>
    page.evaluate(
      ([m, a]) =>
        globalThis
          .require("electron")
          .ipcRenderer.invoke("storage:" + m, ...a)
          .then(
            (value) => ({ value }),
            (e) => ({ error: e.message })
          ),
      [method, rest]
    );
  try {
    if (process.platform !== "win32") throw new Error("this check is for Windows only");
    page = await app.firstWindow();
    page.setDefaultTimeout(8000);
    await page.route(/^https?:/, (route) => route.abort());
    await page.locator(".root").waitFor({ state: "visible", timeout: 15000 });
    const at = await app.evaluate(({ app: a }) => a.getPath("userData"));
    if (at !== data) throw new Error("wrong userData");

    // 1. Letter case
    write(join(home, "еда.linka"), "Еда");
    fs.mkdirSync(join(home, "папка"));
    let r = await call("renameItem", join(home, "еда.linka"), "Еда.linka");
    check(
      "case: set renamed",
      !r.error &&
        fs.readdirSync(home).includes("Еда.linka") &&
        titleOf(join(home, "Еда.linka")) === "Еда",
      r.error
    );
    r = await call("renameItem", join(home, "папка"), "Папка");
    check("case: folder renamed", !r.error && fs.readdirSync(home).includes("Папка"), r.error);
    write(join(home, "Игры.linka"), "Игры");
    r = await call("renameItem", join(home, "Еда.linka"), "ИГРЫ.linka");
    check(
      "case: another set is not replaced by a rename",
      !!r.error &&
        titleOf(join(home, "Игры.linka")) === "Игры" &&
        fs.existsSync(join(home, "Еда.linka"))
    );
    r = await call(
      "saveSet",
      join(home, "Еда.linka"),
      join(home, "ИГРЫ.linka"),
      config("Новый"),
      true
    );
    check(
      "case: another set is not replaced by a new one",
      !!r.error && titleOf(join(home, "Игры.linka")) === "Игры"
    );
    check("case: nothing left behind", leftovers(home).length === 0);

    // 2. Paths longer than 260 characters
    let deep = home;
    for (let i = 0; deep.length < 330; i++) {
      deep = join(deep, "Очень длинное название папки с наборами номер " + i);
      r = await call("mkdir", deep);
      if (r.error) break;
    }
    check("long path: folders", !r.error, r.error || `${deep.length} characters`);
    r = await call(
      "saveSet",
      join(home, "Еда.linka"),
      join(deep, "Длинный.linka"),
      config("Длинный"),
      true
    );
    check(
      "long path: new set",
      !r.error && titleOf(join(deep, "Длинный.linka")) === "Длинный",
      r.error
    );
    r = await call(
      "saveSet",
      join(deep, "Длинный.linka"),
      join(deep, "Длинный.linka"),
      config("Ещё раз")
    );
    check(
      "long path: saved again",
      !r.error && titleOf(join(deep, "Длинный.linka")) === "Ещё раз",
      r.error
    );
    r = await call("createImageFromText", join(deep, "Длинный.linka"), "Кот");
    check("long path: picture added", !r.error && !!r.value, r.error);
    r = await call("duplicateItem", join(deep, "Длинный.linka"));
    check("long path: copy", !r.error && fs.existsSync(r.value), r.error);
    r = await call("renameItem", join(deep, "Длинный.linka"), "Другой.linka");
    check("long path: rename", !r.error && fs.existsSync(join(deep, "Другой.linka")), r.error);
    r = await call("getFiles", deep);
    check("long path: list", r.value?.length === 2, r.error);

    // 3. Busy files: "Read" is how most viewers open a file, "None" is a full lock.
    for (const share of ["Read", "None"]) {
      const file = write(join(home, `Занят ${share}.linka`), "Старое");
      const before = fs.readFileSync(file);
      const free = await hold(file, share);
      const steps = {
        save: await call("saveSet", join(home, "Еда.linka"), file, config("Новое")),
        picture: await call("createImageFromText", file, "Кот"),
        rename: await call("renameItem", file, `Другое ${share}.linka`)
      };
      await free();
      console.log(
        `busy (${share}):`,
        Object.entries(steps)
          .map(([k, v]) => `${k}=${v.error ? /E[A-Z]{3,}/.exec(v.error)?.[0] || v.error : "done"}`)
          .join(", ")
      );
      check(
        `busy (${share}): every step refused`,
        Object.values(steps).every((v) => v.error)
      );
      check(`busy (${share}): contents intact`, fs.readFileSync(file).equals(before));
      check(`busy (${share}): nothing left behind`, leftovers(home).length === 0);
      r = await call("createImageFromText", file, "Кот");
      check(`busy (${share}): works once the file is free`, !r.error && !!r.value, r.error);
    }

    // 4. The service file of the default sets
    check("service file exists", fs.existsSync(join(home, ".default-sets.json")));
    r = await call("getFiles", "");
    check("service file is not listed", !r.value.some((f) => f.file.endsWith(".json")));
    await page.reload();
    await page.locator(".root").waitFor({ state: "visible" });
    await wait(1000);
    const text = await page.locator("body").innerText();
    check("service file is not on screen", !text.includes("default-sets"));
    await page.screenshot({ path: join(shots, "windows-home.png") });

    // 5. A set opened while the window is minimized
    const outside = write(join(desk, "Мой новый набор.linka"), "Из проводника");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        .minimize()
    );
    await wait(700);
    const states = () =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().map((w) => ({ min: w.isMinimized(), shown: w.isVisible() }))
      );
    check(
      "window minimized",
      (await states()).some((w) => w.min)
    );
    const second = spawn(req("electron"), [...args, outside], { env, stdio: "ignore" });
    const gone = await Promise.race([
      new Promise((done) => second.once("exit", () => done(true))),
      wait(8000).then(() => false)
    ]);
    if (!gone) second.kill();
    check("second start exits", gone);
    const shown = await page
      .getByText("Из проводника")
      .first()
      .waitFor()
      .then(
        () => true,
        () => false
      );
    check("minimized: set opened", shown);
    check("minimized: window restored", !(await states()).some((w) => w.min));
    await page.screenshot({ path: join(shots, "windows-minimized.png") });

    // 6. Temporary copies are gone after a normal exit
    await call("copyToTemp", join(home, "Еда.linka"));
    const copies = () => fs.readdirSync(temp).filter((n) => n.startsWith("linka-set-"));
    check("temporary copy exists while running", copies().length > 0);
    const exited = new Promise((done) => proc.once("exit", done));
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {});
    await Promise.race([exited, wait(8000)]);
    check("program exited", proc.exitCode !== null);
    check("temporary copies removed", copies().length === 0, copies().join(", "));
  } catch (error) {
    failed++;
    console.log("ERROR", error.message.slice(0, 900));
    await page?.screenshot({ path: join(shots, "failure.png") }).catch(() => {});
  } finally {
    // On Windows proc is a cmd.exe wrapper: killing only it leaves the program running.
    if (proc.exitCode === null && process.platform === "win32")
      require("node:child_process").spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"]);
    else if (proc.exitCode === null) proc.kill("SIGKILL");
    await wait(500);
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
    console.log(failed ? `${failed} FAILED` : "ALL OK");
    process.exit(failed ? 1 : 0);
  }
})();
