// Runs the local Next server for the DJSynth window and exits as soon as the app that
// started it is gone (crash, force quit): an orphan server runs the app's own executable,
// so macOS would refuse to reopen DJSynth (error -600).
const fs = require("node:fs");
const path = require("node:path");

const [project, port] = process.argv.slice(2);
const parent = process.ppid;
setInterval(() => {
  if (process.ppid !== parent) process.exit(0);
}, 1000).unref();

// The engines of a session that was closed are stopped: those left by the last one now, those of this one when it ends.
const orphans = path.join(__dirname, "orphans.cjs");
require(orphans).sweep(project);
require("node:child_process").spawn("/bin/sh", ["-c", 'while kill -0 "$0" 2>/dev/null; do sleep 2; done; exec "$1" "$2" "$3" now', String(process.pid), process.execPath, orphans, project], { detached: true, stdio: "ignore" }).unref();

// A build finished while the app was open waits in .next-ready: it takes its place now, before anything is served.
const [live, ready, old] = [".next", ".next-ready", ".next-old"].map((d) => path.join(project, d));
if (!process.env.NEXT_DIST && fs.existsSync(path.join(ready, "BUILD_ID"))) {
  try {
    fs.rmSync(old, { recursive: true, force: true });
    if (fs.existsSync(live)) fs.renameSync(live, old);
    fs.renameSync(ready, live);
  } catch (e) {
    console.error("new build not installed:", e.message);
    if (!fs.existsSync(live) && fs.existsSync(old)) fs.renameSync(old, live);
  }
}

// .next can be a symlink to a cache folder outside the project: Node resolves it to its real path,
// so the compiled server code no longer finds `next/...` by walking up. Give it the project's modules.
process.env.NODE_PATH = [path.join(project, "node_modules"), process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
require("node:module").Module._initPaths?.();

const next = path.join(project, "node_modules", "next", "dist", "bin", "next");
process.argv = [process.argv[0], next, "start", "-p", port];
require(next);
