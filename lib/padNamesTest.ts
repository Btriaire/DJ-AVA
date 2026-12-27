// Fixed contract of the pad names: cleaned, kept per song, follow a sample across pads, empty = automatic again, bounded
import { MAX_NAME, PadNameBook, cleanName, sampleId } from "./padNames";

export function padNamesTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };

  check(cleanName("  Kick   énorme \n") === "Kick énorme" && cleanName("") === "" && cleanName("   ") === "", "cleaned: spaces collapsed, trimmed");
  check(cleanName("a".repeat(80)).length === MAX_NAME && !cleanName("ab ".repeat(30)).endsWith(" "), "bounded, no trailing space");
  check(sampleId("drums", 12.3456) === "drums@12.35" && sampleId("bass", Number.NaN) === "bass@0.00", "a sample is its stem and its start");

  const a = new PadNameBook(store);
  check(a.stemName("h1", "drums", "Batterie") === "Batterie" && a.sampleName("h1", "drums", 4, "Boucle") === "Boucle", "no name yet: the automatic one");
  check(a.renameStem("h1", "drums", "  Les futs ") && a.stemName("h1", "drums", "Batterie") === "Les futs", "a stem renamed");
  check(a.renameSample("h1", "bass", 8.004, "Ligne grave") && a.sampleName("h1", "bass", 8.0, "x") === "Ligne grave", "a sample renamed, found by its start to 10 ms");
  check(a.sampleName("h1", "bass", 9, "x") === "x" && a.sampleName("h2", "bass", 8, "x") === "x" && a.stemName("h2", "drums", "B") === "B", "other samples and other songs untouched");

  // kept between sessions
  const b = new PadNameBook(store);
  check(b.stemName("h1", "drums", "Batterie") === "Les futs" && b.sampleName("h1", "bass", 8, "x") === "Ligne grave", "saved and read back");

  // an empty name puts the automatic one back
  check(b.renameStem("h1", "drums", "  ") && b.stemName("h1", "drums", "Batterie") === "Batterie", "empty = automatic again");
  check(!b.renameStem("", "drums", "x") && !b.renameSample("", "drums", 1, "x"), "no song, no name");

  // bounded to the last 60 songs
  const c = new PadNameBook(store);
  for (let i = 0; i < 75; i++) c.renameStem(`song${i}`, "drums", `n${i}`);
  const d = new PadNameBook(store);
  check(d.stemName("song74", "drums", "B") === "n74" && d.stemName("song10", "drums", "B") === "B" && d.stemName("song20", "drums", "B") === "n20", "the last 60 songs are kept");

  // a corrupt or missing store does not break it
  const bad = new PadNameBook({ getItem: () => "{not json", setItem: () => { throw new Error("full"); } });
  check(bad.renameStem("h", "drums", "x") && bad.stemName("h", "drums", "B") === "x", "corrupt storage, full storage: still works in memory");
  check(new PadNameBook(null).renameSample("h", "bass", 1, "y"), "no storage at all");
  return fails;
}
