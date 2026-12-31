import { ZEN } from "./vjZen";
import { PEAK } from "./vjPeak";

export interface SceneInfo { id: string; name: string; mood: "zen" | "groove" | "peak"; }

export const SCENES: SceneInfo[] = [
  { id: "aurore", name: "Aurore", mood: "zen" },
  { id: "brume", name: "Brume", mood: "zen" },
  { id: "encre", name: "Encre", mood: "zen" },
  { id: "lac", name: "Lac", mood: "zen" },
  { id: "galets", name: "Galets", mood: "zen" },
  { id: "dune", name: "Dune", mood: "zen" },
  { id: "rubans", name: "Rubans", mood: "groove" },
  { id: "grille", name: "Horizon", mood: "groove" },
  { id: "anneaux", name: "Anneaux", mood: "groove" },
  { id: "prisme", name: "Prisme", mood: "groove" },
  { id: "trame", name: "Trame", mood: "groove" },
  { id: "tunnel", name: "Tunnel", mood: "peak" },
  { id: "cristal", name: "Cristal", mood: "peak" },
  { id: "eclats", name: "Éclats", mood: "peak" }
];

// linear light, from almost black to light: the scenes stay dark and their lights stand out; two hues each
export const PALETTES: { id: string; name: string; c: number[][] }[] = [
  { id: "lagon", name: "Lagon", c: [[0.001, 0.004, 0.012], [0.0, 0.05, 0.14], [0.0, 0.42, 0.58], [0.72, 1.0, 0.9]] },
  { id: "nuit", name: "Nuit", c: [[0.001, 0.001, 0.01], [0.008, 0.02, 0.16], [0.05, 0.22, 0.95], [0.75, 0.9, 1.0]] },
  { id: "foret", name: "Forêt", c: [[0.001, 0.005, 0.003], [0.0, 0.05, 0.035], [0.05, 0.36, 0.16], [0.88, 1.0, 0.6]] },
  { id: "corail", name: "Corail", c: [[0.004, 0.003, 0.012], [0.01, 0.05, 0.12], [0.75, 0.07, 0.12], [1.0, 0.86, 0.72]] },
  { id: "nacre", name: "Nacre", c: [[0.003, 0.004, 0.006], [0.03, 0.045, 0.06], [0.3, 0.36, 0.4], [1.0, 0.97, 0.92]] },
  { id: "menthe", name: "Menthe glacée", c: [[0.001, 0.005, 0.006], [0.0, 0.07, 0.07], [0.02, 0.62, 0.42], [0.85, 1.0, 0.97]] },
  { id: "aube", name: "Aube", c: [[0.002, 0.003, 0.012], [0.02, 0.04, 0.12], [0.62, 0.2, 0.28], [1.0, 0.93, 0.68]] },
  { id: "encre", name: "Encre de Chine", c: [[0.0, 0.0, 0.0], [0.02, 0.02, 0.02], [0.32, 0.32, 0.32], [1.0, 1.0, 1.0]] },
];

export interface Look {
  t: number; flow: number; bass: number; mid: number; high: number;
  hit: number; beat: number; bar: number; bars: number; energy: number;
  calm: number; build: number; blend: number;
}

