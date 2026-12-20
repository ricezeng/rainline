// Glowing gates along a course, the drift score, and the timed lap through all three districts.
import { THREE, U, Build, material } from './gfx.js';
import { deck } from './city.js';
import { makePath, roadHalf } from './autopilot.js';
import { clamp } from './util.js';

export const glowMat = (c, o = {}) => material({ add: true, transparent: true, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Vector3(...c) }, uA: { value: 1 } }, vs: `attribute vec3 aOff, aU; varying vec3 vU, vW, vO; void main() { vec4 w = modelMatrix * vec4(aOff, 1.); vW = w.xyz; vU = aU; vO = aOff; gl_Position = projectionMatrix * viewMatrix * w; }`, fs: `uniform vec3 uC; uniform float uA; varying vec3 vU, vW, vO; void main() { ${o.fs || 'float a = 1.;'} vec4 f = fogAt(vW); ${o.far ? 'f.a = mix(1., f.a, .5);' : ''} gl_FragColor = vec4(uC * a * uA * f.a, 0.); }` });

let GATE = null; // one gate shape for every course; x is scaled to the road width
const gateShape = () => {
  const b = new Build(); for (const s of [-1, 1]) b.box([0, 0, 0], [s * 1 - .012, 0, -.10], [0, 0, 0], [s * 1 + .012, 6.2, .10], 0); b.box([0, 0, 0], [-1, 6.0, -.10], [0, 0, 0], [1, 6.28, .10], 0); b.quad([[[0, 0, 0], [-1, 0, 0]], [[0, 0, 0], [1, 0, 0]], [[0, 0, 0], [1, 6.0, 0]], [[0, 0, 0], [-1, 6.0, 0]]], [0, 0, 1], 1); const g = b.geo(THREE.BufferGeometry);
  const tag = g.attributes.aMat.array, U3 = g.attributes.aU.array, O = g.attributes.aOff.array; for (let i = 0; i < tag.length; i++) { U3[i * 3] = O[i * 3]; U3[i * 3 + 1] = O[i * 3 + 1] / 6; U3[i * 3 + 2] = tag[i]; } return g;
};
const gateMat = (c, post, sheet) => glowMat(c, { fs: `float a = vU.z < .5 ? ${post} : ${sheet};` });

// A line of gates across a street path. Closed: the last gate is the first one again. Open: the last gate is the finish.
export class Course {
  constructor(scene, city, pts, { closed = false, gap = 78 } = {}) {
    GATE ||= gateShape(); const path = this.path = makePath(pts, 0, closed), n = this.n = Math.round(path.length / (gap / 3)), step = (path.length - 1) / n; this.closed = closed; this.gates = [];
    this.gm = [gateMat([.1, .8, 1], '3.6', '(.035 + .10 * smoothstep(.06, 0., abs(fract(vU.y * 1.5 - uTime * .55) - .5) - .42)) * (.35 + .65 * vU.x * vU.x)'), gateMat([.1, .8, 1], '1.1', '.012'), gateMat([1, .95, .85], '4.', '.10 * step(.5, fract((floor(vU.x * 9.) + floor(vU.y * 6.)) * .5)) * (.5 + .5 * vU.y)')]; // next, the one after, and a chequered finish
    for (let i = 0; i < (closed ? n : n + 1); i++) { const s = Math.floor(i * step), q = path[s], w = roadHalf(city, q.x, q.z, q.yaw), m = new THREE.Mesh(GATE, this.gm[0]); m.position.set(q.x, deck(q.x, q.z) ?? 0, q.z); m.rotation.y = q.yaw; m.scale.x = w + .5; m.frustumCulled = false; m.layers.disableAll(); m.layers.enable(0); m.layers.enable(1); m.renderOrder = 16; m.visible = false; scene.add(m); this.gates.push({ x: q.x, z: q.z, yaw: q.yaw, w: w + 1.5, s: s * 3, m }); }
  }
  color(c) { for (const m of this.gm.slice(0, 2)) m.uniforms.uC.value.set(...c); }
  // light up gate number `next` and, faintly, the one after it
  show(next = -1, soon = -1) { this.gates.forEach((g, i) => { g.m.visible = i === next || i === soon; g.m.material = this.gm[i === next ? !this.closed && i === this.n ? 2 : 0 : 1]; }); }
  // did the car go through this gate, the right way, since the last frame?
  through(g, px, pz, D) { const f = (x, z) => (x - g.x) * Math.sin(g.yaw) + (z - g.z) * Math.cos(g.yaw), s0 = f(px, pz), s1 = f(D.x, D.z), side = Math.abs((D.x - g.x) * Math.cos(g.yaw) - (D.z - g.z) * Math.sin(g.yaw)); return s0 < 0 && s1 >= 0 && s1 - s0 < 12 && side < g.w; }
}

