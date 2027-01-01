// Room taken by the separated stems on the disk: measured, made lighter (WAV -> MP3), freed. demoStemSpace() checks it on fake files.
import { strict as assert } from "node:assert";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readlink,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import type { Stats } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const HASH_RE = /^[a-f0-9]{8,32}$/;

export interface Space {
  bytes: number;
  wav: number;
  songs: number;
}

function isENOENT(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "ENOENT";
}

function isHash(s: string): boolean {
  return HASH_RE.test(s);
}

function isWav(name: string): boolean {
  return name.toLowerCase().endsWith(".wav");
}

async function treeBytes(p: string): Promise<number> {
  let st: Stats;
  try {
    st = await lstat(p);
  } catch (e) {
    if (isENOENT(e)) return 0;
    throw e;
  }
  if (st.isSymbolicLink()) return 0;
  if (st.isFile()) return st.size;
  if (!st.isDirectory()) return 0;

  let names: string[];
  try {
    names = await readdir(p);
  } catch (e) {
    if (isENOENT(e)) return 0;
    throw e;
  }

  let total = 0;
  for (const name of names) {
    total += await treeBytes(join(p, name));
  }
  return total;
}

async function walkSpace(dir: string, depth: number, inHash: boolean, acc: Space): Promise<void> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (e) {
    if (isENOENT(e)) return;
    throw e;
  }

  if (depth === 1 && inHash && names.length > 0) acc.songs += 1;

  for (const name of names) {
    const p = join(dir, name);
    let st: Stats;
    try {
      st = await lstat(p);
    } catch (e) {
      if (isENOENT(e)) continue;
      throw e;
    }

    if (st.isSymbolicLink()) continue;

    if (st.isDirectory()) {
      const childInHash = depth === 0 ? isHash(name) : inHash;
      await walkSpace(p, depth + 1, childInHash, acc);
    } else if (st.isFile()) {
      acc.bytes += st.size;
      if (depth === 2 && inHash && isWav(name)) acc.wav += st.size;
    }
  }
}

export async function spaceOf(root: string): Promise<Space> {
  const acc: Space = { bytes: 0, wav: 0, songs: 0 };
  let st: Stats;
  try {
    st = await stat(root);
  } catch (e) {
    if (isENOENT(e)) return acc;
    throw e;
  }
  if (!st.isDirectory()) return acc;
  await walkSpace(root, 0, false, acc);
  return acc;
}

async function fileExistsNoFollow(p: string): Promise<boolean> {
  try {
    const st = await lstat(p);
    return st.isFile();
  } catch (e) {
    if (isENOENT(e)) return false;
    throw e;
  }
}

async function directWavs(dir: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (e) {
    if (isENOENT(e)) return [];
    throw e;
  }

  const out: string[] = [];
  for (const name of names) {
    if (!isWav(name)) continue;
    try {
      const st = await lstat(join(dir, name));
      if (st.isFile()) out.push(name);
    } catch (e) {
      if (!isENOENT(e)) throw e;
    }
  }
  out.sort();
  return out;
}

async function targetComplete(target: string, wavs: string[]): Promise<boolean> {
  let st: Stats;
  try {
    st = await lstat(target);
  } catch (e) {
    if (isENOENT(e)) return false;
    throw e;
  }
  if (!st.isDirectory()) return false;

  for (const wavName of wavs) {
    const mp3Name = `${wavName.slice(0, -4)}.mp3`;
    if (!(await fileExistsNoFollow(join(target, mp3Name)))) return false;
  }
  return true;
}

async function copyDirContents(
  src: string,
  dest: string,
  skip?: ReadonlySet<string>,
): Promise<void> {
  const names = await readdir(src);
  for (const name of names) {
    if (skip?.has(name)) continue;
    const s = join(src, name);
    const d = join(dest, name);

    let st: Stats;
    try {
      st = await lstat(s);
    } catch (e) {
      if (isENOENT(e)) continue;
      throw e;
    }

    if (st.isSymbolicLink()) {
      const link = await readlink(s);
      await symlink(link, d);
    } else if (st.isDirectory()) {
      await mkdir(d, { recursive: true });
      await copyDirContents(s, d);
    } else if (st.isFile()) {
      await copyFile(s, d);
    }
  }
}

export async function lighten(
  root: string,
  hash: string,
  encode: (wav: string, mp3: string) => Promise<void>,
): Promise<number> {
  if (!isHash(hash)) throw new Error("bad hash");

  const hashDir = join(root, hash);
  let hst: Stats;
  try {
    hst = await lstat(hashDir);
  } catch (e) {
    if (isENOENT(e)) return 0;
    throw e;
  }
  if (!hst.isDirectory()) return 0;

  const before = await treeBytes(hashDir);

  let names: string[];
  try {
    names = await readdir(hashDir);
  } catch (e) {
    if (isENOENT(e)) return 0;
    throw e;
  }
  names.sort();

  for (const name of names) {
    if (!name.includes("_wav")) continue;

    const source = join(hashDir, name);
    let sst: Stats;
    try {
      sst = await lstat(source);
    } catch (e) {
      if (isENOENT(e)) continue;
      throw e;
    }
    if (!sst.isDirectory()) continue;

    const wavs = await directWavs(source);
    if (wavs.length === 0) continue;

    const targetName = name.replace(/_wav/g, "");
    const target = join(hashDir, targetName);
    const part = join(hashDir, `${targetName}.part`);

    if (await targetComplete(target, wavs)) {
      await rm(source, { recursive: true, force: true });
      continue;
    }

    try {
      await rm(part, { recursive: true, force: true });
      await mkdir(part, { recursive: true });

      for (const wavName of wavs) {
        const stem = wavName.slice(0, -4);
        const src = join(source, wavName);
        const mp3 = join(part, `${stem}.mp3`);
        await encode(src, mp3);

        let mst: Stats;
        try {
          mst = await lstat(mp3);
        } catch (e) {
          if (isENOENT(e)) throw new Error("missing mp3");
          throw e;
        }
        if (!mst.isFile() || mst.size === 0) throw new Error("empty mp3");
      }

      await copyDirContents(source, part, new Set(wavs));
      await rm(target, { recursive: true, force: true });
      await rename(part, target);
    } catch (e) {
      await rm(part, { recursive: true, force: true }).catch(() => undefined);
      throw e;
    }

    await rm(source, { recursive: true, force: true });
  }

  const after = await treeBytes(hashDir);
  return Math.max(0, before - after);
}

