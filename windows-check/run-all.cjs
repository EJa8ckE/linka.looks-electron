// Runs every window check in turn: node windows-check/run-all.cjs [name ...]
const { spawnSync } = require("node:child_process");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const project = resolve(__dirname, "..");
const results = join(__dirname, "results");
const shots = join(results, "shots");
mkdirSync(shots, { recursive: true });
const all = [
  "check",
  "walk",
  "grid",
  "newname",
  "defaults",
  "switch",
  "temps-edit",
  "typing",
  "leave-fixed",
  "tts-fixed",
  "eye-fixed",
  "covers",
  "installs",
  "openfile-args",
  ...(process.platform === "win32" ? ["locked", "windows"] : [])
];
const names = process.argv.length > 2 ? process.argv.slice(2) : all;
const env = { ...process.env };
delete env.ELECTRON_OVERRIDE_DIST_PATH;
let failed = 0;
for (const name of names) {
  const run = spawnSync(process.execPath, [join(__dirname, `${name}.cjs`), project, shots], {
    env,
    encoding: "utf8",
    timeout: 180000,
    stdio: ["ignore", "pipe", "pipe"]
  });
  const log = `${run.stdout}${run.stderr}`;
  writeFileSync(join(results, `${name}.log`), log);
  const ok = run.status === 0;
  if (!ok) failed++;
  console.log(ok ? "OK  " : "FAIL", name, run.error?.code ?? "");
  if (!ok) console.log(log.split("\n").slice(-12).join("\n"));
}
console.log(failed ? `${failed} FAILED` : "ALL OK");
process.exit(failed ? 1 : 0);
