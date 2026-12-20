// The cars: unpacking the Blender models, the paint and glass, and the player's car with everything that moves on it.
import { THREE, U, material, VS_INST, STRIDE } from './gfx.js';
import { clamp, damp, lerp } from './util.js';

const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const V3 = p => new THREE.Vector3(p[0], p[2], -p[1]); // Blender axes to game axes
const LOAD = { riptide: () => import('../cars/riptide.js'), moth: () => import('../cars/moth.js'), anvil: () => import('../cars/anvil.js'), static: () => import('../cars/static.js'), sedan: () => import('../cars/sedan.js'), hatch: () => import('../cars/hatch.js'), van: () => import('../cars/van.js') };
const cache = {};
export const loadCar = n => cache[n] ||= LOAD[n]().then(m => unpack(m.default)).catch(e => { delete cache[n]; throw e; }); // so a lost connection can be tried again
function unpack(j) {
  const parts = {};
  for (const [k, p] of Object.entries(j.parts)) {
    const q = new Uint16Array(bytes(p.pos)), pos = new Float32Array(p.n * 3); for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 65535 * p.sz[i % 3] + p.lo[i % 3];
    const idx = p.wide ? new Uint32Array(bytes(p.idx)) : new Uint16Array(bytes(p.idx)); parts[k] = { n: p.n, pos, nor: new Int16Array(bytes(p.nor)), ao: new Uint8Array(bytes(p.ao)), mat: new Uint8Array(bytes(p.mat)), idx };
  }
  return { meta: j.meta, parts };
}
const geoOf = p => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 3, true)); g.setAttribute('aAO', new THREE.BufferAttribute(p.ao, 1, true)); g.setAttribute('aMat', new THREE.BufferAttribute(p.mat, 1)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); return g; };
// middle of all points of one material on one side of the car: where its lamps are
const lampAt = (p, mats, side) => { let x = 0, y = 0, z = 0, n = 0; for (let i = 0; i < p.n; i++) if (mats.includes(p.mat[i]) && p.pos[i * 3] * side > 0) { x += p.pos[i * 3]; y += p.pos[i * 3 + 1]; z += p.pos[i * 3 + 2]; n++; } return n ? new THREE.Vector3(x / n, y / n, z / n) : null; };

// From the driver's seat only a thin frame round the windscreen is drawn; this measures how far the roof and pillars are from that glass.
function frameCut(P, B, T) {
  const e = T.clone().sub(B), len = e.length(); e.divideScalar(len); const nrm = new THREE.Vector3(1, 0, 0).cross(e).normalize(), G = P.glass, pane = [], v = i => new THREE.Vector3().fromArray(G.pos, i * 3); let belt = 1e9;
  for (let t = 0; t < G.idx.length; t += 3) { const a = v(G.idx[t]), b = v(G.idx[t + 1]), c = v(G.idx[t + 2]), m = a.clone().add(b).add(c).divideScalar(3), n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); if (Math.abs(n.dot(nrm)) > .80 && m.z > T.z - .06) pane.push(a, b, c, m, a.clone().add(b).multiplyScalar(.5), b.clone().add(c).multiplyScalar(.5), c.clone().add(a).multiplyScalar(.5)); else if (Math.abs(n.x) > .5 && Math.abs(m.z - T.z + .3) < .5) belt = Math.min(belt, a.y, b.y, c.y); }
  const S = new Float32Array(pane.flatMap(p => [p.x, p.y, p.z])), p = P.body, cut = new Float32Array(p.n); if (belt > 1e8) belt = T.y - .3;
  for (let i = 0; i < p.n; i++) { const m = p.mat[i], x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]; if (!(m === 0 || m === 1 || m === 9) || y < belt + .03 || Math.abs(x) > .80 || z > B.z - .05 || z < T.z - 1.7) continue; let d = 1; for (let k = 0; k < S.length; k += 3) { const q = (S[k] - x) ** 2 + (S[k + 1] - y) ** 2 + (S[k + 2] - z) ** 2; if (q < d) d = q; } cut[i] = Math.sqrt(d); }
  return cut;
}

