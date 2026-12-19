// Shared uniforms, shader snippets, and the instanced "pool" used for every repeated thing in the city.
import * as THREE from 'three'; // three.js r187, loaded from cdn.jsdelivr.net (see the import map in index.html)
export { THREE };

const v = x => ({ value: x });
// One object of uniforms shared by all materials: set once a frame, seen everywhere.
export const U = {
  uTime: v(0), uCam: v(new THREE.Vector3()), uPass: v(0), uGlow: v(null), uWet: v(1), uRain: v(.5), uFlash: v(0),
  uFog: v(new THREE.Vector4(.0052, .016, .9, .0011)), uFogC: v(new THREE.Vector3(.010, .014, .026)), uSky: v(new THREE.Vector3(.020, .028, .050)),
  uHL0: v(new THREE.Vector3()), uHL1: v(new THREE.Vector3()), uHD: v(new THREE.Vector3(0, 0, 1)), uHI: v(0),
  uRefl: v(null), uReflM: v(new THREE.Matrix4()), uReflP: v(new THREE.Vector4(0, 1, 0, 0)), uReflOn: v(1),
  uEnv: v(null), uShadow: v(null), uShadowM: v(new THREE.Matrix4()), uShadowOn: v(1),
  uCar: v(new THREE.Vector4()), uCarS: v(new THREE.Vector4(1, 2.3, 0, 1)), uTail: v(new THREE.Vector4(0, 0, 0, 0)), uRes: v(new THREE.Vector2(1, 1)), uFx: v(1), uDusk: v(0),
};

export const GLSL = /* glsl */`
uniform float uTime, uPass, uWet, uRain, uFlash, uHI, uReflOn, uShadowOn, uFx, uDusk;
uniform vec3 uCam, uFogC, uSky, uHL0, uHL1, uHD;
uniform vec4 uFog, uReflP, uCar, uCarS, uTail;
uniform vec2 uRes;
uniform sampler2D uGlow;
const float GS = 1. / 1800.;
vec2 guv(vec2 p) { return p * GS + .5; }
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 neon(float h) {
  int i = int(mod(floor(h + .5), 8.));
  return i == 0 ? vec3(.10, .80, 1.) : i == 1 ? vec3(1., .10, .55) : i == 2 ? vec3(1., .50, .08) : i == 3 ? vec3(1., .035, .10)
    : i == 4 ? vec3(.48, .18, 1.) : i == 5 ? vec3(.12, 1., .46) : i == 6 ? vec3(.78, .90, 1.) : vec3(1., .34, .58);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// Light from the whole city at a point: read from the baked colour map.
vec3 cityLight(vec3 p, vec3 n, float lod) {
  vec3 g = textureLod(uGlow, guv(p.xz + n.xz * 2.5), lod).rgb;
  return g * exp(-max(p.y - 3., 0.) * .032);
}
// The player's two headlamps.
vec3 headlight(vec3 p, vec3 n) {
  if (uHI <= 0.) return vec3(0.);
  vec3 s = vec3(0.);
  for (int i = 0; i < 2; i++) {
    vec3 l = (i == 0 ? uHL0 : uHL1) - p; float d = length(l); l /= d;
    float a = dot(-l, uHD), up = -l.y - uHD.y;
    float beam = smoothstep(.70, .97, a) * .35 + smoothstep(.93, .996, a) * .9;
    beam *= 1. - .82 * smoothstep(-.005, .10, up);
    s += beam * (max(dot(n, l), 0.) * .85 + .10 + .42 * step(.5, n.y)) * 46. / (11. + d * d * .11 + d);
  }
  return s * uHI * vec3(1., .94, .84);
}
vec3 lightAt(vec3 p, vec3 n) {
  vec3 c = cityLight(p, n, 2.) * (.72 + .28 * n.y * n.y);
  c += uSky * (.55 + .45 * n.y);
  c += uFlash * vec3(.55, .66, 1.) * (.35 + .65 * max(dot(n, normalize(vec3(.4, .8, -.3))), 0.));
  return c + headlight(p, n);
}
// Fog that picks up the colour of nearby signs: four looks at the glow map on the way to the pixel.
vec4 fogAt(vec3 p) {
  vec3 q = p - uCam; float d = length(q); vec3 rd = q / max(d, 1e-3);
  float k = uFog.y, ry = rd.y * k, a = uFog.x * exp(-max(uCam.y, 0.) * k);
  float od = a * (abs(ry) > 1e-5 ? (1. - exp(-min(d * ry, 60.))) / ry : d) + d * uFog.w * .25;
  if (ry < 0.) od = a * min(d, (exp(min(-d * ry, 6.)) - 1.) / -ry) + d * uFog.w * .25;
  float T = exp(-od);
  vec3 g = vec3(0.); float j = ign(FRAGXY), L = min(d, 260.);
  for (int i = 0; i < 4; i++) {
    float t = L * (float(i) + .25 + .5 * j) * .25; vec3 s = uCam + rd * t;
    g += textureLod(uGlow, guv(s.xz), 4.5).rgb * exp(-max(s.y, 0.) * .028);
  }
  return vec4(uFogC + g * .25 * uFog.z * .20 + uFlash * vec3(.10, .12, .18), T);
}
vec3 fog(vec3 c, vec3 p) { vec4 f = fogAt(p); return uFx > .5 ? c * f.a + f.rgb * (1. - f.a) : c * mix(1., f.a, .6); }
`;

