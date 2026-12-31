// Legibility on real pixels: every word of every module and view must reach 7:1 (WCAG AAA) on what is behind it.
// PW=…/playwright-core EXE=…/chrome-headless-shell PORT=3229 [ONLY=dx7,vue:Sets] [SHARD=0/2] [SKINS=berlin,rave] [PRESS=1] node scripts/perf/contrast-scan.cjs
// PRESS=1 presses each kind of key once and measures again after each. Serve a build first: node mac/server.cjs "$PWD" 3229
// Words drawn in a <canvas> are not seen.
/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script: playwright-core is loaded from a path given at run time */
const { chromium } = require(process.env.PW), fs = require("node:fs");
const all = [...fs.readFileSync("lib/moduleCatalog.ts", "utf8").matchAll(/^\s+(?:[A-Z]\("\w+", |\{ key: )"(\w+)"/gm)].map((m) => m[1]), views = ["Console", "Explorer", "Radio-AVA", "Platines", "Sets", "Hi-Fi", "Préparation", "AVA Studio"].map((v) => "vue:" + v);
const [si, sn] = (process.env.SHARD || "0/1").split("/").map(Number), keys = (process.env.ONLY ? process.env.ONLY.split(",") : [...views, ...all]).filter((_, i) => i % sn === si), skins = (process.env.SKINS || "").split(",");
const odd = keys.filter((k) => !views.includes(k) && !all.includes(k)); if (odd.length) { console.log("unknown screen", odd); process.exit(1); } // never a scan of nothing
const TEXTS = (only) => { // every word on screen: where it is, its colour, its opacity
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const g = cv.getContext("2d", { willReadFrequently: true }), memo = {};
  const rgb = (c) => memo[c] ??= (g.clearRect(0, 0, 1, 1), g.fillStyle = "#000", g.fillStyle = c, g.fillRect(0, 0, 1, 1), [...g.getImageData(0, 0, 1, 1).data]);
  const out = [], root = only ? document.querySelector("#mod-" + only) ?? document.body : document.body, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode, t = n.textContent.trim(), e = n.parentElement; if (!t || !e || /^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(e.tagName)) continue;
    if (!e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }) || e.closest("details:not([open]) > :not(summary)") || e.getBoundingClientRect().width < 2) continue; // the last one: words kept for screen readers only
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width < 2 || b.height < 4) continue;
    const x = b.x + b.width / 2, y = b.y + b.height / 2, hit = document.elementFromPoint(x, y); if (hit && !hit.contains(e) && !e.contains(hit) && y > 0 && y < innerHeight) continue;
    let o = 1, cut = false; // cut: scrolled out of its list, so not on screen
    for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p), q = p.getBoundingClientRect(); o *= Number(s.opacity); if (p !== e && s.overflow !== "visible" && (x < q.left || x > q.right || y < q.top || y > q.bottom)) cut = true; }
    if (cut) continue;
    const c = getComputedStyle(e), f = c.webkitTextFillColor || c.color, svg = e.closest("svg"); const [R, G, B, A] = rgb(svg ? c.fill : f);
    out.push({ t: t.slice(0, 30), x: b.x + scrollX, y: b.y + scrollY, w: b.width, h: b.height, fg: [R, G, B], a: (A / 255) * o, off: !!e.closest(":disabled, [aria-disabled=true], [inert]"), where: (e.closest("[class]")?.getAttribute("class") || "").slice(0, 60) });
  }
  return out;
};
const MEASURE = async ([png, texts]) => { // the same place on a picture without letters: what is really behind each word
  const im = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob()), cv = new OffscreenCanvas(im.width, im.height), g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const l1 = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, lum = ([r, g, b]) => 0.2126 * l1(r) + 0.7152 * l1(g) + 0.0722 * l1(b), bad = [], seen = new Set();
  for (const t of texts) {
    if (t.off) continue; const x = Math.max(0, Math.round(t.x)), y = Math.max(0, Math.round(t.y)), w = Math.min(im.width - x, Math.round(t.w)), h = Math.min(im.height - y, Math.round(t.h)); if (w < 1 || h < 1) continue;
    const d = g.getImageData(x, y, w, h).data, px = []; for (let i = 0; i < d.length; i += 4 * Math.max(1, Math.floor(d.length / 4000))) px.push([d[i], d[i + 1], d[i + 2]]);
    px.sort((p, q) => lum(p) - lum(q)); let worst = 99, at = null;
    for (const q of [0.12, 0.5, 0.88]) { const bg = px[Math.floor(q * (px.length - 1))], fg = t.fg.map((v, i) => v * t.a + bg[i] * (1 - t.a)), a = lum(fg), b = lum(bg), c = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (c < worst) { worst = c; at = bg; } }
    if (worst < 7) { const k = t.t + t.where; if (!seen.has(k)) { seen.add(k); bad.push({ c: worst.toFixed(1), t: t.t, fg: t.fg.map(Math.round) + (t.a < 0.99 ? "@" + t.a.toFixed(2) : ""), bg: at.join(","), w: t.where }); } }
  }
  return bad;
};
const SKIP = /^(console|explorer|radio-ava|platines|sets|pr.paration|atelier|.*pop-?up|. ?rec$|audio reset|sauver$|fermer|plein .cran|t.l.charger|exporter|importer|enregistrer le|ouvrir (un fichier|le dossier)|choisir un fichier|copier|quitter)/i.source; // leaves the page, or opens a window of the system
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EXE, args: ["--autoplay-policy=no-user-gesture-required"] }), calc = await browser.newPage(); let words = 0, presses = 0, faults = 0;
  for (const key of keys) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), page = await ctx.newPage(), mod = all.includes(key), told = new Set(); page.setDefaultTimeout(20000);
    page.on("pageerror", (x) => { faults++; console.log(`${key} | page error | ${String(x).slice(0, 200)}`); });
    await page.route("**/*", (r) => { const q = r.request(), u = new URL(q.url()); return u.hostname === "localhost" && (q.method() === "GET" || !u.pathname.startsWith("/api/")) ? r.continue() : r.abort(); });
    await page.addInitScript(([k, list]) => { localStorage.setItem("djsynth.stemjam.v1", "1"); localStorage.setItem("djsynth.djfx.v1", "1"); localStorage.setItem("djsynth.modules.v1", JSON.stringify(Object.fromEntries(list.map((x) => [x, x === k])))); }, [key, all]);
    try {
      await page.goto(`http://localhost:${process.env.PORT || 3229}/`, { waitUntil: "load" });
      const start = page.getByRole("button", { name: /Démarrer l.audio/i }).first(); if (await start.count()) await start.click(); await page.waitForTimeout(700);
      if (!mod) { await page.getByRole("button", { name: new RegExp("^" + key.slice(4), "i") }).first().click(); await page.waitForTimeout(900); }
      let tall = mod ? 6000 : 1000;
      await page.addStyleTag({ content: "html[data-nu] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; } html[data-nu] ::placeholder { color: transparent !important; } html[data-nu] svg text, html[data-nu] svg tspan { fill: transparent !important; stroke: none !important; } html *, html *::before, html *::after { transition: none !important; animation-duration: 0s !important; }" });
      const once = async () => {
        const need = mod ? 0 : Math.min(9000, await page.evaluate(() => document.documentElement.scrollHeight)); // a page grows when a key opens something: the window follows, for a full page picture would resize what is as high as the window
        if (need > tall) { tall = need; await page.setViewportSize({ width: 1440, height: tall }); await page.waitForTimeout(300); }
        const box = await page.evaluate(([k, m, tall]) => { const r = ((m && document.getElementById("mod-" + k)) || document.querySelector("main") || document.body).getBoundingClientRect(); return { x: Math.max(0, r.x + scrollX), y: Math.max(0, r.y + scrollY), width: Math.max(1, r.width), height: Math.max(1, Math.min(tall - (m ? 0 : r.y), r.height)) }; }, [key, mod, tall]);
        const texts = await page.evaluate(TEXTS, mod ? key : ""); await page.evaluate(() => { document.documentElement.dataset.nu = "1"; });
        const png = (await page.screenshot({ fullPage: mod, clip: box })).toString("base64"); await page.evaluate(() => { delete document.documentElement.dataset.nu; }); words += texts.length;
        return calc.evaluate(MEASURE, [png, texts.filter((t) => t.x >= box.x && t.y >= box.y && t.y < box.y + box.height && t.x < box.x + box.width).map((t) => ({ ...t, x: t.x - box.x, y: t.y - box.y }))]);
      };
      const look = async (skin, after) => {
        const name = (x) => x.t.replace(/[0-9]+/g, "#") + x.w + x.fg + skin; let bad = (await once()).filter((x) => !told.has(name(x)));
        if (bad.length) { await page.waitForTimeout(350); const again = new Set((await once()).map(name)); bad = bad.filter((x) => again.has(name(x))); } // a pad that flashes is not a fault
        for (const x of bad) if (!told.has(name(x))) { told.add(name(x)); faults++; console.log([key, skin || "-", x.c, x.t, `${x.fg} on ${x.bg}`, x.w, after].join(" | ")); }
      };
      for (const skin of skins) {
        if (skin) await page.evaluate((v) => { for (const e of [...document.querySelectorAll("[id^=mod-]"), document.querySelector(".zoom-zone")?.closest(".contents")].filter(Boolean)) e.dataset.rs = v; }, skin);
        await look(skin, "at rest");
      }
      for (let i = 0; process.env.PRESS && i < 70; i++) {
        const last = await page.evaluate(([k, m, skip]) => {
          const seen = (window.__seen ??= new Set()), row = (window.__row ??= new Map());
          for (const e of ((m && document.getElementById("mod-" + k)) || document.querySelector("main") || document.body).querySelectorAll("button, [role=tab], [role=radio], [role=switch], summary")) {
            if (e.disabled || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest("[inert]")) continue;
            const n = (e.getAttribute("aria-label") || e.textContent || e.title || "").trim().replace(/\s+/g, " ").slice(0, 40), sig = String(e.className).slice(0, 60) + n.replace(/[0-9]+/g, "#"), r = row.get(e.parentElement) ?? 0;
            if (new RegExp(skip, "i").test(n) || seen.has(sig) || r >= 3) continue; // three keys of a row are enough
            seen.add(sig); row.set(e.parentElement, r + 1); e.click(); return n || "?";
          }
          return null;
        }, [key, mod, SKIP]);
        if (last === null) break; presses++; await page.waitForTimeout(70); await look(skins.at(-1), "after " + last);
      }
    } catch (x) { faults++; console.log(`${key} | failed | ${String(x).replace(/\s+/g, " ").slice(0, 300)}`); }
    await ctx.close();
  }
  console.log(`end: ${keys.length} screens, ${words} words, ${presses} presses, ${faults} to look at`); await browser.close();
})();
