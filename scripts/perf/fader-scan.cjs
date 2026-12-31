// Opens every module and every view alone, finds all their faders and checks each one is whole: not cut by its panel, not covered, reachable by the mouse, named.
// Then takes each cap with the mouse and pulls it: it must stay under the pointer, to half a step.
// PW = path of playwright-core, EXE = a headless Chromium, PORT, SHARD=i/n, ONLY = a,b, SHOTS = a folder for one picture per screen, WAV = an audio file for deck A whose stems are already made (STEMS_CACHE_DIR).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a plain Node script: playwright-core is loaded from a path given at run time
const { chromium } = require(process.env.PW);
// eslint-disable-next-line @typescript-eslint/no-require-imports -- same
const fs = require("node:fs");
const all = [...fs.readFileSync("lib/moduleCatalog.ts", "utf8").matchAll(/^\s+(?:[A-Z]\("\w+", |\{ key: )"(\w+)"/gm)].map((m) => m[1]);
const views = ["Console", "Explorer", "Radio-AVA", "Platines", "Sets", "Préparation", "AVA Studio"].map((v) => `vue:${v}`);
const [si, sn] = (process.env.SHARD || "0/1").split("/").map(Number);

// what hides faders until it is pressed, by module
const press = {
  eq: [/^faders/i], studio: [/^Step FX$/], drums: [/Remplacer la batterie/i], remix: [/^(Batterie|BAT|Drums).*scène 1|scène 1.*(Batterie|BAT|Drums)/i],
  rhythm: [/Ajouter au deck A/i, /^Réglages$/, /Réglages fins/, /Composer une liaison/i],
  sets: [/^Sets/, /Essai/, /Régler le mix/, /^Enchaînements/], assistant: [/^Préparation/, /Un set existant/, (p) => p.locator("select", { hasText: "Essai" }).last().selectOption({ index: 1 }), /^Suivant/, /Calculer l.ordre/, /^Suivant/],
  ace: [/^AVA Studio/, /^ACE Music Studio$/, (p) => p.locator(".lg-song").first().click(), (p) => p.waitForTimeout(2500)], table: [/^AVA Studio/, /^ACE Music Studio$/, (p) => p.locator(".lg-song").first().click(), (p) => p.waitForTimeout(2500), /^Table de mixage$/], roll: [/^AVA Studio/, /^ACE Music Studio$/, (p) => p.locator(".lg-song").first().click(), (p) => p.waitForTimeout(2500), /^Piano roll$/], // with MUSIC_STUDIO_DIR = a test folder that holds a song, and no STEMS_CACHE_DIR (the studio is closed on the server)
  cellules: [/^Sauver la cellule 1 \(/, /^AVA Studio/, /^Ouvrir Boucle/, /^Dynamique$/i, /^(Compresseur|Gate|Saturation|Transitoires|Limiteur)/i],
};
const base = { cellules: "samplepad" }; // the module these scenes start from
const keys = (process.env.ONLY ? process.env.ONLY.split(",") : [...views, "telephone", ...Object.keys(press).filter((k) => !all.includes(k)), ...all]).filter((_, i) => i % sn === si);

const look = () => {
  const out = [], seen = window.__faders();
  for (const e of seen) {
    window.__center(e);
    const r = e.getBoundingClientRect(), up = r.height > r.width, name = (e.getAttribute("aria-label") || e.closest("label")?.textContent || (e.id && document.querySelector(`label[for="${e.id}"]`)?.textContent) || "").trim().slice(0, 40), bad = [];
    if (!name && !e.querySelector("[aria-label]")) bad.push("sans nom");
    if ((up ? r.height : r.width) < 48 && e.dataset.spring === undefined) bad.push(`course courte ${Math.round(up ? r.height : r.width)}`);
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const c = getComputedStyle(p), q = p.getBoundingClientRect();
      if (c.overflowX !== "visible" && (r.left < q.left - 1 || (r.right > q.right + 1 && p.scrollWidth <= p.clientWidth + 1))) bad.push("coupé en largeur");
      if (c.overflowY !== "visible" && (r.top < q.top - 1 || (r.bottom > q.bottom + 1 && p.scrollHeight <= p.clientHeight + 1))) bad.push("coupé en hauteur");
    }
    let over = "";
    const hits = [0.12, 0.5, 0.88].filter((k) => { const h = document.elementFromPoint(up ? r.left + r.width / 2 : r.left + r.width * k, up ? r.top + r.height * k : r.top + r.height / 2), ok = h === e || e.contains(h); if (!ok) over = `${h?.tagName.toLowerCase()}.${String(h?.className?.baseVal ?? h?.className).slice(0, 50)} à ${k}`; return ok; }).length;
    if (hits < 3 && getComputedStyle(e).pointerEvents !== "none" && !e.closest('[inert], [aria-disabled="true"]')) bad.push(`recouvert ${3 - hits}/3 par ${over}`);
    // text under the cap: another box with words of its own crossing the fader
    for (const t of (e.closest("section, article, .hw-recess, div[class]")?.parentElement ?? document).querySelectorAll("span, b, small, label, button, output, p")) {
      if (t.contains(e) || e.contains(t) || !t.offsetParent || ![...t.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const g = document.createRange(); g.selectNodeContents(t); const q = g.getBoundingClientRect(), w = Math.min(q.right, r.right) - Math.max(q.left, r.left), h = Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top);
      if (w > 2 && h > 3) { bad.push(`touche « ${t.textContent.trim().slice(0, 18)} » (${Math.round(w)}x${Math.round(h)})`); break; }
    }
    out.push({ name, box: `${Math.round(r.width)}x${Math.round(r.height)}`, bad: [...new Set(bad)] });
  }
  return out;
};

// where the cap is and how far one step carries it, for the n-th fader on screen
const cap = (n) => {
  const e = window.__faders()[n];
  if (!e || e.disabled || e.dataset.spring !== undefined || getComputedStyle(e).pointerEvents === "none" || e.closest("[inert]")) return null;
  window.__center(e);
  const r = e.getBoundingClientRect(), up = r.height > r.width, long = up ? r.height : r.width, c = getComputedStyle(e), hand = e.querySelector(".fd-cap");
  const g = document.createElement("i"); g.style.cssText = "position:absolute;width:var(--cap-len)"; (e.matches("input") ? e.parentElement : e).append(g);
  g.style.setProperty("--cap-len", c.getPropertyValue("--cap-len")); const len = g.getBoundingClientRect().width; g.remove();
  const min = Number(e.min || 0), max = Number(e.max || 100), p = hand ? null : (Number(e.value) - min) / (max - min), k = hand?.getBoundingClientRect();
  const at = hand ? (up ? k.top + k.height / 2 : k.left + k.width / 2) : up ? r.bottom - len / 2 - (long - len) * p : r.left + len / 2 + (long - len) * p;
  return { up, at, side: up ? r.left + r.width / 2 : r.top + r.height / 2, lo: (up ? r.top : r.left) + len / 2, run: long - len, step: hand ? 0.08 * (long - len) : ((Number(e.step) || 1) / (max - min)) * (long - len), value: e.value ?? e.getAttribute("aria-valuenow"), name: (e.getAttribute("aria-label") || e.closest("label")?.textContent || "?").trim().slice(0, 30) };
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EXE, args: ["--autoplay-policy=no-user-gesture-required"] });
  let total = 0, wrong = 0, pulled = 0;
  const known = new Set(); // the decks are on every screen: tell each fault once
  for (const key of keys) {
    if (/^(ace|table|roll)$/.test(key) && !process.env.MUSIC_STUDIO_DIR) continue; // never on the user's own songs
    const ctx = await browser.newContext(key === "telephone" ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true } : { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(([k, list]) => {
      window.__center = (e) => { e.scrollIntoView({ block: "center", behavior: "instant" }); if (e.getBoundingClientRect().top < 90) scrollBy({ top: -200, behavior: "instant" }); }; // away from the bar that sticks to the top
      window.__faders = () => [...document.querySelectorAll('input[type="range"], .fd-hand')].filter((e) => e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0 && !e.closest("details:not([open]) > :not(summary)"));
      localStorage.setItem("djsynth.stemjam.v1", "1"); localStorage.setItem("djsynth.djfx.v1", "1");
      localStorage.setItem("djsynth.modules.v1", JSON.stringify(Object.fromEntries(list.map((x) => [x, x === k]))));
      localStorage.setItem("djsynth.library.v1", JSON.stringify({ tracks: ["Un", "Deux", "Trois"].map((name, i) => ({ id: `t${i}`, name, durationSec: 200, bpm: 120 + i, key: "8A", addedAt: 1 })), playlists: [{ id: "p0", name: "Essai", trackIds: ["t0", "t1", "t2"], transitionSec: 12 }] }));
    }, [base[key] ?? key, all]);
    if (key === "telephone") await ctx.addInitScript(() => { // the mix this phone is linked to
      const d = (name, f) => ({ name, on: true, bpm: 124, at: 0.4, stems: true, mode: null, f });
      window.EventSource = class { constructor() { setTimeout(() => this.onmessage({ data: JSON.stringify({ app: true, m: { xf: 0.5, hasGel: true, busy: "", d: { A: d("Un", [0.8, 0.5, 0.5, 0.6, 0.5]), B: d("Deux", [0.6, 0.5, 0.5, 0.5, 0.5]) } } }) }), 50); } close() {} };
    });
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
    await page.route("**/api/**", (r) => {
      if (key === "telephone") return r.fulfill({ json: { ok: true } });
      const u = r.request().url(); return (process.env.WAV && /stems\/separate/.test(u) && !/prefetch/.test(u)) || (r.request().method() === "GET" && !/download|youtube|yt|radio|search/i.test(u)) ? r.continue() : r.abort(); }); // the stems of WAV exist: nothing is computed
    await page.route((u) => u.hostname !== "localhost", (r) => r.abort());
    try {
      await page.goto(`http://localhost:${process.env.PORT || 3219}/${key === "telephone" ? "telephone#essai" : ""}`, { waitUntil: "load" });
      const start = page.getByRole("button", { name: /Démarrer l.audio/i }).first();
      if (await start.count()) await start.click();
      await page.waitForTimeout(900);
      if (key.startsWith("vue:")) { await page.getByRole("button", { name: new RegExp(`^${key.slice(4)}`, "i") }).first().click(); await page.waitForTimeout(900); }
      if (process.env.WAV && key !== "telephone") {
        const i = await page.evaluate(() => [...document.querySelectorAll("input[type=file]")].findIndex((x) => /Vers une playlist/i.test(x.closest("label,div")?.innerText ?? ""))); // deck A's own input
        await page.locator("input[type=file]").nth(i).setInputFiles(process.env.WAV);
        await page.waitForTimeout(2500);
        await page.getByRole("button", { name: /^stems$/i }).first().click();
        await page.getByRole("button", { name: /^stems$/i, pressed: true }).first().waitFor({ timeout: 20000 });
        await page.waitForTimeout(1500);
      }
      for (const name of press[key] ?? []) { if (typeof name === "function") { await name(page); await page.waitForTimeout(400); continue; } const b = page.getByRole("button", { name }).or(page.getByRole("radio", { name })).or(page.getByRole("tab", { name })).or(page.locator("summary", { hasText: name })).first(); if ((await b.count()) && (await b.isEnabled())) { await b.click(); await page.waitForTimeout(400); } else console.log(`   bouton absent ou éteint, il faut peut-être des stems (WAV) : ${name}`); }
      const list = await page.evaluate(look), bad = list.filter((x) => x.bad.length && !known.has(JSON.stringify(x)));
      total += list.length; wrong += bad.length; bad.forEach((x) => known.add(JSON.stringify(x)));
      const fresh = list.filter((x) => !known.has(`vu ${x.name} ${x.box}`)); fresh.forEach((x) => known.add(`vu ${x.name} ${x.box}`));
      console.log(`${key} : ${list.length} curseurs${fresh.length ? `, nouveaux : ${fresh.map((x) => `${x.name || "?"} ${x.box}`).join(", ")}` : ""}${errors.length ? ` ERREURS ${JSON.stringify(errors)}` : ""}${bad.length ? `\n   ${bad.map((b) => `${b.name || "?"} [${b.box}] ${b.bad.join(", ")}`).join("\n   ")}` : ""}`);
      if (process.env.PULL) for (let n = 0; n < list.length; n++) {
        const id = `tiré ${list[n].name} ${list[n].box}`;
        if (known.has(id)) continue; // the decks again
        known.add(id);
        for (const goal of [0.3, 0.7]) {
          const a = await page.evaluate(cap, n);
          if (!a || a.run < 20) break;
          const to = a.lo + a.run * goal, xy = (v) => (a.up ? [a.side, v] : [v, a.side]);
          await page.mouse.move(...xy(a.at)); await page.mouse.down(); await page.mouse.move(...xy((a.at + to) / 2)); await page.mouse.move(...xy(to)); await page.waitForTimeout(40);
          const b = await page.evaluate(cap, n), off = b ? Math.abs(b.at - to) : 999;
          await page.mouse.up(); await page.waitForTimeout(key === "telephone" ? 350 : 30); // a quicker second press is a double tap: back to rest
          if (off > Math.max(2, a.step / 2 + 1.5)) { wrong++; console.log(`   ${a.name} ne suit pas la souris : ${off.toFixed(1)} px d'écart (pas de ${a.step.toFixed(1)} px)`); }
          else pulled++;
        }
      }
      if (process.env.SHOTS && (list.length || press[key])) { await page.waitForTimeout(200); await page.screenshot({ path: `${process.env.SHOTS}/${key.replace("vue:", "vue-")}.png`, fullPage: true }); }
    } catch (e) { console.log(`${key} ECHEC ${String(e).slice(0, 160)}`); }
    await ctx.close();
  }
  console.log(`total ${total} curseurs, ${pulled} tirages justes, ${wrong} à revoir`);
  await browser.close();
})();