const CAR_FS = /* glsl */`
uniform samplerCube uEnv; uniform vec3 uPaint, uPaint2, uAccent; uniform vec4 uLamps, uFlip; // uFlip: the colour special paints turn to at their edges, and how metallic the paint is
 uniform float uInside; uniform vec3 uTop, uEye, uMir[3]; // uLamps: lights on, brake, blink left, blink right
varying vec3 vW, vN, vL; varying float vA; flat varying float vM;
#ifndef INST
varying float vCut;
#endif
#ifdef INST
flat varying vec4 vP; flat varying vec4 vQ;
#endif
vec3 env(vec3 r, float lod) { return textureLod(uEnv, r, lod).rgb; }
vec2 beads(vec2 p, float t) { // rain drops sitting on a panel: how much they bend the surface
  vec2 s = vec2(0.); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 34. : 61.) + float(k) * 5.3, i = floor(q), f = q - i - .5, o = (h22(i) - .5) * .5; float a = h21(i + 2.), r = .12 + .24 * a, l = length(f - o); s += (f - o) / r * smoothstep(r, r * .6, l) * step(a, .25 + .6 * uRain) * step(.12, fract(a * 9.7 + t * .13)); } return s;
}
void main() {
  int m = int(vM + .5); vec3 n = normalize(vN), q = vW - uCam; float dist = length(q); vec3 rd = q / dist; if (!gl_FrontFacing) n = -n;
  #ifdef INST
    vec3 paint = vP.rgb, paint2 = vP.rgb * .5, accent = vec3(1., .55, .2); vec4 lamps = vec4(1., vP.w, vQ.z < -.5 ? 1. : 0., vQ.z > .5 ? 1. : 0.);
  #else
    vec3 paint = uPaint, paint2 = uPaint2, accent = uAccent; vec4 lamps = uLamps;
  #endif
  vec3 alb = vec3(.03), em = vec3(0.); float gloss = 0., lod = 3., metal = 0., coat = 0.;
  if (m == 0) { alb = paint; coat = 1.; metal = .55;
    #ifndef INST
      metal = uFlip.a; alb = mix(uFlip.rgb, paint, smoothstep(.12, .78, abs(dot(n, rd))));
    #endif
  } else if (m == 1) { alb = paint2; coat = 1.; metal = .4; }
  else if (m == 2) { alb = vec3(.020, .021, .024); gloss = .5; lod = 3.; }
  else if (m == 3) { vec2 w = abs(n.y) > .5 ? vL.xz : vL.zy; w *= 62.; float fd = smoothstep(7., 2., dist); float k = mod(floor(w.x) + floor(w.y), 2.); alb = vec3(.022) * mix(1., .55 + .9 * k, fd); coat = .8; }
  else if (m == 4) { alb = vec3(.017); gloss = .22 * uWet; lod = 4.; }
  else if (m == 5) { alb = vec3(.34, .35, .38); metal = .9; gloss = .35; lod = 2.5; } else if (m == 6) { alb = vec3(.24); metal = .8; gloss = .3; lod = 3.; } else if (m == 7) { alb = accent * .5 + .02; gloss = .4; }
  else if (m == 8) { alb = vec3(.02); gloss = 18.; lod = .0; }
  else if (m == 9) { alb = vec3(.052, .046, .050) * (.85 + .3 * vn(vL.xz * 240. + vL.yy * vec2(170., 130.))); } else if (m == 10) alb = accent * .32; else if (m == 11) em = accent * 1.5;
  else if (m == 12) { alb = vec3(.1); em = vec3(.92, .96, 1.) * mix(.12, 13., lamps.x); gloss = .5; } else if (m == 19) { em = vec3(.85, .94, 1.) * mix(.2, 6., lamps.x); }
  else if (m == 13) { alb = vec3(.10, .004, .004); em = vec3(1., .014, .062) * (lamps.x * 2.4 + lamps.y * 7.); gloss = .4; } else if (m == 14) { alb = vec3(.08, .003, .003); em = vec3(1., .014, .066) * (lamps.x * .25 + lamps.y * 10.); gloss = .4; }
  else if (m == 15) { alb = vec3(.14, .06, .01); float on = vL.x > 0. ? lamps.z : lamps.w; em = vec3(1., .42, .04) * 7. * on * step(.5, fract(uTime * 1.5)); }
  else if (m == 16) { alb = vec3(.004); coat = 1.6; em = env(rd, 4.) * .03; }
  else if (m == 17) alb = vec3(.030, .032, .040); else if (m == 18) { alb = paint2 * .7 + .04; coat = .7; }
  #ifdef INST
    if (m == 5) { alb = vec3(.16); gloss = .2; }
  #else
  if (coat > 0. && uRain + uWet > .4 && dist < 9. && uInside < .5) { vec2 p = abs(n.y) > .55 ? vL.xz : abs(n.x) > .6 ? vL.zy : vL.xy; vec2 b = beads(p, uTime) * smoothstep(9., 3.5, dist) * .55 * min(1., uWet + uRain); n = normalize(n + (abs(n.y) > .55 ? vec3(b.x, 0., b.y) : abs(n.x) > .6 ? vec3(0., b.y, b.x) : vec3(b.x, b.y, 0.))); }
  #endif
  vec3 L = lightAt(vW, n) * vA; float cab = 1.;
  #ifndef INST
    if (uInside > .5) { // looking out from the driver's seat
      if (vCut > .034) discard;
      if (dist < 1.6 && m != 0 && m != 1) { // the street's colours wash over the cabin
        vec3 wash = env(normalize(vec3(n.x, abs(n.y) * .5 + .12, max(n.z, -.1) + .55)), 4.6); cab = .25; L = L * .7 + min(wash, vec3(1.2)) * .85 * vA + vec3(.085, .092, .105) + accent * .07 * max(0., -n.y + .4); if (m == 17) alb *= 3.2; if (m == 9) alb *= 1.5; if (m == 2) alb *= 1.6; if (m == 5) { alb = vec3(.10); metal = .5; }
      }
    }
  #endif
  float c = max(dot(-rd, n), 0.); vec3 R = reflect(rd, n), col = alb * L * (1. - metal * .5) * (coat > 0. ? 1.0 : 1.45);
  float up = .55 + .45 * smoothstep(-.6, .3, R.y), occ = mix(1., vA, .7) * up * cab;
  if (metal > 0.) col += alb * env(R, coat > 0. ? 3.2 : lod) * metal * 1.9 * occ;
  if (coat > 0.) { float F = .045 + .955 * pow(1. - c, 5.); col += env(R, .6) * F * 1.9 * min(coat, 1.) * occ; vec3 wide = env(R, 2.6); col += wide * .045 * coat * occ; }
  #ifndef INST
  if (m == 8 && uInside > .5) { // mirrors aimed at the street behind
    int k = abs(vL.x) < .45 ? 0 : vL.x < 0. ? 1 : 2; vec3 d = normalize(vL - uEye), d0 = normalize(uMir[k] - uEye), r = vec3((d.x - d0.x) * -1. + (k == 1 ? -.16 : k == 2 ? .16 : 0.), (d.y - d0.y) * 1.1 + .035, -1.); float s = uCarS.z, e = uCarS.w; r = normalize(vec3(e * r.x + s * r.z, r.y, -s * r.x + e * r.z)); gl_FragColor = vec4(fog(env(r, 0.) * .85, vW), 0.); return;
  }
  #endif
  if (gloss > 0.) { float F = .05 + .95 * pow(1. - c, 5.); col += env(R, lod) * min(gloss * (gloss > 1. ? .05 : F), .95) * 1.4 * (gloss > 1. ? 1. : occ); }
  gl_FragColor = vec4(fog(col + em, vW), 0.);
}`;
const uniformsFor = () => ({ uEnv: U.uEnv, uPaint: { value: new THREE.Vector3(.6, .03, .03) }, uPaint2: { value: new THREE.Vector3(.02, .02, .025) }, uAccent: { value: new THREE.Vector3(.1, .8, 1) }, uFlip: { value: new THREE.Vector4(.6, .03, .03, .55) }, uLamps: { value: new THREE.Vector4(1, 0, 0, 0) }, uInside: { value: 0 }, uTop: { value: new THREE.Vector3(0, 9, 0) }, uEye: { value: new THREE.Vector3(0, 1, 0) }, uMir: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 1, 1)) } });
const carMat = u => material({ uniforms: u, vs: /* glsl */`attribute float aMat, aAO, aCut; varying vec3 vW, vN, vL; varying float vA, vCut; flat varying float vM;
void main() { vCut = aCut; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; vL = position; vA = aAO; vM = aMat; gl_Position = projectionMatrix * viewMatrix * w; }`, fs: CAR_FS });
const flatMat = (vs, fs, o = {}) => material({ vs, fs, ...o });
const shadeMat = () => { const m = flatMat(`void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, `void main() { gl_FragColor = vec4(1.); }`); m.side = THREE.DoubleSide; return m; };

// glass: tint, reflections, drops that the wipers clear
const glassMat = (u, W) => material({
  transparent: true, premul: true, side: THREE.DoubleSide, uniforms: { ...u, uB: { value: W.B }, uT: { value: W.T }, uWipe: { value: new THREE.Vector4(0, 0, 0, 0) }, uPiv: { value: W.piv }, uSpeed: { value: 0 } },
  vs: /* glsl */`varying vec3 vW, vN, vL; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; vL = position; gl_Position = projectionMatrix * viewMatrix * w; }`, fs: /* glsl */`
uniform samplerCube uEnv; uniform float uInside, uSpeed; uniform vec3 uB, uT; uniform vec4 uWipe, uPiv; varying vec3 vW, vN, vL; // uWipe: phase, seconds a sweep, from, to
float since(vec2 p, vec2 piv, float len) { vec2 d = p - piv; float r = length(d), a = atan(d.y, d.x), k = (a - uWipe.z) / (uWipe.w - uWipe.z); if (r > len || r < .10 || k < 0. || k > 1.) return 9.; float f = acos(1. - 2. * k) / 6.28318; return min(fract(uWipe.x - f), fract(uWipe.x + f)) * uWipe.y; }
void main() {
  vec3 n = normalize(vN), rd = normalize(vW - uCam); if (dot(n, rd) > 0.) n = -n; float c = max(dot(-rd, n), 0.), F = .04 + .96 * pow(1. - c, 5.); vec3 col = textureLod(uEnv, reflect(rd, n), .6).rgb * F * (uInside > .5 ? .22 : 1.5); float a = uInside > .5 ? .05 + F * .2 : .62;
  if (uInside > .5 && uRain > .01) { // looking out: every drop shows a tiny upside-down street
    vec3 e = uT - uB; float sl = length(e); e /= sl; vec3 d = vL - uB; vec2 p = vec2(d.x, dot(d, e)); bool front = d.z < .25 && p.y > -.05 && abs(vL.x) < .75; float dry = front && uWipe.y > 0. ? min(since(p, uPiv.xy, .60), since(p, uPiv.zw, .56)) : 9.; float wetK = clamp(dry * .55 + .03, 0., 1.);
    vec2 g = front ? p : abs(n.y) > .8 ? vL.xz * vec2(1., -1.) : vec2(vL.z, vL.y * 1.4); float flow = uSpeed * .02 + .03;
    for (int k = 0; k < 3; k++) { float sc = k == 0 ? 26. : k == 1 ? 44. : 80.; vec2 q = g * sc; q.y -= k == 0 ? uTime * flow * 22. * (.4 + h11(floor(q.x))) : 0.; vec2 i = floor(q), f = q - i - .5, o = (h22(i + float(k) * 9.) - .5) * .55; float h = h21(i + float(k) * 4.), life = fract(h * 7.3 + uTime * (.10 + .2 * h)); vec2 z = f - o; if (k == 0) z.y *= .55; float r = (.14 + .22 * h) * (1. - life * .4), l = length(z);
      if (h < (.22 + .62 * uRain) * wetK && l < r) { vec3 b = normalize(n + (vec3(1., 0., 0.) * z.x + e * z.y) / r * .9); vec3 s = textureLod(uEnv, normalize(mix(rd, -b, .55)) * vec3(1., 1., 1.), 1.2).rgb; float ed = smoothstep(r, r * .7, l), aa = ed * (.50 + .35 * smoothstep(r * .4, r, l)); col = mix(col, s * .95 + .004, aa); a = max(a, aa * .85); } }
  }
  if (uInside < .5 && uRain > .01) { vec2 q = vec2(vL.x + vL.z, vL.z * .8 + vL.y * 1.3) * 42., i = floor(q), f = q - i - .5 - (h22(i) - .5) * .5; float h = h21(i), r = .12 + .2 * h, l = length(f); if (h < .55 * uRain && l < r) col += textureLod(uEnv, normalize(n + vec3(f.x, .3, f.y) / r), 2.).rgb * .25; }
  vec4 fg = fogAt(vW); gl_FragColor = vec4(col * fg.a, a);
}` });

const GAUGE = { w: 640, h: 196 };
export class PlayerCar {
  constructor(scene) { this.scene = scene; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); scene.add(this.root); this.u = uniformsFor(); this.mat = carMat(this.u); this.shade = shadeMat(); this.wheelSpin = 0; this.ready = false; this.gaugeCv = Object.assign(document.createElement('canvas'), { width: GAUGE.w, height: GAUGE.h }); this.gc = this.gaugeCv.getContext('2d'); this.wipe = 0; }
  mesh(part, mat, layers, parent, cast = true) { const g = geoOf(part), m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.layers.disableAll(); layers.forEach(l => m.layers.enable(l)); parent.add(m); this.own.push(m); if (cast) { const s = new THREE.Mesh(g, this.shade); s.frustumCulled = false; s.layers.set(3); m.add(s); } return m; }
  async set(name) {
    const token = this.token = (this.token || 0) + 1, d = await loadCar(name); if (token !== this.token) return;
    (this.own || []).forEach(m => { m.parent.remove(m); m.geometry.dispose(); }); (this.extra || []).forEach(m => m.parent.remove(m)); this.own = []; this.extra = []; this.name = name; const M = this.meta = d.meta, P = d.parts;
    const B = V3(M.screenB), T = V3(M.screenT); P.cut ||= frameCut(P, B, T); this.shell = this.mesh(P.body, this.mat, [0, 1], this.body); this.shell.geometry.setAttribute('aCut', new THREE.BufferAttribute(P.cut, 1)); const e = T.clone().sub(B).normalize(), W = { B, T, piv: new THREE.Vector4(-.46, .035, .10, .035) };
    this.glassU = this.u; this.gm = glassMat(this.u, W); this.glass = this.mesh(P.glass, this.gm, [0, 1], this.body, false); this.glass.renderOrder = 30; this.u.uTop.value.copy(T); { // glass roof panel, seen only from inside
      const g = new THREE.PlaneGeometry(1.26, .88, 6, 4); g.rotateX(-Math.PI / 2); const q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i), T.y + .012 - q.getX(i) ** 2 * .16 - (q.getZ(i)) ** 2 * .05, q.getZ(i) + T.z - .45); g.computeVertexNormals(); this.sky = new THREE.Mesh(g, this.gm); this.sky.frustumCulled = false; this.sky.layers.set(0); this.sky.renderOrder = 29; this.body.add(this.sky); this.own.push(this.sky); }
    this.driver = this.mesh(P.driver, this.mat, [0, 1], this.body, false);
    this.wheels = [['wheelF', 1, 1], ['wheelF', -1, 1], ['wheelR', 1, 0], ['wheelR', -1, 0]].map(([k, s, f]) => { const hub = new THREE.Group(); hub.position.set(s * (f ? M.trackF : M.trackR) / 2, f ? M.rF : M.rR, f ? M.wb / 2 : -M.wb / 2); this.root.add(hub); this.extra.push(hub); const flip = new THREE.Group(); flip.rotation.y = s > 0 ? 0 : Math.PI; hub.add(flip); const spin = this.mesh(P[k], this.mat, [0, 1], flip); if (P.caliper) this.mesh(P.caliper, this.mat, [0, 1], flip, false); return { hub, spin, s, f, y: hub.position.y }; });
    this.col = new THREE.Group(); this.col.position.copy(V3(M.wheel.p)); this.col.rotation.x = M.wheel.tilt; this.body.add(this.col); this.extra.push(this.col); this.sw = new THREE.Group(); this.col.add(this.sw); this.mesh(P.swheel, this.mat, [0, 1], this.sw, false); this.mesh(P.hands, this.mat, [0, 1], this.sw, false);
    // forearms reach from fixed elbows to the turning wrists
    this.arms = [0, 1].map(k => { const g = new THREE.CylinderGeometry(.036, .052, 1, 10, 1, true); const n = g.attributes.position.count; g.setAttribute('aMat', new THREE.Float32BufferAttribute(new Float32Array(n).fill(17), 1)); g.setAttribute('aAO', new THREE.Float32BufferAttribute(new Float32Array(n).fill(.9), 1)); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.layers.disableAll(); m.layers.enable(0); this.body.add(m); this.own.push(m); return { m, el: V3(M.elbow[k]), wr: new THREE.Vector3((k ? 1 : -1) * Math.abs(M.wrist[0]), M.wrist[2], -M.wrist[1]) }; });
    // dials and centre screen
    const panel = (c, tex, gain) => { const g = new THREE.Group(); g.position.copy(V3(c.p)); g.rotation.x = c.tilt; const m = new THREE.Mesh(new THREE.PlaneGeometry(c.w, c.h), flatMat(`varying vec2 vU; varying vec3 vW; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, `uniform sampler2D uT; uniform float uG; varying vec2 vU; varying vec3 vW; void main() { vec3 c = texture2D(uT, vU).rgb; gl_FragColor = vec4(c * c * uG + .002, 1.); }`, { uniforms: { uT: { value: tex }, uG: { value: gain } } })); m.rotation.y = Math.PI; m.position.z = -.012; m.frustumCulled = false; g.add(m); this.body.add(g); this.extra.push(g); return m; };
    this.gTex ||= Object.assign(new THREE.CanvasTexture(this.gaugeCv), { colorSpace: THREE.NoColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter }); this.gauge = panel(M.cluster, this.gTex, 2.2); if (this.navTex) this.nav = panel(M.screen, this.navTex, 1.5);
    // wipers
    const nrm = new THREE.Vector3(1, 0, 0).cross(e).normalize(); if (nrm.y < 0) nrm.negate(); this.blades = [[W.piv.x, .60], [W.piv.z, .56]].map(([x, l]) => { const g = new THREE.Group(); g.position.copy(B).addScaledVector(new THREE.Vector3(1, 0, 0), x).addScaledVector(e, .035).addScaledVector(nrm, .022); const X = new THREE.Vector3(1, 0, 0), m4 = new THREE.Matrix4().makeBasis(X, e, nrm); if (new THREE.Vector3().crossVectors(X, e).dot(nrm) < 0) m4.makeBasis(X, e, nrm.clone().negate()); g.quaternion.setFromRotationMatrix(m4); const a = new THREE.Group(); g.add(a); const bar = (w, h, d, x0) => { const bg = new THREE.BoxGeometry(w, h, d); bg.translate(x0, 0, 0); const n = bg.attributes.position.count; bg.setAttribute('aMat', new THREE.Float32BufferAttribute(new Float32Array(n).fill(2), 1)); bg.setAttribute('aAO', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1)); const m = new THREE.Mesh(bg, this.mat); m.frustumCulled = false; m.layers.disableAll(); m.layers.enable(0); a.add(m); this.own.push(m); }; bar(l, .008, .010, l / 2); bar(l * .62, .012, .008, l * .30); this.body.add(g); this.extra.push(g); return a; });
    const lamp = (mats, s) => lampAt(P.body, mats, s); this.head = [lamp([12], 1) || new THREE.Vector3(.65, .62, M.len / 2 - .2), lamp([12], -1) || new THREE.Vector3(-.65, .62, M.len / 2 - .2)]; this.tail = [lamp([13, 14], 1) || new THREE.Vector3(.6, .7, -M.len / 2), lamp([13, 14], -1) || new THREE.Vector3(-.6, .7, -M.len / 2)];
    this.half = [(M.trackF + .26) / 2 + .02, M.len / 2 + .02]; this.ready = true; this.eye = V3(M.eye); { let z = 9; for (let i = 0; i < P.body.n; i++) { const c = P.cut[i]; if (c > 0 && c < .03 && Math.abs(P.body.pos[i * 3] - this.eye.x) < .10) z = Math.min(z, P.body.pos[i * 3 + 2]); } if (z < 9) this.eye.z = Math.min(this.eye.z, z - .37); const s = [0, 1, 2].map(() => [0, 0, 0, 0]); for (let i = 0; i < P.body.n; i++) if (P.body.mat[i] === 8) { const x = P.body.pos[i * 3], q = s[Math.abs(x) < .45 ? 0 : x < 0 ? 1 : 2]; q[0] += x; q[1] += P.body.pos[i * 3 + 1]; q[2] += P.body.pos[i * 3 + 2]; q[3]++; } s.forEach((q, k) => q[3] && this.u.uMir.value[k].set(q[0] / q[3], q[1] / q[3], q[2] / q[3])); this.u.uEye.value.copy(this.eye); } this.drawGauge({ kmh: 0, rpm: 0, gear: 1 });
  }
  color(paint, paint2, accent, { flip = paint, metal = .55 } = {}) { this.u.uPaint.value.set(...paint); this.u.uFlip.value.set(...flip, metal); this.u.uPaint2.value.set(...paint2); this.u.uAccent.value.set(...accent); }
  // s: { x, y, z, yaw, pitch, roll, bodyPitch, bodyRoll, heave, steer, spinF, spinR, brake, lights, hand }
  update(s, dt, inside) {
    if (!this.ready) return; const R = this.root, B = this.body; R.position.set(s.x, s.y, s.z); R.rotation.set(0, 0, 0); R.rotation.order = 'YXZ'; R.rotation.y = s.yaw; R.rotation.x = -s.pitch; R.rotation.z = s.roll; B.position.y = s.heave; B.rotation.set(s.bodyPitch, 0, s.bodyRoll);
    this.spinF = ((this.spinF || 0) + s.spinF * dt) % 6.28318; this.spinR = ((this.spinR || 0) + s.spinR * dt) % 6.28318;
    for (const w of this.wheels) { w.hub.rotation.y = w.f ? s.steer : 0; w.spin.rotation.x = (w.f ? this.spinF : this.spinR) * w.s; }
    const turn = this.swAngle = damp(this.swAngle || 0, clamp(s.steer * 4.4, -2.1, 2.1), 22, dt); this.sw.rotation.z = -turn; // steering left turns the wheel anti-clockwise for the driver
    this.col.updateMatrix(); this.sw.updateMatrix(); if (inside) for (const a of this.arms) { const w = a.wr.clone().applyMatrix4(this.sw.matrix).applyMatrix4(this.col.matrix), d = w.clone().sub(a.el), l = d.length(); a.m.position.copy(a.el).addScaledVector(d, .5); a.m.scale.y = l; a.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)); }
    this.arms.forEach(a => a.m.visible = inside); this.sky.visible = inside; this.driver.visible = !inside; this.u.uInside.value = inside ? 1 : 0; this.u.uLamps.value.set(s.lights ? 1 : 0, s.brake, 0, 0);
    const per = U.uRain.value > .72 ? .95 : U.uRain.value > .35 ? 1.35 : 2.3, on = U.uRain.value > .02; if (on || this.wipe % 1 > .02) this.wipe = (this.wipe + dt / per) % 1; else this.wipe = 0; const a0 = .06, a1 = 1.72, ang = lerp(a0, a1, .5 - .5 * Math.cos(this.wipe * 6.28318)); this.blades.forEach(b => b.rotation.z = ang); this.gm.uniforms.uWipe.value.set(this.wipe, on || this.wipe > .02 ? per : 0, a0, a1); this.gm.uniforms.uSpeed.value = s.kmh;
    R.updateMatrixWorld(true); const M = B.matrixWorld; U.uHL0.value.copy(this.head[0]).applyMatrix4(M); U.uHL1.value.copy(this.head[1]).applyMatrix4(M); const f = U.uHD.value.set(0, -.055, 1).transformDirection(M); f.normalize(); U.uHI.value = s.lights ? 1 : 0;
    U.uCar.value.set(s.x, s.y, s.z, s.yaw); U.uCarS.value.set(this.half[0], this.half[1], Math.sin(s.yaw), Math.cos(s.yaw)); U.uTail.value.set(.20 + s.brake * .9, .012 * (.2 + s.brake), .05 * (.2 + s.brake), 1);
    if (inside) { this.gt = (this.gt || 0) + dt; if (this.gt > .045) { this.gt = 0; this.drawGauge(s); } }
  }
  drawGauge(s) {
    const c = this.gc, w = GAUGE.w, h = GAUGE.h, a = this.u.uAccent.value, col = `rgb(${a.toArray().map(v => Math.round(255 * Math.pow(clamp(v), .5))).join()})`; c.fillStyle = '#020305'; c.fillRect(0, 0, w, h); const F = 'px "Avenir Next Condensed","DIN Condensed","Bahnschrift","Roboto Condensed","Arial Narrow",sans-serif';
    const k = clamp(s.rpm), n = 36; for (let i = 0; i < n; i++) { const t = i / (n - 1), x = 26 + t * (w - 52), on = t <= k, hot = t > .86; c.fillStyle = on ? hot ? '#ff3b30' : col : hot ? '#3a1210' : '#15202b'; const hh = 26 + 20 * t * t; c.fillRect(x - 6, 62 - hh, 11, hh); }
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#f4f8ff'; c.font = '700 118' + F; c.fillText(String(Math.round(s.kmh)), w * .5, h - 22); c.font = '600 26' + F; c.fillStyle = '#8fa2b8'; c.fillText('km/h', w * .5 + 128, h - 26); c.font = '700 84' + F; c.fillStyle = col; c.fillText(String(s.gear), 82, h - 30); c.font = '600 22' + F; c.fillStyle = '#8fa2b8'; c.fillText('GEAR', 82, h - 8);
    c.textAlign = 'right'; c.font = '600 30' + F; c.fillStyle = s.drift ? '#ffb340' : '#8fa2b8'; c.fillText(s.drift ? 'DRIFT ' + Math.round(s.drift) : (s.hand ? 'HANDBRAKE' : ''), w - 26, h - 26); this.gTex && (this.gTex.needsUpdate = true);
  }
}

