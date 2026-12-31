// Finds the controls a real click cannot reach (something covers them) and the buttons that do nothing at all when pressed:
// no change on the page, no sound node touched, nothing stored, no request, no dialog. PW, EXE, PORT, WAV, SHARD=i/n, ONLY=a,b as in ui-scan.cjs
/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script */
const { chromium } = require(process.env.PW);
const fs = require("node:fs");
const src = fs.readFileSync("lib/moduleCatalog.ts", "utf8");
const all = [...src.matchAll(/^\s+(?:[A-Z]\("\w+", |\{ key: )"(\w+)"/gm)].map((m) => m[1]);
const views = ["Radio-AVA", "Platines", "Sets", "Préparation", "AVA Studio"];
let keys = process.env.ONLY ? process.env.ONLY.split(",") : ["(base)", ...all, ...views];
const [si, sn] = (process.env.SHARD || "0/1").split("/").map(Number);
keys = keys.filter((_, i) => i % sn === si);
function spy() { // every trace a working button can leave
  window.__n = 0; window.__what = "";
  const hit = (w) => { window.__n++; window.__what ||= w; };
  const wrap = (o, k, w) => { const f = o?.[k]; if (typeof f === "function") o[k] = function (...a) { hit(w); return f.apply(this, a); }; };
  for (const k of ["setValueAtTime", "setTargetAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "cancelScheduledValues"]) wrap(AudioParam.prototype, k, "param");
  wrap(AudioNode.prototype, "connect", "node"); wrap(AudioNode.prototype, "disconnect", "node"); wrap(AudioScheduledSourceNode.prototype, "start", "start"); wrap(AudioScheduledSourceNode.prototype, "stop", "stop");
  wrap(MessagePort.prototype, "postMessage", "port"); wrap(Storage.prototype, "setItem", "store"); wrap(window, "fetch", "fetch"); wrap(HTMLInputElement.prototype, "click", "file"); wrap(HTMLAnchorElement.prototype, "click", "link"); wrap(HTMLElement.prototype, "focus", "focus"); wrap(Element.prototype, "scrollIntoView", "scroll"); wrap(Element.prototype, "scrollTo", "scroll");
  for (const k of ["alert", "confirm", "prompt", "open"]) wrap(window, k, k);
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EXE, args: ["--autoplay-policy=no-user-gesture-required"] });
  const visible = (page) => page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent).map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 60)));
  let base = [];
  const open = async (key) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: false });
    await ctx.addInitScript(spy);
    await ctx.addInitScript(([k, list]) => {
      if (sessionStorage.__seeded) return;
      sessionStorage.__seeded = "1";
      localStorage.setItem("djsynth.stemjam.v1", "1"); localStorage.setItem("djsynth.djfx.v1", "1");
      localStorage.setItem("djsynth.modules.v1", JSON.stringify(Object.fromEntries(list.map((x) => [x, x === k]))));
    }, [key, all]);
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(String(e.stack || e).slice(0, 260)));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text().slice(0, 260)); });
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    page.on("popup", (p) => p.close().catch(() => {}));
    page.on("filechooser", () => {});
    await page.route("**/api/**", (r) => (r.request().method() === "GET" && !/download|youtube|yt|radio|search|stream/i.test(r.request().url()) ? r.continue() : r.abort()));
    if (process.env.STEMS) { // STEMS=<cached hash>: the loaded file is given the stems of that song, so the stem modules really work
      const own = require("node:crypto").createHash("sha1").update(fs.readFileSync(process.env.WAV)).digest("hex").slice(0, 16);
      const NAMES = { htdemucs: ["drums", "bass", "other", "vocals"], htdemucs_6s: ["drums", "bass", "other", "vocals", "guitar", "piano"] };
      await page.route("**/api/analyze", (r) => r.continue());
      await page.route("**/api/stems/**", (r) => {
        const u = new URL(r.request().url()), model = NAMES[u.searchParams.get("model")] ? u.searchParams.get("model") : "htdemucs";
        if (u.pathname.endsWith("/separate")) return r.fulfill({ json: { hash: own, model, stems: NAMES[model], cached: true } });
        for (const k of ["ultra", "wav", "denoise"]) u.searchParams.delete(k);
        u.searchParams.set("model", model);
        return r.continue({ url: u.href.replaceAll(own, process.env.STEMS) });
      });
    }
    await page.route((u) => u.hostname !== "localhost", (r) => r.abort());
    await page.goto(`http://localhost:${process.env.PORT || 3219}/`, { waitUntil: "load" });
    const start = page.getByRole("button", { name: /Démarrer l.audio/i }).first();
    if (await start.count()) await start.click();
    await page.waitForTimeout(1000);
    if (process.env.WAV) {
      const i = await page.evaluate(() => [...document.querySelectorAll("input[type=file]")].findIndex((x) => /^BOUCLE/.test(x.closest("label,div")?.innerText ?? "")));
      if (i >= 0) await page.locator("input[type=file]").nth(i).setInputFiles(process.env.WAV).catch(() => {});
      await page.waitForTimeout(2500);
      if (process.env.STEMS) {
        await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.offsetParent && /^\W*STEMS\b/.test(b.innerText.trim()) && !/SÉLECTION/.test(b.innerText))?.click());
        await page.waitForTimeout(6000);
        await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.offsetParent && /^\W*PLAY/.test(b.innerText.trim()))?.click());
        await page.waitForTimeout(1500);
      }
    }
    if (views.includes(key)) { await page.evaluate((v) => [...document.querySelectorAll("button")].find((b) => b.offsetParent && b.innerText.trim() === v)?.click(), key); await page.waitForTimeout(1200); }
    return { ctx, page, errors };
  };
  { const b = await open("__none__"); base = await visible(b.page); await b.ctx.close(); }
  for (const key of keys) {
    let s;
    try {
      s = await open(key);
      const { page, errors } = s, left = key === "(base)" ? [] : [...base], mine = [];
      (await visible(page)).forEach((t, i) => { const j = left.indexOf(t); if (j >= 0) left.splice(j, 1); else mine.push(i); });
      const covered = await page.evaluate(async (idx) => {
        const v = [...document.querySelectorAll("button")].filter((b) => b.offsetParent);
        window.__mine = idx.map((i) => v[i]);
        const roots = window.__mine, name = (e) => (e.getAttribute("aria-label") || e.title || e.textContent || e.tagName).trim().replace(/\s+/g, " ").slice(0, 40), out = [];
        const extra = [...document.querySelectorAll('input:not([type=file]):not([type=hidden]),select,[role=switch],[role=slider],[role=button],[role=tab]')].filter((e) => e.offsetParent && !roots.includes(e));
        for (const e of [...roots, ...extra]) {
          if (e.disabled || getComputedStyle(e).pointerEvents === "none") continue;
          e.scrollIntoView({ block: "center", inline: "center" });
          const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || getComputedStyle(e).opacity === "0") continue;
          const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          if (!h || (h !== e && !e.contains(h) && !h.closest("label")?.contains(e))) out.push(`${name(e)} <= ${h ? h.tagName + "." + String(h.className?.baseVal ?? h.className).slice(0, 50) : "hors écran"}`);
        }
        scrollTo(0, 0);
        return [...new Set(out)].slice(0, 12);
      }, mine);
      const dead = [];
      for (let i = 0; i < Math.min(mine.length, 160); i++) {
        const r = await page.evaluate(async (k) => {
          const b = window.__mine[k];
          if (!b?.isConnected || b.disabled || !b.offsetParent) return null;
          const seen = new Set(), noisy = new Set(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
          let into = noisy;
          const mo = new MutationObserver((l) => l.forEach((m) => into.add(m.target)));
          mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
          const n0 = window.__n; await wait(45); const idle = window.__n - n0;
          into = seen; window.__what = ""; const n1 = window.__n, y = scrollY;
          b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true })); b.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
          b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, isPrimary: true })); b.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); b.click();
          await wait(55); mo.disconnect();
          const did = window.__n - n1 > idle || [...seen].some((t) => !noisy.has(t)) || scrollY !== y;
          return did ? null : (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 45) + (b.title ? ` [${b.title.slice(0, 60)}]` : "") + (b.getAttribute("aria-pressed") === "true" || /hw-btn-on/.test(b.className) ? " (déjà actif)" : "");
        }, i).catch(() => null);
        if (r) dead.push(r);
      }
      console.log(JSON.stringify({ key, buttons: mine.length, covered, dead: [...new Set(dead)].slice(0, 25), errors: [...new Set(errors)].slice(0, 4) }));
    } catch (e) { console.log(JSON.stringify({ key, scanFailed: String(e).slice(0, 200) })); }
    await s?.ctx.close().catch(() => {});
  }
  await browser.close();
})();
