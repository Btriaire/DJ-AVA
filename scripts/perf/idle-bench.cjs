// Idle benchmark of the production page (node mac/server.cjs <project> 3217 first). PW = path of playwright-core, EXE = a headless Chromium.
// Prints load time, JS loaded, heap, and the CPU share used during 10 s at rest. Run it 3 times: the first run is slower.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a plain Node script: playwright-core is loaded from a path given at run time
const { chromium } = require(process.env.PW);
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EXE, args: ["--autoplay-policy=no-user-gesture-required", "--enable-precise-memory-info"] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const t0 = Date.now();
  await page.goto("http://localhost:3217/", { waitUntil: "load" });
  const loadMs = Date.now() - t0;
  const btn = page.getByRole("button", { name: /Démarrer l.audio/i }).first();
  if (await btn.count()) await btn.click();
  await page.waitForTimeout(3000);
  const m = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  const a = await m();
  await page.waitForTimeout(10000);
  const b = await m();
  const res = await page.evaluate(() => ({
    jsKB: Math.round(performance.getEntriesByType("resource").filter((r) => r.name.endsWith(".js")).reduce((s, r) => s + (r.decodedBodySize || 0), 0) / 1024),
    dom: document.getElementsByTagName("*").length,
  }));
  console.log(JSON.stringify({
    loadMs, ...res,
    heapMB: +(b.JSHeapUsedSize / 1048576).toFixed(1),
    scriptMsAtStart: Math.round(a.ScriptDuration * 1000),
    idleCpuPct: +(((b.TaskDuration - a.TaskDuration) / 10) * 100).toFixed(1),
    idleScriptMs: Math.round((b.ScriptDuration - a.ScriptDuration) * 1000),
    idleLayoutMs: Math.round((b.LayoutDuration - a.LayoutDuration) * 1000),
    idleStyleMs: Math.round((b.RecalcStyleDuration - a.RecalcStyleDuration) * 1000),
  }));
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
