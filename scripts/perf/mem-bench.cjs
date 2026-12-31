// Memory of the whole app, step by step: page, each view, two songs, their stems, then what is given back.
// PW = path of playwright-core, EXE = a headless Chromium, PORT = a server already started, SRV = its process id,
// SONGS = "id:hash:model,id:hash:model" (songs of .audio-cache whose stems are in the stems cache; model as in the deck, "+" = ultra lossless).
/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script */
const { chromium } = require(process.env.PW);
const { execFileSync } = require("node:child_process");
const PORT = process.env.PORT || "3221", songs = (process.env.SONGS || "").split(",").filter(Boolean).map((x) => x.split(":"));
// what macOS charges to a process, compressed pages included (the RSS hides them)
const foot = (pid) => { try { const m = execFileSync("footprint", ["-p", String(pid)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).match(/Footprint: ([\d.]+) (KB|MB|GB)/); return m ? Math.round(m[1] * { KB: 1 / 1024, MB: 1, GB: 1024 }[m[2]]) : 0; } catch { return 0; } };
const table = () => execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8", maxBuffer: 3e7 }).split("\n").map((l) => l.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map((m) => ({ pid: +m[1], ppid: +m[2], cmd: m[3] }));
const under = (root) => { const t = table(), out = new Set([root]); for (let n = 0; n !== out.size;) { n = out.size; for (const p of t) if (out.has(p.ppid)) out.add(p.pid); } return t.filter((p) => out.has(p.pid)); };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.EXE, args: ["--autoplay-policy=no-user-gesture-required", "--js-flags=--expose-gc"] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), cdp = await p.context().newCDPSession(p);
  p.on("pageerror", (e) => console.log("ERR", e.message.slice(0, 160)));
  const mine = () => under(process.pid);
  const see = async (name) => {
    await p.waitForTimeout(700);
    const page = Math.max(0, ...mine().filter((x) => /--type=renderer/.test(x.cmd)).map((x) => foot(x.pid))), gpu = Math.max(0, ...mine().filter((x) => /--type=gpu/.test(x.cmd)).map((x) => foot(x.pid)));
    const srv = process.env.SRV ? under(+process.env.SRV).map((x) => [/python/i.test(x.cmd) ? "python" : "node", foot(x.pid)]) : [];
    const { usedSize } = await cdp.send("Runtime.getHeapUsage"), { nodes } = await cdp.send("Memory.getDOMCounters");
    console.log(name.padEnd(34), `page ${String(page).padStart(5)}  js ${String(Math.round(usedSize / 1048576)).padStart(4)}  dom ${String(nodes).padStart(6)}  gpu ${String(gpu).padStart(4)}  serveur ${srv.map((x) => x.join(" ")).join(" + ")}`);
  };
  const gc = async () => { for (let i = 0; i < 3; i++) { await cdp.send("HeapProfiler.collectGarbage"); await p.waitForTimeout(250); } };
  await p.goto(`http://localhost:${PORT}/`); await see("page ouverte");
  await p.getByRole("button", { name: /Démarrer l.audio/i }).first().click(); await p.waitForTimeout(1500); await see("audio démarré");
  for (const v of ["Explorer", "Radio-AVA", "Platines", "Sets", "Hi-Fi", "Préparation", "AVA Studio", "Console"]) { const full = p.getByRole("button", { name: /Menu DJ-AVA/ }).first(); if (await full.isVisible().catch(() => false)) await full.click(); await p.getByRole("button", { name: v, exact: true }).first().click(); await p.waitForTimeout(900); await see("vue " + v); }
  await gc(); await see("après ramasse-miettes");
  await p.evaluate(() => { for (const x of document.querySelectorAll("section,div")) { const k = Object.keys(x).find((y) => y.startsWith("__reactFiber")); let f = x[k]; while (f) { if (f.memoizedProps?.engine?.deckA) { window.E = f.memoizedProps.engine; return; } f = f.return; } } });
  for (const [i, [id, hash, model]] of songs.slice(0, 2).entries()) {
    const d = i ? "deckB" : "deckA";
    await p.evaluate(async ([d, id]) => { await E[d].loadStreamingUrl(`/api/youtube/stream?id=${id}`, "Essai " + id, 200); }, [d, id]);
    await p.waitForTimeout(2500); await gc(); await see(`${d} : titre ${id}`);
    const ok = await p.evaluate(async ([d, hash, m]) => { const ultra = m.endsWith("+"); await E[d].adoptPreparedStems({ hash, model: m.replace("+", ""), ultra, lossless: ultra }); await E[d].ensureStems(); E[d].setStemsActive(true); return E[d].stemStatus + " " + E[d].stemNames.length; }, [d, hash, model]);
    await gc(); await see(`${d} : stems ${ok}`);
  }
  if (songs.length) {
    await p.evaluate(() => { E.deckA.setStemsActive(false); window.dispatchEvent(new Event("djsynth:free-memory")); }); await gc(); await p.waitForTimeout(1500); await see("A sans stems, mémoire libérée");
    const [id] = songs[2] ?? songs[0];
    await p.evaluate(async (id) => { await E.deckB.loadStreamingUrl(`/api/youtube/stream?id=${id}`, "Autre", 200); }, id); await p.waitForTimeout(2500); await gc(); await see("B : autre titre");
  }
  await b.close();
})().catch((e) => { console.error(e.message.split("\n")[0]); process.exit(1); });
