"use client";
import { useEffect, useState } from "react";
import qrcode from "qrcode-generator";
import type { DJEngine } from "@/lib/audio/engine";
import { remote } from "@/lib/audio/remote";
import { HwFrame, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./github.css";

function Qr({ text }: { text: string }) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg className="tel-qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="Code à scanner avec le téléphone" shapeRendering="crispEdges"><path d={d} fill="oklch(0.1 0 0)" /></svg>;
}
export function PhonePanel({ engine }: { engine: DJEngine }) {
  const m = remote(engine);
  const [, setN] = useState(0);
  const [pick, setPick] = useState(0);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 500); return () => clearInterval(id); }, []);
  const url = m.urls[pick] ?? m.urls[0], state = m.phones ? `${m.phones} téléphone${m.phones > 1 ? "s" : ""} connecté${m.phones > 1 ? "s" : ""}` : "Aucun téléphone connecté";
  return (
    <HwFrame label="Téléphone">
      <HwTop title="Téléphone"><span role="status" className="text-[12px] text-ok">{state}</span></HwTop>
      <div className="tel-row">
        {url ? <Qr key={url} text={url} /> : <div className="tel-qr" />}
        <div className="flex min-w-0 flex-col items-start gap-2">
          <p>Ouvre l&apos;appareil photo du téléphone et vise ce code. Le téléphone doit être sur le même Wi-Fi que ce Mac. Rien à installer.</p>
          <p>Tu y trouves la lecture, le mixeur, les stems et une surface d&apos;effets à jouer au doigt.</p>
          {url && <code>{url}</code>}
          <div className="flex flex-wrap gap-2">
            <HwButton label="Nouveau code" title="Les téléphones déjà connectés sont coupés" onClick={() => { void m.open(); setPick(0); }} />
            {m.urls.length > 1 && <HwButton label="Autre réseau" title="Si la page ne s'ouvre pas : ce Mac est sur plusieurs réseaux" onClick={() => setPick((pick + 1) % m.urls.length)} />}
          </div>
          <p className="text-warn">{m.message || "Qui a ce code peut piloter ton mix : ne le montre pas en public. Fermer le module coupe tout."}</p>
        </div>
      </div>
    </HwFrame>
  );
}
