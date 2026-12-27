// Takes the picture shown beside each module in the Modules window: public/module-thumbs/<key>.jpg.
// The square kept is the one that holds the most knobs, pads, keys and screens; it is as high as a short module. Run it again after a change of look.
// PW, EXE, PORT, SHARD=i/n, ONLY=a,b: as in scripts/perf/ui-scan.cjs
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a plain Node script: playwright-core is loaded from a path given at run time
const { chromium } = require(process.env.PW), fs = require("node:fs");
const all = [...fs.readFileSync("lib/moduleCatalog.ts", "utf8").matchAll(/^\s+(?:[A-Z]\("\w+", |\{ key: )"(\w+)"/gm)].map((m) => m[1]);
const [si, sn] = (process.env.SHARD || "0/1").split("/").map(Number), keys = (process.env.ONLY ? process.env.ONLY.split(",") : all).filter((_, i) => i % sn === si);

const square = (key) => {
  const has = (t) => [...document.querySelectorAll("span, div, button")].findLast((e) => e.textContent.trim().startsWith(t) && e.checkVisibility())?.closest(".hw-recess, .zoom-zone");
  const root = document.querySelector(`#mod-${key} .mr-body`) ?? { eq: () => has("15 bandes"), fxpad: () => has("Echo"), boss: () => has("Réglages rapides") }[key]?.() ?? document.querySelector('select[aria-label="Préréglages du module"]')?.closest(".hw-recess");
  if (!root) return null;
  const R = root.getBoundingClientRect(), N = Math.max(210, Math.min(440, R.height)), fit = (v, a, b) => Math.max(a, Math.min(v, b - N));
  const find = (what) => [...root.querySelectorAll(what)].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 12 && r.height > 12 && !(r.width > N && r.height > N / 3)); // a wide screen is black without music
  let parts = find("[role=slider], input[type=range], canvas, svg, .hw-pad, .hw-pad3, .hw-step, .hw-key, .hw-lcd, .hw-screen"); const keys = find(".hw-btn"); if (!parts.length) parts = keys;
  const all = [...parts.map((r) => [r, 1 + Math.min(r.width, r.height) / 60]), // a wheel counts more than a knob
     ...keys.map((r) => [r, 0.25]), ...find(".hw-cap, .hw-tag, h3, p, label").map((r) => [r, 0.15])];
  const seen = (r, x, y) => Math.max(0, Math.min(r.right, x + N) - Math.max(r.left, x)) * Math.max(0, Math.min(r.bottom, y + N) - Math.max(r.top, y)) / (r.width * r.height);
  let best = [-1, R.left, R.top];
  for (const [a] of all) for (const px of [a.left - 10, a.right + 10 - N]) for (const py of [a.top - 10, a.bottom + 10 - N]) { // the square stands against a corner of a part
    const x = fit(px, R.left, R.right), y = fit(py, R.top, R.bottom), n = all.reduce((t, [r, w]) => t + w * seen(r, x, y), 0);
    if (n > best[0]) best = [n, x, y];
  }
  return { x: best[1] + scrollX, y: best[2] + scrollY, width: N, height: N };
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EXE, args: ["--autoplay-policy=no-user-gesture-required"] }), missed = [];
  for (const key of keys) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 0.5 }); // drawn at half size: 220 pixels for a place of 84
    await ctx.addInitScript(([k, list]) => { localStorage.setItem("djsynth.stemjam.v1", "1"); localStorage.setItem("djsynth.djfx.v1", "1"); localStorage.setItem("djsynth.modules.v1", JSON.stringify(Object.fromEntries(list.map((x) => [x, x === k])))); }, [key, all]);
    const page = await ctx.newPage(); page.setDefaultTimeout(12000);
    await page.route((u) => u.hostname !== "localhost", (r) => r.abort());
    await page.route((u) => u.pathname === "/api/remote" && !u.searchParams.has("role"), (r) => r.fulfill({ json: { ips: ["192.0.2.1"] } })); // the QR code of the phone module never shows the address of this computer
    try {
      await page.goto(`http://localhost:${process.env.PORT || 3219}/`, { waitUntil: "load" });
      await page.getByRole("button", { name: /Démarrer l.audio/i }).first().click(); await page.waitForTimeout(1500);
      await page.addStyleTag({ content: "body { padding-bottom: 500px; }" }); // room below for the short modules
      const fold = page.locator(`#mod-${key} .mr-body button`, { hasText: /^Déplier$/ }).first(); if (await fold.count()) { await fold.click(); await page.waitForTimeout(400); }
      const clip = await page.evaluate(square, key); if (!clip) throw new Error("module introuvable");
      const { data } = await (await ctx.newCDPSession(page)).send("Page.captureScreenshot", { format: "jpeg", quality: 84, captureBeyondViewport: true, clip: { ...clip, scale: 220 / clip.width } }); // always 220 pixels
      fs.writeFileSync(`public/module-thumbs/${key}.jpg`, data, "base64");
    } catch (e) { missed.push(`${key} (${String(e).slice(0, 80)})`); }
    await ctx.close();
  }
  await browser.close();
  console.log(`${keys.length - missed.length} vignettes`, missed.length ? `ECHEC ${missed.join(", ")}` : "");
  process.exit(missed.length ? 1 : 0);
})();