export async function erase(root: string, hash: string): Promise<number> {
  if (!isHash(hash)) throw new Error("bad hash");

  const p = join(root, hash);
  try {
    await lstat(p);
  } catch (e) {
    if (isENOENT(e)) return 0;
    throw e;
  }

  const freed = await treeBytes(p);
  await rm(p, { recursive: true, force: true });
  return freed;
}

export async function demoStemSpace(): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "stemspace-"));

  const put = async (p: string, data = "x"): Promise<void> => {
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, data);
  };

  const exists = async (p: string): Promise<boolean> => {
    try {
      await lstat(p);
      return true;
    } catch (e) {
      if (isENOENT(e)) return false;
      throw e;
    }
  };

  try {
    // normal: wav -> mp3, keep json/mid, remove source
    const h1 = "aaaaaaaa";
    const v1 = join(root, h1, "fission_ultra_wav");
    await put(join(v1, "drums.wav"), "wavdrums");
    await put(join(v1, "bass.wav"), "wavbass");
    await put(join(v1, "map.json"), "{}");
    await put(join(v1, "sub", "read.mid"), "mid");

    const before1 = await spaceOf(root);
    let calls = 0;
    const enc = async (_wav: string, mp3: string): Promise<void> => {
      calls += 1;
      await mkdir(dirname(mp3), { recursive: true });
      await writeFile(mp3, "mp3");
    };

    const gained = await lighten(root, h1, enc);
    assert.ok(gained > 0);
    assert.equal(calls, 2);

    const target1 = join(root, h1, "fission_ultra");
    assert.ok(await exists(join(target1, "drums.mp3")));
    assert.ok(await exists(join(target1, "bass.mp3")));
    assert.ok(await exists(join(target1, "map.json")));
    assert.ok(await exists(join(target1, "sub", "read.mid")));
    assert.equal(await exists(v1), false);

    const after1 = await spaceOf(root);
    assert.ok(after1.bytes < before1.bytes);

    // failing encode: source intact, no .part
    const h2 = "bbbbbbbb";
    const v2 = join(root, h2, "fission_ultra_wav");
    await put(join(v2, "drums.wav"), "wavfail");
    await put(join(v2, "map.json"), "{}");

    const failing = async (_wav: string, mp3: string): Promise<void> => {
      await writeFile(mp3, "partial");
      throw new Error("encode failed");
    };

    await assert.rejects(() => lighten(root, h2, failing), /encode failed/);
    assert.ok(await exists(v2));
    assert.ok(await exists(join(v2, "drums.wav")));
    assert.ok(await exists(join(v2, "map.json")));
    assert.equal(await exists(join(root, h2, "fission_ultra.part")), false);

    // target already complete: encode never called
    const h3 = "cccccccc";
    const src3 = join(root, h3, "fission_ultra_wav");
    const dst3 = join(root, h3, "fission_ultra");
    await put(join(src3, "drums.wav"), "wav");
    await put(join(src3, "bass.wav"), "wav");
    await put(join(dst3, "drums.mp3"), "mp3");
    await put(join(dst3, "bass.mp3"), "mp3");

    let calls3 = 0;
    const enc3 = async (): Promise<void> => {
      calls3 += 1;
    };
    await lighten(root, h3, enc3);
    assert.equal(calls3, 0);
    assert.equal(await exists(src3), false);
    assert.ok(await exists(join(dst3, "drums.mp3")));

    // bad hash rejected before disk access
    await assert.rejects(() => lighten(root, "../x", enc), /bad hash/);
    await assert.rejects(() => erase(root, "../x"), /bad hash/);

    // erase one song, leave the other; spaceOf before/after
    const h4 = "dddddddd";
    const h5 = "eeeeeeee";
    await put(join(root, h4, "v", "a.json"), "aaaa");
    await put(join(root, h5, "v", "b.json"), "bbbb");

    const beforeErase = await spaceOf(root);
    const freed = await erase(root, h4);
    const afterErase = await spaceOf(root);

    assert.ok(freed > 0);
    assert.equal(await exists(join(root, h4)), false);
    assert.ok(await exists(join(root, h5)));
    assert.equal(afterErase.bytes, beforeErase.bytes - freed);
    assert.equal(afterErase.songs, beforeErase.songs - 1);
    assert.equal(await erase(root, h4), 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
