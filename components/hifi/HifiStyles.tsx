"use client";
// Five other stereos, each with its own shape and its own controls. The "rack" is the chain of separate boxes of HifiView.
import { useRef } from "react";
import type { BoxId } from "@/lib/audio/hifi";
import { useFrames } from "./parts";
import type { StyleProps } from "./styleParts";
import { Receiver } from "./styles/Receiver";
import { Danish } from "./styles/Danish";
import { Blaster } from "./styles/Blaster";
import { Cabinet } from "./styles/Cabinet";
import { Tubes } from "./styles/Tubes";

const pic = (d: string, r: readonly (readonly [number, number, number])[] = []) => function Pic() { return <svg viewBox="0 0 64 40" aria-hidden="true"><path d={d} />{r.map(([x, y, q]) => <circle key={`${x} ${y} ${q}`} cx={x} cy={y} r={q} />)}</svg>; };

// id, name, what it is, front of the boxes added to it, loudspeakers that go with it (null: it has its own)
export const STYLES = [
  ["rack", "Chaîne en éléments", "1985 : CD, ampli, égaliseur, cassettes", "noir", "noyer", pic("M14 3h36v8H14zM14 12h36v9H14zM14 22h36v7H14zM14 30h36v8H14z", [[44, 16.5, 2.5]])],
  ["receiver", "Receiver", "1974 : grand cadran bleu, platine posée dessus", "noyer", "noyer", pic("M4 20h56v18H4zM8 23h48v5H8zM14 17h36v3H14z", [[50, 33, 3.5], [14, 33, 2], [21, 33, 2]])],
  ["danois", "Dalle danoise", "1978 : tout à plat, aluminium et palissandre", "danois", "panneau", pic("M2 10h60v22H2zM34 14h24v5H34zM34 23h24M34 27h24", [[18, 21, 9], [18, 21, 2]])],
  ["blaster", "Radiocassette", "1986 : portable, enceintes intégrées", "alu", null, pic("M10 12V6h44v6M4 12h56v24H4zM26 22h12v8H26zM24 16h16", [[14, 25, 7], [50, 25, 7]])],
  ["meuble", "Meuble radio", "1962 : noyer verni, tissu et œil magique", "champagne", null, pic("M4 10h56v20H4zM7 13h14v14H7zM43 13h14v14H43zM24 13h16v6H24zM9 30l-2 8M55 30l2 8M24 23h16", [])],
  ["lampes", "Ampli à lampes", "Tubes incandescents, platine et pavillons", "champagne", "pavillon", pic("M8 27h48v10H8zM10 14h9v13h-9zM45 14h9v13h-9zM23 27V15q3-5 6 0v12M34 27V15q3-5 6 0v12", [[32, 32, 3]])],
] as const satisfies readonly (readonly [string, string, string, string, BoxId | null, () => React.ReactNode])[];
export type StyleId = (typeof STYLES)[number][0];

const BODY = { receiver: Receiver, danois: Danish, blaster: Blaster, meuble: Cabinet, lampes: Tubes };
export function StyleBody({ id, ...p }: StyleProps & { id: Exclude<StyleId, "rack"> }) {
  const box = useRef<HTMLDivElement>(null), v = useRef(0), Body = BODY[id];
  // --v: how loud it is, for what glows
  useFrames(() => { const { l, r } = p.hifi.levels(), to = Math.min(1, Math.max(0, (Math.max(l, r) + 40) / 32)); v.current += (to - v.current) * 0.3; box.current?.style.setProperty("--v", v.current.toFixed(3)); }, 20);
  return <div ref={box} className="hf-style"><Body {...p} /></div>;
}
