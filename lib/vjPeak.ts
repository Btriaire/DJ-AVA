export const PEAK: Record<string, string> = {
  rubans: `
vec3 scene(vec2 uv, vec2 p){
  float t = uFlow;
  vec3 col = pal(0.03 + 0.05 * uv.y) * 0.5;
  float w0 = 0.085 + 0.085 * uBass;            // ribbon width follows bass
  float hit = 0.9 + 0.2 * uHit;
  for(int i = 0; i < 5; i++){
    float fi = float(i);
    float par = 0.6 + 0.14 * fi;
    float x = p.x * (1.0 + 0.25 * uBuild) + t * 0.12 * par + fi * 2.3;  // uBuild tightens the waves
    float yc = (fi - 2.0) * 0.30 + 0.15 * sin(x * 1.7) + 0.06 * sin(x * 3.4 + fi * 1.3);
    float sl = 0.255 * cos(x * 1.7) + 0.204 * cos(x * 3.4 + fi * 1.3);   // slope -> fold shading
    float ww = w0 * (0.65 + 0.65 * spec(0.08 + 0.2 * fi)) * (0.92 + 0.05 * fi);
    float u = clamp((p.y - yc) / ww, -1.0, 1.0);
    float m = 1.0 - smoothstep(0.86, 1.0, abs(u));
    float body = 0.30 + 0.55 * (1.0 - u * u);   // satin cross-section
    float fold = 0.5 + 0.5 * sin(sl * 3.5 + u * 2.2);
    float gl = clamp(1.0 - abs(u - 0.28), 0.0, 1.0);
    gl = gl * gl * gl * gl;                     // soft specular streak
    float v = body * 0.62 + fold * 0.24 + gl * 0.55 * hit;
    v *= 1.0 - 0.30 * min(abs(sl), 1.0);        // shadow on steep folds
    col = mix(col, pal(clamp(0.12 + 0.42 * v + 0.05 * fi, 0.0, 1.0)) * (0.30 + 0.85 * v), m);
  }
  return col;
}`,
  grille: `
// Height field: flat road, mountains at the sides
float gHeight(vec2 xz) {
    float side = smoothstep(0.55, 1.15, abs(xz.x));
    float n = noise(vec2(xz.x * 0.85, xz.y * 0.55));
    float sp = spec(clamp(abs(xz.x) * 0.32 + 0.05, 0.0, 1.0));
    return side * (0.42 + 0.55 * n + 0.45 * sp * side);
}
// Thin anti-aliased grid lines
float gGrid(vec2 q, float t) {
    vec2 f = fract(q * 1.6);
    vec2 d = min(f, 1.0 - f) / 1.6;
    float w = 0.005 + 0.0018 * t;
    float s = 0.006 + 0.0024 * t;
    vec2 l = 1.0 - smoothstep(w, w + s, d);
    return max(l.x, l.y);
}
vec3 scene(vec2 uv, vec2 p) {
    vec3 ro = vec3(0.0, 0.36, uFlow * 1.25);
    vec3 rd = normalize(vec3(p.x * 0.92, p.y * 0.62 - 0.03, 1.0));
    float t = 0.06;
    float hit = 0.0;
    vec3 hp = vec3(0.0);
    for (int i = 0; i < 56; i++) {
        vec3 q = ro + rd * t;
        float h = gHeight(q.xz);
        if (q.y < h) { hit = 1.0; hp = q; break; }
        t += clamp((q.y - h) * 0.6 + 0.06, 0.05, 0.45);
        if (t > 14.0) break;
    }
    vec3 col = pal(0.0);
    if (hit > 0.5) {
        float road = 1.0 - smoothstep(0.55, 0.85, abs(hp.x));
        float grid = gGrid(hp.xz, t) * road;
        float fade = exp(-t * 0.12);
        float gain = 1.0 + 0.15 * uHit;
        col = pal(0.015 + 0.02 * noise(hp.xz * 3.0));
        vec3 lineCol = pal(0.78 + 0.16 * clamp(uBass, 0.0, 1.0));
        col += lineCol * grid * fade * (0.85 + 0.15 * uBass) * gain;
        float mountain = smoothstep(0.02, 0.35, hp.y);
        col += pal(0.05 + 0.04 * mountain) * mountain * 0.55;
    } else {
        float horizon = 0.06;
        float sunR = 0.24 * (1.0 + 0.18 * clamp(uBass, 0.0, 1.0));
        vec2 sc = vec2(0.0, horizon + 0.02);
        float sd = length(p - sc);
        float disk = 1.0 - smoothstep(sunR - 0.008, sunR + 0.008, sd);
        float above = smoothstep(horizon - 0.008, horizon + 0.012, p.y);
        float band = smoothstep(0.12, 0.22, abs(fract((p.y - horizon) * 13.0) - 0.5));
        disk *= above * mix(0.12, 1.0, band);
        float glow = exp(-max(sd - sunR, 0.0) * 6.0) * 0.12 * above;
        col += pal(0.82 + 0.12 * clamp(uBass, 0.0, 1.0)) * disk * (0.78 + 0.22 * uBass);
        col += pal(0.35) * glow;
    }
    return min(col, vec3(1.5));
}
`,
  anneaux: `
vec3 scene(vec2 uv, vec2 p){
  float asp = uRes.x / uRes.y;
  vec2 q = p / vec2(asp, 1.0);
  float r = length(q);
  float a = atan(q.y, q.x);
  vec3 col = pal(0.02) * 0.45;
  float bR = uBeat * 1.05;                      // light ring running outward each beat
  for(int i = 0; i < 24; i++){
    float fi = float(i);
    float x = (fi + 0.5) / 24.0;
    float sp = spec(x);
    float R = x * (0.94 + 0.10 * uBass);
    float bend = 0.040 * sp * sin(a * 3.0 + fi * 0.6 + uFlow * 0.9);
    float d = abs(r - R - bend);
    float w = 0.0026 + 0.0016 * uBuild;         // uBuild tightens the rings
    float e = d / w;
    float line = exp(-e * e);
    float dB = r - bR;
    float boost = 1.0 + 2.4 * exp(-dB * dB * 120.0);
    col += pal(clamp(0.26 + 0.55 * x + 0.24 * sp, 0.0, 1.0)) * line
         * (0.18 + 0.55 * sp) * boost * (0.9 + 0.2 * uHit) * 0.45;
  }
  float dB = r - bR;
  col += pal(0.55) * exp(-dB * dB * 26.0) * (0.08 + 0.06 * uHit);
  return col;
}`,
  prisme: `
vec3 scene(vec2 uv, vec2 p){
  float asp = uRes.x / uRes.y;
  float t = uFlow;
  vec3 col = pal(0.035) * 0.42;
  float N = 7.0;
  float cx = (p.x / (2.0 * asp) + 0.5) * N;
  float ci = floor(cx);
  float f = fract(cx);
  float aa = max(fwidth(f), 1e-4);
  float gap = 0.07 + 0.03 * uBuild;             // uBuild closes the gaps
  float m = smoothstep(gap, gap + aa, f) * (1.0 - smoothstep(1.0 - gap - aa, 1.0 - gap, f));
  float e = abs(f - 0.5) * 2.0;                 // 0 centre .. 1 edge of the bar
  float bend = (f - 0.5) * (0.40 + 0.25 * uBuild);
  float bx = p.x + bend + ci * 0.11;            // refracted look-up
  float split = 0.018 * e * e + 0.003;          // colour split grows at the edges
  vec2 qa = vec2(bx * 0.62, p.y * 0.55 - t * 0.09 + ci * 0.23);
  float g0 = fbm(qa + vec2(0.0, t * 0.05));
  float g1 = fbm(qa + vec2(split, 0.0) + vec2(0.0, t * 0.05));
  float g2 = fbm(qa - vec2(split, 0.0) + vec2(0.0, t * 0.05));
  vec3 gc = vec3(pal(g1).r, pal(g0).g, pal(g2).b);
  float shade = 0.55 + 0.40 * e * e + 0.15 * uHit;
  float hd = (f - 0.22) / 0.10;
  float gloss = exp(-hd * hd) * (0.35 + 0.25 * uMid);   // soft reflection streak
  float dark = 1.0 - 0.55 * smoothstep(0.85, 1.0, e);
  col = mix(col, gc * shade * dark + pal(0.80) * gloss * 0.35, m);
  return col;
}`,
  trame: `
vec3 scene(vec2 uv, vec2 p) {
    // 34 cells across the height, grid rotated by 20 degrees
    float cell = 2.0 / 34.0;
    vec2 q = rot(0.34906585) * p;
    vec2 g = q / cell;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 qc = (id + 0.5) * cell;
    float d = length(qc);
    // Moving wave: two sines, fbm, spectrum, beat ring
    float w = 0.36;
    w += 0.23 * sin(d * 8.5 - uFlow * 2.1);
    w += 0.17 * sin(d * 15.5 + uFlow * 1.3 + 1.7);
    w += 0.26 * (fbm(qc * 2.6 + vec2(0.0, uFlow * 0.45)) - 0.5);
    w += 0.20 * (spec(clamp(d * 0.35 + 0.05, 0.0, 1.0)) - 0.5);
    float ring = sin(d * 22.0 - uBeat * 6.2831853);
    w += 0.10 * ring * (0.35 + 0.65 * uEnergy);
    w = clamp(w, 0.0, 1.0);
    float r = 0.05 + 0.37 * w;
    float dist = length(f);
    float aa = 0.035;
    float dotMask = 1.0 - smoothstep(r - aa, r + aa, dist);
    float tone = 0.04 + 0.94 * smoothstep(0.20, 0.90, (r - 0.05) / 0.37);
    vec3 col = pal(0.0);
    float gain = 1.0 + 0.15 * uHit;
    col += pal(tone) * dotMask * gain;
    return min(col, vec3(1.5));
}
`,
  tunnel: `
float tuRoundBox(vec2 q, float size, float corner) {
    vec2 b = abs(q) - vec2(size - corner);
    return length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - corner;
}
vec3 scene(vec2 uv, vec2 p) {
    vec3 col = pal(0.0);
    float gain = 1.0 + 0.15 * uHit;
    for (int i = 0; i < 14; i++) {
        float fi = float(i);
        float z = fract(fi / 14.0 + uFlow * 0.06);
        float size = 1.6 / (z * 7.0 + 0.25);
        float ang = fi * 0.17 + z * 0.9;
        vec2 q = rot(ang) * p;
        float corner = size * 0.18;
        float d = tuRoundBox(q, size, corner);
        float ad = abs(d);
        float w = 0.006 + 0.012 * min(size, 1.2);
        float core = 1.0 - smoothstep(0.0, w, ad);
        float glow = exp(-ad / (w * 5.0));
        float fade = exp(-z * 2.4);
        float accent = (mod(fi, 4.0) < 0.5) ? (0.75 + 0.55 * uBeat) : 0.55;
        float frame = (core + 0.22 * glow) * fade * accent;
        vec3 fc = pal(0.70 + 0.25 * (1.0 - z));
        col += fc * frame;
    }
    return min(col * gain, vec3(1.5));
}
`,
  cristal: `
vec3 cRotY(vec3 v, float a) {
    float c = cos(a), s = sin(a);
    return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}
vec3 cRotX(vec3 v, float a) {
    float c = cos(a), s = sin(a);
    return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
}
float cBox(vec3 q, vec3 b) {
    vec3 d = abs(q) - b;
    return length(max(d, 0.0)) + min(max(d.x, max(d.y, d.z)), 0.0);
}
// max(octahedron, rotated box), slowly turning on two axes
float cMap(vec3 q) {
    q = cRotY(q, uFlow * 0.21);
    q = cRotX(q, uFlow * 0.15 + 0.35);
    float oct = (abs(q.x) + abs(q.y) + abs(q.z) - 1.0) * 0.57735027;
    vec3 bq = cRotY(q, 0.72);
    bq = cRotX(bq, 0.51);
    float box = cBox(bq, vec3(0.62, 0.56, 0.62));
    return max(oct, box);
}
vec3 cNormal(vec3 q) {
    float e = 0.008;
    vec2 k = vec2(1.0, -1.0);
    vec3 n = k.xyy * cMap(q + k.xyy * e) +
             k.yyx * cMap(q + k.yyx * e) +
             k.yxy * cMap(q + k.yxy * e) +
             k.xxx * cMap(q + k.xxx * e);
    return n / max(length(n), 1e-5);
}
vec3 scene(vec2 uv, vec2 p) {
  p *= 0.62;
    vec3 ro = vec3(0.0, 0.0, -4.0);
    vec3 rd = normalize(vec3(p.x * 0.95, p.y * 0.95, 1.75));
    vec3 col = pal(0.0);
    float halo = exp(-length(p) * 2.4) * 0.35;
    col += pal(0.08) * halo;
    float hit = 0.0;
    float tHit = 0.0;
    float b = dot(ro, rd);
    float c = dot(ro, ro) - 1.45 * 1.45;
    float disc = b * b - c;
    if (disc > 0.0) {
        float t = -b - sqrt(disc);
        if (t < 0.0) t = 0.0;
        for (int i = 0; i < 56; i++) {
            vec3 q = ro + rd * t;
            float d = cMap(q);
            if (d < 0.0015) { hit = 1.0; tHit = t; break; }
            t += max(d * 0.65, 0.012);
            if (t > 9.0) break;
        }
    }
    float gain = 1.0 + 0.15 * uHit;
    if (hit > 0.5) {
        vec3 q = ro + rd * tHit;
        vec3 n = cNormal(q);
        float shade = clamp(dot(n, normalize(vec3(0.35, 0.75, -0.55))), 0.0, 1.0);
        float tone = 0.16 + 0.52 * shade + 0.10 * abs(n.x);
        col = pal(clamp(tone, 0.0, 1.0));
        float fres = pow(clamp(1.0 - abs(dot(n, rd)), 0.0, 1.0), 3.0);
        col += pal(0.92) * fres * 0.55;
        // Bright edges from normal change at a small offset
        vec3 n2 = cNormal(q + vec3(0.012, 0.007, -0.004));
        float edge = smoothstep(0.32, 0.92, length(n - n2));
        col += pal(0.98) * edge * 0.75;
        // Second march for the smaller inner solid
        float ti = tHit + 0.02;
        float innerHit = 0.0;
        for (int j = 0; j < 32; j++) {
            vec3 qi = ro + rd * ti;
            float di = cMap(qi * 2.0) * 0.5;
            if (di < 0.0015) { innerHit = 1.0; break; }
            ti += max(di * 0.7, 0.012);
            if (ti > 8.0) break;
        }
        if (innerHit > 0.5) {
            vec3 qi = ro + rd * ti;
            vec3 ni = cNormal(qi * 2.0);
            float innerShade = clamp(dot(ni, normalize(vec3(0.2, 0.9, 0.3))), 0.0, 1.0);
            col += pal(0.58 + 0.30 * innerShade) * 0.45;
        }
        col *= gain;
    }
    return min(col, vec3(1.5));
}
`,
  eclats: `
vec3 scene(vec2 uv, vec2 p){
  float asp = uRes.x / uRes.y;
  vec2 q = p / vec2(asp, 1.0);
  float r = length(q) + 1e-5;
  float a = atan(q.y, q.x) * 0.15915494 + 0.5 + uFlow * 0.01;
  float x = a * 40.0;                           // 40 angular sectors
  float id = floor(x);
  float f = fract(x) - 0.5;
  float h1 = hash(vec2(id, 1.7));
  float h2 = hash(vec2(id, 9.3));
  float ph = fract(uBeat * (0.7 + 0.5 * h2) + h1);
  float len = (0.34 + 0.58 * h1) * (0.45 + 0.70 * smoothstep(0.0, 0.8, ph)) * (0.9 + 0.22 * uHit);
  float w = (0.11 + 0.09 * h2) * (1.0 - 0.2 * uBuild);
  float ang = exp(-(f * f) / (w * w));
  float body = smoothstep(0.03, 0.15, r) * (1.0 - smoothstep(len * 0.55, len, r));
  float hr = (r - len) / 0.13;
  float head = exp(-hr * hr) * smoothstep(0.02, 0.12, r);
  float b = ang * (body * 0.55 + head * 0.35) * (0.45 + 0.65 * ph);
  vec3 col = pal(0.02 + 0.03 * uv.y) * 0.45;    // centre kept dark
  col += pal(clamp(0.30 + 0.42 * h1 + 0.22 * r, 0.0, 1.0)) * b * (0.9 + 0.2 * uHit) * 1.1;
  return col;
}`
};
