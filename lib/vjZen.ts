export const ZEN: Record<string, string> = {
  aurore: `
// three slow aurora curtains over a black sky
float auroraLine(float x, float i) {
  float t = uFlow * 0.05;
  float y = -0.32 + i * 0.23;
  y += 0.070 * sin(x * 0.85 + t * 1.3 + i * 1.7);
  y += 0.045 * sin(x * 1.65 - t * 0.9 + i * 2.3);
  y += 0.035 * sin(x * 2.80 + t * 0.7 + i * 0.8);
  y += (fbm(vec2(x * 1.15 + i * 3.7, t * 0.6 + i * 5.1)) - 0.5) * 0.14;
  return y;
}

vec3 scene(vec2 uv, vec2 p) {
  vec3 col = pal(0.0);

  // sparse faint stars: about 60 visible cells over the sky
  vec2 sp = p * 5.0 + vec2(0.0, 0.3);
  vec2 id = floor(sp);
  vec2 f = fract(sp) - 0.5;
  vec2 so = (vec2(hash(id + 1.7), hash(id + 5.3)) - 0.5) * 0.55;
  float sd = length(f - so);
  float starOn = (hash(id + 9.1) > 0.61) ? 1.0 : 0.0;
  float star = (1.0 - smoothstep(0.0, 0.030, sd)) * starOn;
  float sb = 0.10 + 0.10 * hash(id + 12.3);
  col += pal(0.72) * star * sb;

  // continuous curtains
  vec3 auro = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float y0 = auroraLine(p.x, fi);
    float d = p.y - y0;
    float body = (d >= 0.0) ? exp(-d * 2.6) : exp(d * 55.0);
    float fold = fi * 37.0 + 0.8 * sin(uFlow * 0.05 + fi * 1.9);
    float ray = 0.55 + 0.45 * noise(vec2(p.x * 14.0 + fold, uFlow * 0.1));
    float t = clamp(d / 0.9, 0.0, 1.0);
    vec3 c = mix(pal(0.85), pal(0.4), t);
    auro += c * body * ray * (0.82 - 0.10 * fi);
  }
  col += auro;

  // black hills in the lower fifth
  float hill = -0.61 + 0.055 * sin(p.x * 1.45 + 0.8)
             + 0.040 * (fbm(vec2(p.x * 1.25 + 4.0, 1.7)) - 0.5)
             + 0.020 * sin(p.x * 3.1 + 2.0);
  float hmask = 1.0 - smoothstep(hill - 0.004, hill + 0.004, p.y);
  col = mix(col, pal(0.0), hmask);

  col *= 0.94 + 0.06 * uBass;
  return clamp(col, 0.0, 1.5);
}
`,
  brume: `vec3 scene(vec2 uv, vec2 p){
  float t = uFlow * 0.025;
  float light = 0.97 + 0.06 * uBass;
  float breath = 1.0 + 0.05 * (uMid - 0.5);
  // night sky
  vec3 col = pal(0.02 + 0.14 * smoothstep(-0.2, 0.9, p.y));
  // low soft moon
  vec2 mp = p - vec2(0.42, 0.08);
  float md = length(mp);
  float moon = 1.0 - smoothstep(0.10, 0.16, md);
  float glow = exp(-md * md * 9.0);
  col += pal(0.85) * (moon * 0.85 + glow * 0.35);
  // drifting mist
  float mist = fbm(vec2(p.x * 1.5 + t * 1.6, p.y * 2.0 - t * 0.4));
  // six misty hill layers, far to near
  for (int i = 0; i < 6; i++) {
    float z = float(i) / 5.0;
    float baseY = mix(-0.12, -0.78, z);
    float amp = mix(0.07, 0.16, z) * breath;
    float freq = mix(1.4, 3.2, z);
    float drift = t * mix(0.7, 1.8, z) + float(i) * 3.7;
    float ridge = baseY + amp * (noise(vec2(p.x * freq + drift, 2.3 + float(i) * 1.9)) - 0.5) * 2.0;
    float mask = 1.0 - smoothstep(ridge - 0.018, ridge + 0.018, p.y);
    float haze = 0.35 + 0.5 * mist;
    vec3 layerCol = pal(0.08 + 0.34 * (1.0 - z) * (0.55 + 0.45 * haze));
    col = mix(col, layerCol, mask * (0.65 + 0.30 * z));
  }
  // low mist veil
  col += pal(0.30) * mist * 0.08;
  return min(col * light, vec3(1.5));
}`,
  encre: `vec3 scene(vec2 uv, vec2 p){
  float t = uFlow * 0.025;
  float light = 0.97 + 0.06 * uBass;
  float breath = 1.0 + 0.05 * (uMid - 0.5);
  vec2 q = p * (1.6 * breath);
  // slow domain warp
  vec2 w = vec2(fbm(q + vec2(0.0, t)), fbm(q + vec2(5.2, 1.3) - vec2(t, 0.0)));
  w = w * 2.0 - vec2(1.0);
  vec2 r = q + w * 0.85;
  // ink density: sparse dark plumes
  float ink = fbm(r + vec2(t * 0.7, -t * 0.4));
  ink = smoothstep(0.50, 0.78, ink);
  // fine filaments from a warped contour field
  float fld = fbm(r * 2.3 + vec2(-t * 1.1, t * 0.6));
  float fil = 1.0 - smoothstep(0.0, 0.035, abs(fld - 0.52));
  fil *= smoothstep(0.30, 0.65, fbm(r * 0.9 + vec2(4.0)));
  // deep water ground
  vec3 col = pal(0.015 + 0.04 * noise(p * 1.3 + vec2(2.0)));
  vec3 inkCol = pal(0.12 + 0.30 * ink);
  col = mix(col, inkCol, ink * 0.75);
  col += pal(0.55) * fil * 0.18 * (0.6 + 0.4 * ink);
  return min(col * light, vec3(1.5));
}`,
  lac: `vec3 scene(vec2 uv, vec2 p){
  float t = uFlow * 0.03;
  float light = 0.97 + 0.06 * uBass;
  float breath = 1.0 + 0.04 * (uMid - 0.5);
  float horizon = 0.05 + 0.01 * sin(uFlow * 0.04);
  // sky and low moon
  vec3 col = pal(0.02 + 0.10 * smoothstep(horizon, 1.0, p.y));
  vec2 mp = p - vec2(0.32, 0.28);
  float md = length(mp);
  float moon = 1.0 - smoothstep(0.09, 0.14, md);
  float glow = exp(-md * md * 10.0);
  col += pal(0.8) * (moon * 0.9 + glow * 0.28);
  // horizon mist line
  float mist = fbm(vec2(p.x * 2.0 + t * 1.8, 0.7));
  float hline = exp(-abs(p.y - horizon) * 45.0);
  col += pal(0.35) * hline * (0.25 + 0.35 * mist);
  // perspective water and tiny ripples
  float wmask = 1.0 - smoothstep(horizon - 0.006, horizon + 0.006, p.y);
  float depth = max(horizon - p.y, 0.0);
  float z = 1.0 / (depth + 0.06);
  vec2 wp = vec2(p.x * z * 0.45, z * 0.35 + t * 0.6);
  float rip = fbm(wp * vec2(4.0, 7.0) + vec2(0.0, t * 1.3));
  float rip2 = 0.5 + 0.5 * sin(wp.y * 18.0 + p.x * 12.0 * z + t * 2.0);
  rip = 0.65 * rip + 0.35 * rip2;
  vec3 water = pal(0.03 + 0.10 * (1.0 - min(depth, 1.0)) + 0.05 * rip);
  // broken moon reflection under the moon
  float rx = abs(p.x - 0.32) / (0.09 * breath + 0.25 * depth);
  float refl = exp(-rx * rx) * smoothstep(0.0, 0.12, depth);
  float broken = smoothstep(0.35, 0.65, rip + 0.25 * sin(p.y * 60.0 + t * 3.0));
  water += pal(0.75) * refl * broken * 0.55;
  col = mix(col, water, wmask);
  return min(col * light, vec3(1.5));
}`,
  galets: `
// seven floating stones, raymarched ellipsoids with soft min
const vec3 STONE_C[7] = vec3[7](
  vec3(-1.25, -0.02, 0.10),
  vec3(-0.55,  0.38, -0.18),
  vec3( 0.10, -0.12, 0.16),
  vec3( 0.82,  0.30, -0.08),
  vec3( 1.36, -0.22, 0.12),
  vec3(-0.12,  0.58, -0.30),
  vec3( 0.65, -0.38, 0.02)
);

const vec3 STONE_R[7] = vec3[7](
  vec3(0.32, 0.25, 0.28),
  vec3(0.26, 0.20, 0.24),
  vec3(0.36, 0.27, 0.30),
  vec3(0.30, 0.22, 0.26),
  vec3(0.24, 0.19, 0.22),
  vec3(0.22, 0.17, 0.20),
  vec3(0.26, 0.18, 0.24)
);

vec3 gC[7];
vec3 gR[7];

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float stoneMap(vec3 q) {
  float d = 10.0;
  for (int i = 0; i < 7; i++) {
    vec3 v = q - gC[i];
    vec3 r = gR[i];
    vec3 u = v / r;
    float de = (length(u) - 1.0) * min(r.x, min(r.y, r.z));
    d = smin(d, de, 0.085);
  }
  return d;
}

vec3 stoneNormal(vec3 q) {
  float e = 0.0022;
  float d0 = stoneMap(q);
  vec3 n = vec3(
    stoneMap(q + vec3(e, 0.0, 0.0)) - d0,
    stoneMap(q + vec3(0.0, e, 0.0)) - d0,
    stoneMap(q + vec3(0.0, 0.0, e)) - d0
  );
  return normalize(n + vec3(1e-6));
}

vec3 scene(vec2 uv, vec2 p) {
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    gR[i] = STONE_R[i];
    gC[i] = STONE_C[i] + vec3(
      0.030 * sin(uFlow * 0.09 + fi * 1.3),
      0.045 * sin(uFlow * 0.16 + fi * 1.7),
      0.100 * cos(uFlow * 0.12 + fi * 2.3)
    );
  }

  // orthographic camera, slightly tilted down to reveal the ground
  vec3 rd = normalize(vec3(0.0, -0.22, -1.0));
  vec3 ro = vec3(p.x, p.y + 0.66, 3.0);
  float planeY = -0.68;
  float tG = (planeY - ro.y) / rd.y;
  float tMax = min(tG, 6.0);

  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 40; i++) {
    vec3 q = ro + rd * t;
    float d = stoneMap(q);
    if (d < 0.0015) { hit = true; break; }
    t += max(d * 0.85, 0.002);
    if (t > tMax) break;
  }

  vec3 L = normalize(vec3(-0.75, 0.45, 0.55));
  vec3 V = normalize(vec3(0.0, 0.22, 1.0));
  vec3 col = pal(0.0);

  if (hit) {
    vec3 q = ro + rd * t;
    vec3 n = stoneNormal(q);
    float ndl = dot(n, L);
    float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
    wrap = pow(wrap, 1.35);
    float rim = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 6.0);
    float tone = 0.040 + 0.62 * wrap + 0.30 * rim;
    col = pal(clamp(tone, 0.0, 1.0));
  } else {
    vec3 qg = ro + rd * tG;

    // soft contact shadow blobs under the stones
    float sh = 0.0;
    for (int i = 0; i < 7; i++) {
      vec3 c = gC[i];
      vec3 r = gR[i];
      float gap = max(c.y - r.y - planeY, 0.0);
      vec2 sc = c.xz + vec2(-L.x, -L.z) * (gap * 0.35);
      float rad = max(r.x, r.z) + 0.12 + gap * 0.35;
      float dd = length(qg.xz - sc);
      float si = 1.0 - smoothstep(rad * 0.25, rad * 1.35, dd);
      si *= exp(-gap * 0.8);
      sh = max(sh, si);
    }

    float fade = exp(-max(tG - 1.5, 0.0) * 0.55);
    float grain = noise(qg.xz * 2.2 + vec2(uFlow * 0.01, 0.0));
    float gt = (0.055 + 0.020 * grain) * fade * (1.0 - 0.88 * sh);
    col = pal(clamp(gt, 0.0, 1.0));
  }

  col *= 0.94 + 0.06 * uBass;
  return clamp(col, 0.0, 1.5);
}
`,
  dune: `
// sand relief with 26 anti-aliased contour lines
float duneHeight(vec2 p) {
  vec2 d = p * vec2(0.95, 1.55);
  d += vec2(uFlow * 0.012, uFlow * 0.004);

  vec2 w = vec2(
    fbm(d * 0.85 + vec2(1.7, 0.3)),
    fbm(d * 0.85 + vec2(5.2, 4.1))
  );
  d += (w - 0.5) * 1.25;
  return fbm(d);
}

vec3 scene(vec2 uv, vec2 p) {
  float e = 0.003;
  float h0 = duneHeight(p);
  float hx = duneHeight(p + vec2(e, 0.0));
  float hy = duneHeight(p + vec2(0.0, e));
  vec2 grad = vec2(hx - h0, hy - h0) / e;

  // side light from the height gradient
  vec3 n = normalize(vec3(-grad.x * 0.45, 1.0, -grad.y * 0.45));
  vec3 L = normalize(vec3(-0.65, 0.55, 0.45));
  float shade = clamp(dot(n, L), 0.0, 1.0);
  shade = pow(shade, 1.10);

  float crest = smoothstep(0.18, 0.82, h0);
  float tone = 0.015
             + 0.55 * shade * (0.25 + 0.75 * crest)
             + 0.08 * h0;

  // regular contour lines, 1.5 px anti-aliased with fwidth
  float band = h0 * 26.0;
  float aa = max(fwidth(band), 1e-4);
  float dl = abs(fract(band) - 0.5);
  float line = 1.0 - smoothstep(0.0, 1.5 * aa, dl);

  tone = mix(tone, 0.82, line * 0.70);

  vec3 col = pal(clamp(tone, 0.0, 1.0));
  col *= 0.94 + 0.06 * uBass;
  return clamp(col, 0.0, 1.5);
}
`
};
