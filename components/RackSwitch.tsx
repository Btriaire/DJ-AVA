// The power key of a rack unit, the same on the effects and on the EQ
export function RackSwitch({ on, color, onClick }: { on: boolean; color: string; onClick: () => void }) {
  return <button type="button" role="switch" aria-checked={on} onClick={onClick} title={on ? "En marche : clique pour contourner" : "Contourné : clique pour mettre en marche"} className="hw-btn hw-switch shrink-0" style={{ ["--led" as string]: color }}>{on ? "Marche" : "Arrêt"}</button>;
}