export class Race {
  constructor(scene, city, save, ghost) {
    this.scene = scene; this.city = city; this.save = save; this.ghost = ghost; this.course = new Course(scene, city, city.route.lap, { closed: true }); const { path, gates, n } = this.course; Object.assign(this, { path, gates, n }); this.lane = makePath(city.route.lap, 1.9, true); this.intro = makePath(city.route.intro, 1.9);
    // arrows on the outside of the first corner
    const a = new Build(); for (let k = 0; k < 6; k++) for (const s of [0, 1]) { const x = k * 2.1, y0 = s ? 0 : .8, y1 = s ? .8 : 1.6, d0 = s ? -.45 : .45, d1 = s ? .45 : -.45; a.quad([[[0, 0, 0], [x - d0 * .5 - .28, y0, 0]], [[0, 0, 0], [x - d0 * .5 + .28, y0, 0]], [[0, 0, 0], [x - d1 * .5 + .28, y1, 0]], [[0, 0, 0], [x - d1 * .5 - .28, y1, 0]]], [0, 0, 1], k); }
    const ag = a.geo(THREE.BufferGeometry), au = ag.attributes.aU.array, am = ag.attributes.aMat.array; for (let i = 0; i < am.length; i++) au[i * 3 + 2] = am[i]; this.arrowM = glowMat([1, .5, .08], { fs: `float a = (.35 + 3.4 * smoothstep(.75, 1., fract(uTime * 1.1 - vU.z / 6.))) * smoothstep(2.5, 9., distance(vW.xz, uCar.xz));` }); this.arrows = new THREE.Mesh(ag, this.arrowM); this.arrows.frustumCulled = false; this.arrows.layers.enable(1); this.arrows.renderOrder = 16; this.arrows.visible = false; this.arrows.position.set(-283, 1.0, 15.5); this.arrows.rotation.y = -Math.PI * .86; scene.add(this.arrows);
    this.run = { on: false, pts: 0, mult: 1, angle: 0, next: 0, until: -1, last: 0, lost: false, best: save.best('slide'), quiet: 0, t: 0 }; this.lap = { on: false, t: 0, i: 1, n, best: save.best('lap'), last: 0, until: -1, record: false, away: 0 }; this.hint = true; this.off = false; this.show(); // off: no timed lap while a quest or a race is on
  }
  color(c) { this.course.color(c); }
  show() { const L = this.lap; if (this.off) this.course.show(); else if (L.on) this.course.show(L.i % this.n, (L.i + 1) % this.n); else this.course.show(this.hint ? 0 : -1); }
  free(on) { this.off = !on; if (!on) this.stop(true); this.show(); } // hand the streets over to a quest or race, or take them back
  start(again) { Object.assign(this.lap, { on: true, t: 0, i: 1, away: 0, gap: null }); this.ghost?.begin(this.car); this.show(); if (!again) this.on?.('start'); }
  stop(quiet) { if (!this.lap.on) return; this.lap.on = false; this.ghost?.hide(); this.show(); if (!quiet) this.on?.('dropped'); }
  crash(v, time) { const R = this.run; if (R.on && R.pts > 60 && v > 4.5) Object.assign(R, { on: false, lost: true, pts: 0, until: time + 1.8 }); else if (v > 4.5) R.on = false; }
  update(dt, D, px, pz, time) {
    const R = this.run, a = Math.abs(D.beta), sl = D.air <= 0 && D.speed > 6.5 && a > .17 && a < 1.5 && D.u > 0; if (sl) { if (!R.on) Object.assign(R, { on: true, pts: 0, t: 0, mult: 1, until: -1 }); R.quiet = 0; R.t += dt; R.mult = Math.min(5, 1 + Math.floor(R.t / 1.8)); R.next = R.mult >= 5 ? 1 : (R.t % 1.8) / 1.8; R.angle = a * 57.3; R.pts += dt * D.speed * R.angle * .20 * R.mult; }
    else if (R.on) { R.quiet += dt; R.angle *= Math.exp(-4 * dt); if (R.quiet > .85) { R.on = false; if (R.pts > 60) { Object.assign(R, { last: R.pts, lost: false, until: time + 1.6 }); this.save.earn(R.pts); R.record = this.save.record('slide', Math.round(R.pts), this.car); R.best = this.save.best('slide'); this.on?.('bank', R.pts); } } }
    const L = this.lap, C = this.course; if (this.off) return; if (!L.on) { if (C.through(this.gates[0], px, pz, D)) this.start(); return; }
    L.t += dt; this.ghost?.record(L.t, D); const g = this.gates[L.i % this.n];
    if (C.through(g, px, pz, D)) {
      L.gap = this.ghost?.split(L.i, L.t) ?? null; L.gapT = time + 2.4; L.away = 0; if (L.i < this.n) { L.i++; this.on?.('gate', L.i); this.show(); return; }
      L.last = L.t; L.until = time + 7; L.record = this.save.record('lap', L.t, this.car); L.best = this.save.best('lap'); if (L.record) this.ghost?.keep(this.car, L.t); this.on?.('lap', L.t); this.start(true);
    } else { const d = Math.hypot(D.x - g.x, D.z - g.z); L.away = d > 330 ? L.away + dt : Math.max(0, L.away - dt); if (L.away > 9) this.stop(); }
  }
}
