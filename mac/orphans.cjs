// The engines (python scripts of the project) outlive a server that is killed outright: they go on filling the memory and the
// graphics chip, and the next song crackles. This stops those whose parent is gone, with everything they started.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

function toStop(table, folders) { // table: lines « pid ppid command »
  const all = table.split("\n").map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(Boolean).map((m) => ({ pid: +m[1], parent: +m[2], cmd: m[3] }));
  const out = all.filter((p) => p.parent === 1 && /python/i.test(p.cmd) && folders.some((f) => p.cmd.includes(`${f}/scripts/`))).map((p) => p.pid);
  for (let i = 0; i < out.length; i++) for (const p of all) if (p.parent === out[i] && !out.includes(p.pid)) out.push(p.pid);
  return out;
}
function sweep(project) {
  try {
    const folders = [...new Set([path.resolve(project), fs.realpathSync(project)])];
    for (const pid of toStop(execFileSync("ps", ["-Ao", "pid=,ppid=,command="], { encoding: "utf8", maxBuffer: 16e6 }), folders)) try { process.kill(pid, "SIGKILL"); } catch { /* over already */ }
  } catch { /* ps failed: nothing is stopped */ }
}
module.exports = { toStop, sweep };

if (require.main === module) {
  const [project, server] = process.argv.slice(2);
  if (server === undefined) { // the check: node mac/orphans.cjs
    const t = "  10     1 /v/bin/python /p/scripts/a.py\n  11    10 /v/bin/python -c x\n  12   900 /v/bin/python /p/scripts/b.py\n  13     1 /v/bin/python /other/scripts/a.py\n  14     1 node /p/scripts/c.cjs";
    if (toStop(t, ["/p"]).join() !== "10,11") throw new Error("orphans: only the engines of this project whose parent is gone, and their children");
    console.log("orphans ok");
  } else sweep(project); // started by server.cjs once the server is gone
}
