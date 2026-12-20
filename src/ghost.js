// The player's best lap, kept as five points a second and played back as a see-through car to race against.
import { THREE } from './gfx.js';
import { trafficModel, ghostMats } from './car.js';
import { deck } from './city.js';
import { CARS } from './save.js';
import { clamp, smooth, store, wrapPi } from './util.js';
const HZ = 5, CABIN = [9, 10, 11, 17];

const write = list => { const b = new Uint8Array(Int16Array.from(list.flatMap(([x, z, yaw]) => [x * 20, z * 20, wrapPi(yaw) / Math.PI * 32767])).buffer); let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); }; // 5 cm steps, 6 bytes a point
const read = s => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)), a = new Int16Array(b.buffer, 0, b.length >> 1), out = []; for (let i = 0; i + 2 < a.length; i += 3) out.push([a[i] / 20, a[i + 1] / 20, a[i + 2] / 32767 * Math.PI]); return out; };

export class Ghost {
  constructor(scene) {
    this.scene = scene; this.now = []; this.marks = []; this.on = false; this.load();
  }
  load() {
    this.best = null; const g = store.get('ghost', null); try { if (g && CARS.includes(g.car) && g.time > 0) { const pts = read(g.pts); if (pts.length > 100) this.best = { car: g.car, time: g.time, marks: Array.isArray(g.marks) ? g.marks : [], pts }; } } catch { /* damaged: the next best lap replaces it */ }
  }
  async model() { // built when it is first needed
    const n = this.best?.car; if (!n || this.name === n) return; this.name = n; let m; try { m = await trafficModel(n, CABIN); } catch { this.name = null; return; } if (this.name !== n) return; if (this.root) { this.scene.remove(this.root); this.root.children[0].geometry.dispose(); } this.mats ||= ghostMats(); this.root = new THREE.Group(); this.root.visible = false; m.g.instanceCount = 1;
    this.mats.forEach((q, i) => { const x = new THREE.Mesh(m.g, q); x.frustumCulled = false; x.renderOrder = 14 + i; x.layers.disableAll(); x.layers.enable(0); x.layers.enable(1); this.root.add(x); }); this.scene.add(this.root);
  }
  color(c) { this.mats ||= ghostMats(); this.mats[1].uniforms.uC.value.set(...c.map(v => .55 + v * .45)); } // paler than the gates, so it stands out from them
  begin() { this.now = []; this.marks = []; this.on = !!this.best; if (this.best) this.model(); }
  record(t, D) { while (this.now.length <= t * HZ) this.now.push([D.x, D.z, D.yaw]); }
  // time at a gate: how far ahead (-) or behind (+) the best lap this one is
  split(i, t) { this.marks[i] = Math.round(t * 100) / 100; const b = this.best?.marks[i]; return b ? t - b : null; }
  keep(car, time) { this.best = { car, time, marks: this.marks, pts: this.now }; store.set('ghost', { car, time: Math.round(time * 1000) / 1000, marks: this.marks, pts: write(this.now) }); }
  hide() { this.on = false; if (this.root) this.root.visible = false; }
  forget() { this.hide(); this.best = null; store.set('ghost', null); }
  // where the ghost is t seconds into the lap
  at(t) { const P = this.best.pts, u = clamp(t * HZ, 0, P.length - 1.001), i = Math.floor(u), f = u - i, a = P[Math.max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[Math.min(i + 2, P.length - 1)], m = k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f); return { x: m(0), z: m(1), yaw: b[2] + wrapPi(c[2] - b[2]) * f }; }
  update(t, me) {
    const r = this.root; if (!r) return; if (!this.on || !this.best || t > this.best.time + .4 || this.name !== this.best.car) { r.visible = false; return; }
    const q = this.at(t), s = Math.sin(q.yaw), c = Math.cos(q.yaw), y = deck(q.x, q.z) ?? 0, near = Math.hypot(q.x - me.x, q.z - me.z); r.position.set(q.x, y, q.z); r.rotation.set(-Math.atan(((deck(q.x + s, q.z + c) ?? 0) - (deck(q.x - s, q.z - c) ?? 0)) / 2), q.yaw, 0, 'YXZ'); this.mats[1].uniforms.uA.value = smooth(2.5, 8, near); r.visible = near > 2.5; this.pos = q; // fades out when it would sit on top of the player
  }
}
