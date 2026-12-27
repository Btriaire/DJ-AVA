// The catalogue holds together: every chain step names a real tool and real parameters, defaults sit inside their range
import { CELL_TOOLS, CHAINS, defaults, toolById } from "./cellOps";

export function cellOpsTest(): string[] {
  const fails: string[] = [];
  const ids = new Set<string>();
  for (const t of CELL_TOOLS) {
    if (ids.has(t.id)) fails.push(`duplicate tool ${t.id}`);
    ids.add(t.id);
    for (const p of t.params) if (p.def < p.min || p.def > p.max || p.min >= p.max) fails.push(`${t.id}.${p.key} default out of range`);
    if (Object.keys(defaults(t)).length !== t.params.length) fails.push(`${t.id} defaults`);
  }
  for (const c of CHAINS) for (const s of c.steps) {
    const t = toolById(s.tool);
    if (!t) { fails.push(`chain ${c.id}: unknown tool ${s.tool}`); continue; }
    for (const k of Object.keys(s.p)) if (!t.params.some((p) => p.key === k)) fails.push(`chain ${c.id}: ${s.tool} has no parameter ${k}`);
  }
  if (CELL_TOOLS.filter((t) => t.group === "voix").length < 15) fails.push("at least 15 voice tools");
  return fails;
}
