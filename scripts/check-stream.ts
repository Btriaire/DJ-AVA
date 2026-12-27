// A song whose download is cut on the way must end in an error (never be kept as a whole one); a complete one must pass. A false yt-dlp plays both cases.
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "stream-")), fake = join(dir, "yt-dlp"), n = 44100 * 2 * 20, wav = Buffer.alloc(44 + n);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + n, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(44100, 24); wav.writeUInt32LE(88200, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n, 40);
writeFileSync(join(dir, "a.wav"), wav);
writeFileSync(fake, `#!/bin/sh\ncase "$*" in *cut*) head -c 900000 "${dir}/a.wav"; exit 1;; *) cat "${dir}/a.wav";; esac\n`);
chmodSync(fake, 0o755);
process.env.YT_DLP_PATH = fake;
void (async () => {
  const { pipeMp3 } = await import("../lib/youtube");
  const read = async (what: string) => { let size = 0; try { for await (const c of pipeMp3(["--", what]) as unknown as AsyncIterable<Uint8Array>) size += c.length; return size; } catch { return "error"; } };
  const [whole, cut] = await Promise.all([read("whole"), read("cut")]);
  rmSync(dir, { recursive: true, force: true });
  if (typeof whole !== "number" || whole < 300_000 || cut !== "error") { console.error("check-stream", { whole, cut }); process.exit(1); }
  console.log("check-stream ok", whole);
})();
