// Opens every module of the production page alone, presses all its buttons and reports script errors, CPU share, unnamed or cut buttons.
// PW = path of playwright-core, EXE = a headless Chromium, PORT, SHARD=i/n, WAV = an audio file loaded on deck A, ONLY = a,b
// Nothing leaves the page: every /api call that is not a plain read is blocked, as are downloads and popups.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a plain Node script: playwright-core is loaded from a path given at run time
const { chromium } = require(process.env.PW);
// eslint-disable-next-line @typescript-eslint/no-require-imports -- same
const fs = require("node:fs");
const src = fs.readFileSync("lib/moduleCatalog.ts", "utf8");
let keys = [...src.matchAll(/^\s+(?:[A-Z]\("\w+", |\{ key: )"(\w+)"/gm)].map((m) => m[1]);
const all = keys;
if (process.env.ONLY) keys = process.env.ONLY.split(",");
const [si, sn] = (process.env.SHARD || "0/1").split("/").map(Number);
keys = keys.filter((_, i) => i % sn === si);
const URL = `http://localhost:${process.env.PORT || 3219}/`;
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EXE, args: ["--autoplay-policy=no-user-gesture-required"] });
  const labels = (page) => page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent).map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 60)));
  const open = async (key) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: false });
    await ctx.addInitScript(([k, list]) => {
      if (sessionStorage.__seeded) return;
      sessionStorage.__seeded = "1";
      localStorage.setItem("djsynth.stemjam.v1", "1"); localStorage.setItem("djsynth.djfx.v1", "1");
      localStorage.setItem("djsynth.modules.v1", JSON.stringify(Object.fromEntries(list.map((x) => [x, x === k]))));
    }, [key, all]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("EXC " + String(e.stack || e).slice(0, 260)));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push("LOG " + m.text().slice(0, 260)); });
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    page.on("popup", (p) => p.close().catch(() => {}));
    await page.route("**/api/**", (r) => (r.request().method() === "GET" && !/download|youtube|yt|radio|search/i.test(r.request().url()) ? r.continue() : r.abort()));
    await page.route((u) => u.hostname !== "localhost", (r) => r.abort());
    await page.goto(URL, { waitUntil: "load" });
    const start = page.getByRole("button", { name: /Démarrer l.audio/i }).first();
    if (await start.count()) await start.click();
    await page.waitForTimeout(1200);
    if (process.env.WAV) {
      const i = await page.evaluate(() => [...document.querySelectorAll("input[type=file]")].findIndex((x) => /^BOUCLE/.test(x.closest("label,div")?.innerText ?? ""))); // deck A's own input
      if (i >= 0) await page.locator("input[type=file]").nth(i).setInputFiles(process.env.WAV).catch(() => {});
      await page.waitForTimeout(1500);
    }
    return { ctx, page, errors };
  };
  const cpu = async (page, ms) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const g = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;
    const a = await g(); await page.waitForTimeout(ms);
    return Math.round(((await g()) - a) / ms * 100000);
  };
  const b0 = await open("__none__");
  const base = await labels(b0.page);
  console.log(JSON.stringify({ key: "(aucun)", cpu: await cpu(b0.page, 2500), errors: [...new Set(b0.errors)] }));
  await b0.ctx.close();
  for (const key of keys) {
    let s;
    try {
      s = await open(key);
      const { page, errors } = s;
      const c = await cpu(page, 2500);
      const before = errors.length;
      const left = [...base], mine = [];
      (await labels(page)).forEach((t, i) => { const j = left.indexOf(t); if (j >= 0) left.splice(j, 1); else mine.push(i); });
      const ui = await page.evaluate((idx) => {
        const v = [...document.querySelectorAll("button")].filter((b) => b.offsetParent);
        window.__mine = idx.map((i) => v[i]);
        const name = (b) => (b.getAttribute("aria-label") || b.title || b.textContent || "").trim();
        return {
          unnamed: window.__mine.filter((b) => !name(b)).length,
          cut: window.__mine.filter((b) => b.scrollWidth > b.clientWidth + 2 && getComputedStyle(b).overflowX !== "visible").map(name).slice(0, 6),
          wide: document.documentElement.scrollWidth - innerWidth,
        };
      }, mine);
      const bad = [];
      for (let i = 0; i < Math.min(mine.length, 140); i++) {
        const n = errors.length;
        const label = await page.evaluate((k) => { const b = window.__mine[k]; if (!b?.isConnected || b.disabled) return null; b.click(); return (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 40); }, i).catch(() => null);
        await page.waitForTimeout(25);
        if (errors.length > n) bad.push(`${label} -> ${errors[n]}`);
      }
      await page.waitForTimeout(300);
      console.log(JSON.stringify({ key, cpu: c, buttons: mine.length, ...ui, atOpen: [...new Set(errors.slice(0, before))], bad: bad.slice(0, 5), nErr: errors.length, alive: await page.evaluate(() => document.querySelectorAll("button").length > 5 && !/Application error/i.test(document.body.innerText)).catch(() => false), cpuAfter: await cpu(page, 1500) }));
    } catch (e) { console.log(JSON.stringify({ key, scanFailed: String(e).slice(0, 200) })); }
    await s?.ctx.close().catch(() => {});
  }
  await browser.close();
})();