export const HEAD: string = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;
uniform float uT;
uniform float uFlow;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uHit;
uniform float uBeat;
uniform float uBar;
uniform float uBars;
uniform float uEnergy;
uniform float uCalm;
uniform float uBuild;
uniform float uMix;
uniform vec3 uPal[4];
uniform sampler2D uSpec;
out vec4 o;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = rot(0.63) * p * 2.03;
    a *= 0.5;
  }
  return s;
}
vec3 pal(float x) {
  x = clamp(x, 0.0, 1.0) * 3.0;
  int i = int(min(floor(x), 2.0));
  float f = x - float(i);
  return mix(uPal[i], uPal[i + 1], smoothstep(0.0, 1.0, f));
}
float spec(float x) {
  return texture(uSpec, vec2(clamp(x, 0.0, 1.0), 0.5)).r;
}
`;

const VERT: string = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const MAIN: string = `
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (2.0 * gl_FragCoord.xy - uRes) / uRes.y;
  vec3 c = scene(uv, p);
  vec2 q = uv * 2.0 - 1.0;
  c *= 1.0 - 0.35 * smoothstep(0.4, 1.3, length(q));
  float g = hash(gl_FragCoord.xy + vec2(fract(uT) * 91.7, fract(uT * 1.37) * 57.3)) - 0.5;
  c = max(c, 0.0);
  c = c / (1.0 + c * 0.35);
  c = pow(c, vec3(1.0 / 2.2)) + g * 0.012; // after the curve: before it, the grain shows in the blacks
  o = vec4(c, uMix);
}`;

export function fragmentOf(id: string): string {
  const src = ZEN[id] ?? PEAK[id];
  if (src === undefined) throw new Error(`unknown scene: ${id}`);
  return HEAD + src + MAIN;
}

interface Prog {
  program: WebGLProgram;
  uRes: WebGLUniformLocation | null;
  uT: WebGLUniformLocation | null;
  uFlow: WebGLUniformLocation | null;
  uBass: WebGLUniformLocation | null;
  uMid: WebGLUniformLocation | null;
  uHigh: WebGLUniformLocation | null;
  uHit: WebGLUniformLocation | null;
  uBeat: WebGLUniformLocation | null;
  uBar: WebGLUniformLocation | null;
  uBars: WebGLUniformLocation | null;
  uEnergy: WebGLUniformLocation | null;
  uCalm: WebGLUniformLocation | null;
  uBuild: WebGLUniformLocation | null;
  uMix: WebGLUniformLocation | null;
  uPal: WebGLUniformLocation | null;
  uSpec: WebGLUniformLocation | null;
}

export class Scenes {
  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;
  private tex: WebGLTexture;
  private programs: Map<string, Prog>;
  private spec: Uint8Array;
  private palFlat: Float32Array[];
  private cur: string | null = null;
  private curPal = 0;
  private prev: string | null = null;
  private prevPal = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const vao = gl.createVertexArray();
    if (!vao) throw new Error("vao");
    this.vao = vao;
    const tex = gl.createTexture();
    if (!tex) throw new Error("texture");
    this.tex = tex;
    this.programs = new Map();
    this.spec = new Uint8Array(64);
    this.palFlat = PALETTES.map((p) => {
      const a = new Float32Array(12);
      for (let i = 0; i < 4; i++) {
        const c = p.c[i]!;
        a[i * 3] = c[0]!;
        a[i * 3 + 1] = c[1]!;
        a[i * 3 + 2] = c[2]!;
      }
      return a;
    });
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 1, 0, gl.RED, gl.UNSIGNED_BYTE, this.spec);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(vao);
    gl.bindVertexArray(null);
  }

  private normPal(i: number): number {
    const n = PALETTES.length;
    return ((Math.trunc(i) % n) + n) % n;
  }

  private compileShader(type: number, src: string, id: string): WebGLShader {
    const gl = this.gl;
    const sh = gl.createShader(type);
    if (!sh) throw new Error(`${id}: shader creation failed`);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) ?? "compile failed";
      gl.deleteShader(sh);
      throw new Error(`${id}: ${log}`);
    }
    return sh;
  }

  private compile(id: string): Prog {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, VERT, id);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fragmentOf(id), id);
    const program = gl.createProgram();
    if (!program) throw new Error(`${id}: program creation failed`);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? "link failed";
      gl.deleteProgram(program);
      throw new Error(`${id}: ${log}`);
    }
    const loc = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
    return {
      program,
      uRes: loc("uRes"), uT: loc("uT"), uFlow: loc("uFlow"), uBass: loc("uBass"),
      uMid: loc("uMid"), uHigh: loc("uHigh"), uHit: loc("uHit"), uBeat: loc("uBeat"),
      uBar: loc("uBar"), uBars: loc("uBars"), uEnergy: loc("uEnergy"),
      uCalm: loc("uCalm"), uBuild: loc("uBuild"), uMix: loc("uMix"),
      uPal: loc("uPal[0]"), uSpec: loc("uSpec")
    };
  }

  private getProgram(id: string): Prog {
    let p = this.programs.get(id);
    if (!p) {
      p = this.compile(id);
      this.programs.set(id, p);
    }
    return p;
  }

  private fillBands(spectrum: Uint8Array): void {
    const out = this.spec;
    const n = spectrum.length;
    if (n <= 1) { out.fill(0); return; }
    const top = Math.max(2, Math.min(n, Math.floor(n * 0.7) + 1));
    for (let i = 0; i < 64; i++) {
      const a = Math.pow(top, i / 64);
      const b = Math.pow(top, (i + 1) / 64);
      let i0 = Math.floor(a);
      if (i0 < 1) i0 = 1;
      if (i0 > n - 1) i0 = n - 1;
      let i1 = Math.floor(b);
      if (i1 <= i0) i1 = i0 + 1;
      if (i1 > n) i1 = n;
      let sum = 0;
      for (let j = i0; j < i1; j++) sum += spectrum[j] ?? 0;
      out[i] = Math.round(sum / (i1 - i0));
    }
  }

  private drawScene(id: string, pal: number, k: Look, w: number, h: number, mix: number): void {
    const gl = this.gl;
    const p = this.getProgram(id);
    gl.useProgram(p.program);
    gl.uniform2f(p.uRes, w, h);
    gl.uniform1f(p.uT, k.t);
    gl.uniform1f(p.uFlow, k.flow);
    gl.uniform1f(p.uBass, k.bass);
    gl.uniform1f(p.uMid, k.mid);
    gl.uniform1f(p.uHigh, k.high);
    gl.uniform1f(p.uHit, k.hit);
    gl.uniform1f(p.uBeat, k.beat);
    gl.uniform1f(p.uBar, k.bar);
    gl.uniform1f(p.uBars, k.bars);
    gl.uniform1f(p.uEnergy, k.energy);
    gl.uniform1f(p.uCalm, k.calm);
    gl.uniform1f(p.uBuild, k.build);
    gl.uniform1f(p.uMix, mix);
    gl.uniform3fv(p.uPal, this.palFlat[pal]!);
    gl.uniform1i(p.uSpec, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  show(id: string, palette: number): void {
    const pal = this.normPal(palette);
    if (this.cur === null) {
      this.cur = id;
      this.curPal = pal;
      this.prev = null;
      this.prevPal = pal;
      return;
    }
    if (id !== this.cur || pal !== this.curPal) {
      this.prev = this.cur;
      this.prevPal = this.curPal;
      this.cur = id;
      this.curPal = pal;
    }
  }

  draw(k: Look, spectrum: Uint8Array, w: number, h: number): void {
    if (this.cur === null) return;
    const gl = this.gl;
    this.fillBands(spectrum);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RED, gl.UNSIGNED_BYTE, this.spec);
    gl.viewport(0, 0, w, h);
    gl.bindVertexArray(this.vao);
    if (this.prev !== null && k.blend < 1) {
      gl.disable(gl.BLEND);
      this.drawScene(this.prev, this.prevPal, k, w, h, 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.drawScene(this.cur, this.curPal, k, w, h, k.blend);
    } else {
      this.prev = null;
      gl.disable(gl.BLEND);
      this.drawScene(this.cur, this.curPal, k, w, h, 1);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    const gl = this.gl;
    for (const p of this.programs.values()) gl.deleteProgram(p.program);
    this.programs.clear();
    gl.deleteTexture(this.tex);
    gl.deleteVertexArray(this.vao);
  }
}

export function selfTest(): void {
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const s of SCENES) {
    if (ids.has(s.id)) throw new Error(`duplicate scene id: ${s.id}`);
    if (names.has(s.name)) throw new Error(`duplicate scene name: ${s.name}`);
    ids.add(s.id);
    names.add(s.name);
    if (!(s.id in ZEN) && !(s.id in PEAK)) throw new Error(`missing source: ${s.id}`);
  }
  const keys = new Set<string>([...Object.keys(ZEN), ...Object.keys(PEAK)]);
  for (const k of keys) if (!ids.has(k)) throw new Error(`source without scene: ${k}`);

  const pids = new Set<string>();
  const pnames = new Set<string>();
  for (const p of PALETTES) {
    if (pids.has(p.id)) throw new Error(`duplicate palette id: ${p.id}`);
    if (pnames.has(p.name)) throw new Error(`duplicate palette name: ${p.name}`);
    pids.add(p.id);
    pnames.add(p.name);
    if (p.c.length !== 4) throw new Error(`palette ${p.id}: need 4 colours`);
    let last = -Infinity;
    for (let i = 0; i < 4; i++) {
      const c = p.c[i];
      if (!c || c.length !== 3) throw new Error(`palette ${p.id}: colour ${i} needs 3 values`);
      for (let j = 0; j < 3; j++) {
        const v = c[j];
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) {
          throw new Error(`palette ${p.id}: value out of range`);
        }
      }
      const lum = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
      if (!(lum > last + 1e-6)) throw new Error(`palette ${p.id}: not dark to light`);
      last = lum;
    }
  }

  for (const s of SCENES) {
    const src = fragmentOf(s.id);
    const mains = src.match(/\bvoid\s+main\s*\(/g);
    const scenes = src.match(/\bvec3\s+scene\s*\(/g);
    if (!mains || mains.length !== 1) throw new Error(`fragmentOf ${s.id}: main count`);
    if (!scenes || scenes.length !== 1) throw new Error(`fragmentOf ${s.id}: scene count`);
  }
}