// ---------------------------------------------------------------- traffic: one instanced model per kind, wheels included
// skip: materials to leave out, such as the cabin of a car whose windows are black
export async function trafficModel(name, skip = []) {
  const d = await loadCar(name), M = d.meta, P = d.parts, list = [[P.body, null, 0, 1], [P.glass, null, 0, 1]]; for (const [k, f] of [['wheelF', 1], ['wheelR', 0]]) for (const s of [1, -1]) list.push([P[k], [s * (f ? M.trackF : M.trackR) / 2, f ? M.rF : M.rR, f ? M.wb / 2 : -M.wb / 2], f ? 1 : 2, s]);
  const n = list.reduce((s, l) => s + l[0].n, 0), pos = new Float32Array(n * 3), nor = new Int16Array(n * 3), ao = new Uint8Array(n), mat = new Uint8Array(n), hub = new Float32Array(n * 4), idx = []; let o = 0;
  for (const [p, h, kind, s] of list) { for (let i = 0; i < p.n; i++) { for (let k = 0; k < 3; k++) { const f = k === 1 ? 1 : s; pos[(o + i) * 3 + k] = p.pos[i * 3 + k] * f; nor[(o + i) * 3 + k] = p.nor[i * 3 + k] * f; } ao[o + i] = p.ao[i]; mat[o + i] = p.mat[i]; if (h) hub.set([...h, kind], (o + i) * 4); } for (let i = 0; i < p.idx.length; i += 3) if (!skip.includes(p.mat[p.idx[i]])) idx.push(p.idx[i] + o, p.idx[i + 1] + o, p.idx[i + 2] + o); o += p.n; }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 1)); g.setAttribute('aHub', new THREE.BufferAttribute(hub, 4)); g.setIndex(idx); g.tris = idx.length / 3;
  return { g, meta: M, head: lampAt(P.body, [12], 1) || new THREE.Vector3(.6, .65, M.len / 2 - .1), tail: lampAt(P.body, [13, 14], 1) || new THREE.Vector3(.6, .8, -M.len / 2) };
}
const TRAFFIC_VS = /* glsl */`attribute vec4 iA, iB, iC, aHub; attribute float aMat, aAO; varying vec3 vW, vN, vL; varying float vA; flat varying float vM; flat varying vec4 vP, vQ;
vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
void main() { // iA place + turn, iB paint + brake, iC wheel angle, steer, indicator, dip
  vec3 p = position, n = normal; if (aHub.w > .5) { float a = iC.x, c = cos(a), s = sin(a); p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); n = vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z); if (aHub.w < 1.5) { p = turn(p, iC.y); n = turn(n, iC.y); } p += aHub.xyz; } else p.y -= p.z * iC.w;
  vL = p; vW = turn(p, iA.w) + iA.xyz; vN = turn(n, iA.w); vA = aAO; vM = aMat; vP = iB; vQ = iC; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
// the player's best lap: the same model as light only, brightest round its edges
const GHOST_VS = /* glsl */`attribute vec4 aHub; varying vec3 vW, vN; void main() { vec3 p = position + step(.5, aHub.w) * aHub.xyz; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const ghostMats = () => { const hide = material({ transparent: true, depthWrite: true, vs: GHOST_VS, fs: 'void main() { gl_FragColor = vec4(0.); }' }); hide.colorWrite = false; // first only the depth, so the far side does not shine through
  return [hide, material({ add: true, transparent: true, uniforms: { uC: { value: new THREE.Vector3(.1, .8, 1) }, uA: { value: 1 } }, vs: GHOST_VS, fs: /* glsl */`uniform vec3 uC; uniform float uA; varying vec3 vW, vN; void main() { vec3 rd = normalize(vW - uCam); float e = 1. - abs(dot(normalize(vN), rd)), a = .05 + 1.15 * pow(e, 2.2) + .10 * step(.5, fract(vW.y * 9. - uTime * .8)); gl_FragColor = vec4(uC * a * uA * fogAt(vW).a, 0.); }` })]; };
export const trafficMat = () => material({ defines: { INST: 1 }, uniforms: uniformsFor(), vs: TRAFFIC_VS, fs: CAR_FS });
export const trafficShade = () => { const m = material({ defines: { INST: 1 }, vs: TRAFFIC_VS, fs: 'void main() { gl_FragColor = vec4(1.); }' }); m.side = THREE.DoubleSide; return m; };