export function material(o) {
  const m = new THREE.ShaderMaterial({
    vertexShader: '#define FRAGXY vec2(0.)\n' + GLSL + (o.vs || ''), fragmentShader: '#define FRAGXY gl_FragCoord.xy\n' + GLSL + (o.fs || ''), defines: o.defines || {},
    side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, depthWrite: o.depthWrite ?? !o.transparent, depthTest: o.depthTest ?? true,
    blending: o.blending ?? THREE.NormalBlending,
  });
  m.uniforms = Object.assign({}, U, o.uniforms || {});
  if (o.premul) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
  if (o.add) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = o.offset; m.polygonOffsetUnits = o.offset * 2; }
  return m;
}

// Geometry whose points are "anchor x size + offset in metres", so one piece can stretch to any size
// without its ledges, frames and posts stretching too.
export class Build {
  constructor() { this.p = []; this.o = []; this.n = []; this.u = []; this.m = []; this.i = []; }
  vert(a, o, n, u, m) { this.p.push(...a); this.o.push(...o); this.n.push(...n); this.u.push(...u); this.m.push(m); return this.m.length - 1; }
  // q: four [anchor, offset] corners, counter-clockwise from outside, starting bottom-left
  quad(q, n, m, dx = 1, dz = 0) {
    const us = [0, 1, 1, 0], b = q.map((c, k) => this.vert(c[0], c[1], n, [us[k], dx, dz], m));
    this.i.push(b[0], b[1], b[2], b[0], b[2], b[3]);
  }
  // Box between two corners, each given as anchor + offset. m: one material or {f,b,l,r,t,d}. Skip a side with null.
  box(a0, o0, a1, o1, m) {
    const A = [a0, a1], O = [o0, o1], c = (i, j, k) => [[A[i][0], A[j][1], A[k][2]], [O[i][0], O[j][1], O[k][2]]];
    const g = s => m !== null && typeof m === 'object' ? (m[s] === undefined ? m.f : m[s]) : m;
    const dx = a1[0] - a0[0], dz = a1[2] - a0[2];
    if (g('f') !== null) this.quad([c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)], [0, 0, 1], g('f'), dx, 0);
    if (g('b') !== null) this.quad([c(1, 0, 0), c(0, 0, 0), c(0, 1, 0), c(1, 1, 0)], [0, 0, -1], g('b'), -dx, 0);
    if (g('r') !== null) this.quad([c(1, 0, 1), c(1, 0, 0), c(1, 1, 0), c(1, 1, 1)], [1, 0, 0], g('r'), 0, -dz);
    if (g('l') !== null) this.quad([c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0)], [-1, 0, 0], g('l'), 0, dz);
    if (g('t') !== null) this.quad([c(0, 1, 1), c(1, 1, 1), c(1, 1, 0), c(0, 1, 0)], [0, 1, 0], g('t'), dx, 0);
    if (g('d') !== null) this.quad([c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)], [0, -1, 0], g('d'), dx, 0);
    return this;
  }
  // A box in plain metres.
  mbox(x, y, z, w, h, d, m) { return this.box([0, 0, 0], [x - w / 2, y, z - d / 2], [0, 0, 0], [x + w / 2, y + h, z + d / 2], m); }
  tri(a, b, c, m) {
    const s = (p, q) => p.map((x, k) => x - q[k]), e = s(b, a), f = s(c, a), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
    const k = [a, b, c].map(p => this.vert([0, 0, 0], p, n.map(x => x / l), [0, 0, 0], m)); this.i.push(...k);
  }
  // Upright tube or cone in metres with smooth sides.
  tube(x, z, y0, y1, r0, r1, seg, m, cap) {
    const b = this.m.length, sl = (r0 - r1) / Math.max(y1 - y0, .01);
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(1, sl);
      this.vert([0, 0, 0], [x + c * r0, y0, z + s * r0], [c / l, sl / l, s / l], [k / seg, 0, 0], m); this.vert([0, 0, 0], [x + c * r1, y1, z + s * r1], [c / l, sl / l, s / l], [k / seg, 0, 0], m);
    }
    for (let k = 0; k < seg; k++) { const i = b + k * 2; this.i.push(i, i + 1, i + 3, i, i + 3, i + 2); }
    if (cap) for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2, d = (k + 1) / seg * Math.PI * 2; this.tri([x, y1, z], [x + Math.cos(d) * r1, y1, z + Math.sin(d) * r1], [x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1], m); }
    return this;
  }
  ball(x, y, z, rx, ry, rz, seg, rings, m) {
    const b = this.m.length;
    for (let j = 0; j <= rings; j++) for (let k = 0; k <= seg; k++) {
      const t = j / rings * Math.PI, a = k / seg * Math.PI * 2, s = Math.sin(t), n = [s * Math.cos(a), Math.cos(t), s * Math.sin(a)];
      this.vert([0, 0, 0], [x + n[0] * rx, y + n[1] * ry, z + n[2] * rz], n, [k / seg, j / rings, 0], m);
    }
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) { const i = b + j * (seg + 1) + k, l = i + seg + 1; this.i.push(i, i + 1, l + 1, i, l + 1, l); }
    return this;
  }
  geo(G = THREE.InstancedBufferGeometry) {
    const g = new G(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('aOff', f(this.o, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aU', f(this.u, 3)); g.setAttribute('aMat', f(this.m, 1));
    g.setIndex(this.m.length > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.tris = this.i.length / 3; return g;
  }
}

export const VS_INST = /* glsl */`
attribute vec3 aOff, aU; attribute float aMat;
attribute vec4 iA, iB, iC; // place + turn, size + seed, four free values
vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
`;

export const STRIDE = 12;
// Many copies of one piece. Copies are kept sorted by map cell so a whole cell can be shown or skipped at once.
export class Pool {
  constructor(name, geo, mat, { far = 1e9, layers = [0, 1, 2], order = 0, cap = 0 } = {}) {
    this.name = name; this.geo = geo; this.far = far; this.list = []; this.cells = new Map(); this.count = 0; this.cap = cap;
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.matrixAutoUpdate = false;
    this.mesh.layers.disableAll(); layers.forEach(l => this.mesh.layers.enable(l));
  }
  add(x, y, z, rot, sx, sy, sz, seed, a = 0, b = 0, c = 0, d = 0) { this.list.push([x, y, z, rot, sx, sy, sz, seed, a, b, c, d]); return this.list.length - 1; }
  seal(cellOf) {
    const n = this.list.length, by = new Map(); this.total = n;
    for (const r of this.list) { const c = cellOf(r[0], r[2]); (by.get(c) || by.set(c, []).get(c)).push(r); }
    this.all = new Float32Array(Math.max(n, 1) * STRIDE); let k = 0; this.order = [];
    for (const [c, rs] of by) { this.cells.set(c, [k, k + rs.length]); for (const r of rs) { this.all.set(r, k * STRIDE); r.slot = k; k++; } }
    this.bind(Math.max(n, 1)); return this;
  }
  bind(n) {
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * STRIDE), STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC'].forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.geo.instanceCount = 0;
  }
  show(cells, dist) {
    let k = 0; const out = this.buf.array;
    for (let i = 0; i < cells.length; i++) { if (dist[i] > this.far) continue; const r = this.cells.get(cells[i]); if (r) { out.set(this.all.subarray(r[0] * STRIDE, r[1] * STRIDE), k * STRIDE); k += r[1] - r[0]; } }
    this.flush(k);
  }
  flush(k) { this.count = k; this.geo.instanceCount = k; this.mesh.visible = k > 0; if (k) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, k * STRIDE); this.buf.needsUpdate = true; } }
}
export const tri = new THREE.BufferGeometry(); // one big triangle that covers the screen
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
export class Quad {
  constructor(mat) { this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.mesh = new THREE.Mesh(tri, mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
  draw(r, mat, target) { this.mesh.material = mat; r.setRenderTarget(target); r.render(this.scene, this.cam); }
}
