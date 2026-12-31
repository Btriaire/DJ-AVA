// memory of the studio, step by step
module.exports = async ({ p, step, rms, S }) => { await p.setViewportSize({ width: 1500, height: 940 }); p.setDefaultTimeout(6000);
  const { execFileSync } = require("child_process"), cdp = await p.context().newCDPSession(p);
  const foot = (pid) => { try { const m = execFileSync("footprint", ["-p", String(pid)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).match(/Footprint: ([\d.]+) (KB|MB|GB)/); return m ? Math.round(m[1] * { KB: 1 / 1024, MB: 1, GB: 1024 }[m[2]]) : 0; } catch { return 0; } };
  const pids = () => { const t = execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8", maxBuffer: 3e7 }).split("\n").map((l) => l.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean), out = new Set([process.pid]); for (let n = 0; n !== out.size;) { n = out.size; for (const q of t) if (out.has(+q[2])) out.add(+q[1]); } return t.filter((q) => out.has(+q[1]) && /--type=renderer/.test(q[3])).map((q) => +q[1]); };
  const gc = async () => { for (let i = 0; i < 3; i++) { await cdp.send("HeapProfiler.collectGarbage"); await p.waitForTimeout(250); } };
  const mem = async () => { await gc(); await p.waitForTimeout(500); const h = await cdp.send("Runtime.getHeapUsage"); return { page: Math.max(0, ...pids().map(foot)), js: Math.round(h.usedSize / 1048576), back: Math.round((h.backingStorageSize ?? 0) / 1048576), nodes: (await cdp.send("Memory.getDOMCounters")).nodes }; };
  await step("depart", mem);
  await step("studio ouvert", async () => { await p.getByRole("button", { name: "AVA Studio", exact: true }).first().click(); await p.waitForTimeout(2500); return mem(); });
  for (let i = 0; i < 6; i++) await step("instrument " + (i + 1) + " jusqu'a la fin", async () => {
    await p.locator("button.iw-card").nth(i * 2).click(); await p.waitForTimeout(3000); await p.keyboard.press("Escape");
    const l = p.locator(".ar-lane").nth(i); await p.locator(".ar-head").nth(i).scrollIntoViewIfNeeded(); await p.waitForTimeout(300); const b = await l.boundingBox(); await p.mouse.dblclick(b.x + 30, b.y + Math.min(30, b.height / 2)); await p.waitForTimeout(500);
    const r = await p.locator(".lg-low").boundingBox(); for (const [x, y] of [[70, 120], [140, 100], [210, 80]]) { await p.mouse.dblclick(r.x + 100 + x, r.y + 130 + y); await p.waitForTimeout(100); } await p.waitForTimeout(700);
    await p.locator(".ar-row").nth(i).locator(".ar-clip").first().click({ position: { x: 20, y: 30 } }); await p.keyboard.press("e"); await p.waitForTimeout(2500); return { ...(await mem()), notes: await p.locator(".ng-note").count(), clips: await p.locator(".ar-clip").count() }; });
  await step("vingt retouches", async () => { for (let k = 0; k < 12; k++) { await p.keyboard.press(k % 2 ? "ArrowLeft" : "ArrowRight"); await p.waitForTimeout(400); } await p.waitForTimeout(1500); return mem(); });
  await step("lecture", async () => { await p.locator(".lg-play").click(); await p.waitForTimeout(1500); const v = await rms(4), m = await mem(); await p.locator(".lg-play").click(); return { v, ...m }; });
  await step("retour console", async () => { await p.getByRole("button", { name: /Menu DJ-AVA/ }).click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Console", exact: true }).first().click(); await p.waitForTimeout(3000); return mem(); });
  await step("memoire liberee", async () => { await p.evaluate(() => window.dispatchEvent(new Event("djsynth:free-memory"))); await p.waitForTimeout(2500); return mem(); });
  await step("retour studio", async () => { await p.getByRole("button", { name: "AVA Studio", exact: true }).first().click(); await p.waitForTimeout(6000); const m = await mem(); await p.locator(".lg-play").click(); await p.waitForTimeout(1500); const v = await rms(4); await p.locator(".lg-play").click(); return { v, ...m, clips: await p.locator(".ar-clip").count(), rows: await p.locator(".ar-row").count() }; });
  await p.screenshot({ path: `${S}/n19/v/mem-fin.png` });
};
