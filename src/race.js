// Drift score, the timed lap through all three districts, and the glowing gates and arrows that mark the way.
import { THREE, U, Build, material } from './gfx.js';
import { deck } from './city.js';
import { makePath, roadHalf } from './autopilot.js';
import { clamp, smooth, store } from './util.js';

const glowMat = (c, o = {}) => material({ add: true, transparent: true, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Vector3(...c) }, uA: { value: 1 } }, vs: `attribute vec3 aOff, aU; varying vec3 vU, vW; void main() { vec4 w = modelMatrix * vec4(aOff, 1.); vW = w.xyz; vU = aU; gl_Position = projectionMatrix * viewMatrix * w; }`, fs: `uniform vec3 uC; uniform float uA; varying vec3 vU, vW; void main() { ${o.fs || 'float a = 1.;'} vec4 f = fogAt(vW); gl_FragColor = vec4(uC * a * uA * f.a, 0.); }` });

export class Race {
  constructor(scene, city) {
    this.scene = scene; this.city = city; this.path = makePath(city.route.lap, 0, true); this.lane = makePath(city.route.lap, 1.9, true); this.intro = makePath(city.route.intro, 1.9); const n = Math.round(this.path.length / 78), step = this.path.length / n; this.n = n; this.gates = [];
    const b = new Build(); for (const s of [-1, 1]) { b.box([0, 0, 0], [s * 1 - .012, 0, -.10], [0, 0, 0], [s * 1 + .012, 6.2, .10], 0); } b.box([0, 0, 0], [-1, 6.0, -.10], [0, 0, 0], [1, 6.28, .10], 0); b.quad([[[0, 0, 0], [-1, 0, 0]], [[0, 0, 0], [1, 0, 0]], [[0, 0, 0], [1, 6.0, 0]], [[0, 0, 0], [-1, 6.0, 0]]], [0, 0, 1], 1); const g = b.geo(THREE.BufferGeometry); // x is scaled to the road width
    const tag = g.attributes.aMat.array, U3 = g.attributes.aU.array, O = g.attributes.aOff.array; for (let i = 0; i < tag.length; i++) { U3[i * 3] = O[i * 3]; U3[i * 3 + 1] = O[i * 3 + 1] / 6; U3[i * 3 + 2] = tag[i]; }
    this.gm = [0, 1].map(k => glowMat([.1, .8, 1], { fs: `float a = vU.z < .5 ? ${k ? '1.1' : '3.6'} : ${k ? '.012' : '(.035 + .10 * smoothstep(.06, 0., abs(fract(vU.y * 1.5 - uTime * .55) - .5) - .42)) * (.35 + .65 * vU.x * vU.x)'};` }));
    for (let i = 0; i < n; i++) { const q = this.path[Math.floor(i * step)], w = roadHalf(city, q.x, q.z, q.yaw), m = new THREE.Mesh(g, this.gm[0]); m.position.set(q.x, deck(q.x, q.z) ?? 0, q.z); m.rotation.y = q.yaw; m.scale.x = w + .5; m.frustumCulled = false; m.layers.disableAll(); m.layers.enable(0); m.layers.enable(1); m.renderOrder = 16; m.visible = false; scene.add(m); this.gates.push({ x: q.x, z: q.z, yaw: q.yaw, w: w + 1.5, m }); }
    // arrows on the outside of the first corner
    const a = new Build(); for (let k = 0; k < 6; k++) for (const s of [0, 1]) { const x = k * 2.1, y0 = s ? 0 : .8, y1 = s ? .8 : 1.6, d0 = s ? -.45 : .45, d1 = s ? .45 : -.45; a.quad([[[0, 0, 0], [x - d0 * .5 - .28, y0, 0]], [[0, 0, 0], [x - d0 * .5 + .28, y0, 0]], [[0, 0, 0], [x - d1 * .5 + .28, y1, 0]], [[0, 0, 0], [x - d1 * .5 - .28, y1, 0]]], [0, 0, 1], k); }
    const ag = a.geo(THREE.BufferGeometry), au = ag.attributes.aU.array, am = ag.attributes.aMat.array; for (let i = 0; i < am.length; i++) au[i * 3 + 2] = am[i]; this.arrowM = glowMat([1, .5, .08], { fs: `float a = (.35 + 3.4 * smoothstep(.75, 1., fract(uTime * 1.1 - vU.z / 6.))) * smoothstep(2.5, 9., distance(vW.xz, uCar.xz));` }); this.arrows = new THREE.Mesh(ag, this.arrowM); this.arrows.frustumCulled = false; this.arrows.layers.enable(1); this.arrows.renderOrder = 16; this.arrows.visible = false; this.arrows.position.set(-283, 1.0, 15.5); this.arrows.rotation.y = -Math.PI * .86; scene.add(this.arrows);
    this.run = { on: false, pts: 0, mult: 1, angle: 0, next: 0, until: -1, last: 0, lost: false, total: store.get('points', 0), best: store.get('slide', 0), quiet: 0, t: 0 }; this.lap = { on: false, t: 0, i: 1, n, best: store.get('lap', 0), last: 0, until: -1, record: false, away: 0 }; this.hint = true; this.show();
  }
  color(c) { for (const m of this.gm) m.uniforms.uC.value.set(...c); }
  show() { const L = this.lap; this.gates.forEach((g, i) => { const next = L.on ? i === L.i % this.n : i === 0 && this.hint, soon = L.on && i === (L.i + 1) % this.n; g.m.visible = next || soon; g.m.material = this.gm[next ? 0 : 1]; }); }
  start() { Object.assign(this.lap, { on: true, t: 0, i: 1, away: 0 }); this.show(); this.on?.('start'); }
  stop(quiet) { if (!this.lap.on) return; this.lap.on = false; this.show(); if (!quiet) this.on?.('dropped'); }
  crash(v, time) { const R = this.run; if (R.on && R.pts > 60 && v > 4.5) Object.assign(R, { on: false, lost: true, pts: 0, until: time + 1.8 }); else if (v > 4.5) R.on = false; }
  bonus(p, time) { this.run.total += p; store.set('points', Math.round(this.run.total)); }
  update(dt, D, px, pz, time) {
    const R = this.run, a = Math.abs(D.beta), sl = D.air <= 0 && D.speed > 6.5 && a > .17 && a < 1.5 && D.u > 0; if (sl) { if (!R.on) Object.assign(R, { on: true, pts: 0, t: 0, mult: 1, until: -1 }); R.quiet = 0; R.t += dt; R.mult = Math.min(5, 1 + Math.floor(R.t / 1.8)); R.next = R.mult >= 5 ? 1 : (R.t % 1.8) / 1.8; R.angle = a * 57.3; R.pts += dt * D.speed * R.angle * .20 * R.mult; }
    else if (R.on) { R.quiet += dt; R.angle *= Math.exp(-4 * dt); if (R.quiet > .85) { R.on = false; if (R.pts > 60) { Object.assign(R, { last: R.pts, lost: false, until: time + 1.6, total: R.total + R.pts }); if (R.pts > R.best) { R.best = R.pts; store.set('slide', Math.round(R.best)); } store.set('points', Math.round(R.total)); this.on?.('bank', R.pts); } } }
    const through = g => { const f = (x, z) => (x - g.x) * Math.sin(g.yaw) + (z - g.z) * Math.cos(g.yaw), s0 = f(px, pz), s1 = f(D.x, D.z), side = Math.abs((D.x - g.x) * Math.cos(g.yaw) - (D.z - g.z) * Math.sin(g.yaw)); return s0 < 0 && s1 >= 0 && s1 - s0 < 12 && side < g.w; };
    const L = this.lap; if (!L.on) { if (through(this.gates[0])) this.start(); return; } L.t += dt; const g = this.gates[L.i % this.n]; if (through(g)) { if (L.i === this.n) { L.last = L.t; L.record = !L.best || L.t < L.best; if (L.record) { L.best = L.t; store.set('lap', +L.t.toFixed(3)); } L.until = time + 7; this.on?.('lap', L.t); Object.assign(L, { t: 0, i: 1 }); } else { L.i++; this.on?.('gate', L.i); } L.away = 0; this.show(); } else { const d = Math.hypot(D.x - g.x, D.z - g.z); L.away = d > 330 ? L.away + dt : Math.max(0, L.away - dt); if (L.away > 9) this.stop(); }
  }
}
