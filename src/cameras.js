// The four driving views, the look around the car in the menu, and the slow tour of the city.
import { THREE } from './gfx.js';
import { deck, riverC } from './city.js';
import { clamp, damp, lerp, smooth, wrapPi, rng } from './util.js';
export const VIEWS = ['Behind', 'Hood', 'Inside', 'Movie'];
const R = rng(404), v3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = v3(0, 1, 0);

export class Cameras {
  constructor(cam, city) { this.cam = cam; this.city = city; this.mode = 0; this.yaw = 0; this.dist = 5.6; this.fov = 62; this.shake = 0; this.pos = v3(0, 2, 0); this.look = v3(0, 1, 5); this.vel = v3(0, 0, 0); this.cut = true; this.spot = null; this.orbit = 0; this.tip = 0; this.head = [0, 0]; }
  solidAt(x, z, pad = .5) { for (const b of this.city.near(x, z).s) { const dx = x - b.x, dz = z - b.z; if (Math.abs(b.c * dx - b.s * dz) < b.hx + pad && Math.abs(b.s * dx + b.c * dz) < b.hz + pad) return true; } return false; }
  clear(ax, az, bx, bz, pad = .3) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5); for (let i = 1; i < n; i++) { const t = i / n; if (this.solidAt(lerp(ax, bx, t), lerp(az, bz, t), pad)) return false; } return true; }
  set(m) { this.mode = m; this.cut = true; this.spot = null; }
  apply(dt, fov, near = .22) { const c = this.cam; if (this.cut) this.fov = fov; else this.fov = damp(this.fov, fov, 6, dt); c.fov = this.fov; c.near = near; c.position.copy(this.pos); c.up.copy(UP); c.lookAt(this.look); if (this.shake > .001) { const s = this.shake * this.shake; c.rotation.x += (R() - .5) * s * .07; c.rotation.y += (R() - .5) * s * .07; c.rotation.z += (R() - .5) * s * .08; this.shake = Math.max(0, this.shake - dt * 1.9); } c.updateProjectionMatrix(); }
  // v: the smoothed car position for this frame, D: the physics, car: the model
  update(dt, v, D, car, o = {}) {
    const old = this.pos.clone(), was = this.cut, sp = D.speed, m = o.view ?? this.mode, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
    if (m === 0) {
      const back = o.back ? Math.PI : 0, slip = sp > 5 ? clamp(D.beta, -.9, .9) : 0, want = v.yaw + slip * .62 * Math.sign(D.u || 1) + back; if (this.cut || this.wasBack !== !!o.back) this.yaw = want; else this.yaw = wrapPi(this.yaw + wrapPi(want - this.yaw) * (1 - Math.exp(-(4.2 + sp * .05) * dt))); this.wasBack = !!o.back;
      const k = smooth(0, 62, sp), dist = lerp(5.5, 6.5, k) + clamp(D.ax, -10, 10) * .035; this.dist = this.cut ? dist : damp(this.dist, dist, 4, dt); const h = lerp(1.72, 1.42, k) + (o.high || 0), a = this.yaw + this.orbit; let x = v.x - Math.sin(a) * this.dist, z = v.z - Math.cos(a) * this.dist;
      for (let i = 0; i < 6 && this.solidAt(x, z, .35); i++) { x = lerp(x, v.x, .16); z = lerp(z, v.z, .16); } const gy = Math.max(deck(x, z) ?? 0, 0), y = Math.max(v.y + h + this.tip * 3, gy + .5); this.pos.set(x, this.cut ? y : damp(old.y, y, 9, dt), z); this.look.set(v.x + Math.sin(a) * 4.5, v.y + 1.02 - this.tip * .5, v.z + Math.cos(a) * 4.5); this.apply(dt, (this.cam.aspect < 1 ? 78 : 60) + 17 * k);
    } else if (m === 1 || m === 2) {
      const M = car.body.matrixWorld, inside = m === 2, e = inside ? car.eye.clone() : v3(0, car.meta.screenB[2] + .13, -car.meta.screenB[1] + .10); this.head[0] = damp(this.head[0], clamp(-D.ay * .0042, -.05, .05), 5, dt); this.head[1] = damp(this.head[1], clamp(-D.ax * .0040, -.05, .05), 5, dt); if (inside) { e.x += this.head[0]; e.z += this.head[1] - .03; e.y += .022; }
      const turn = o.back ? Math.PI : inside ? clamp(D.delta * .34 + D.r * .10, -.30, .30) : clamp(D.delta * .10, -.1, .1), l = e.clone().add(v3(Math.sin(turn) * 10, o.back ? 0 : inside ? -.50 : -.42, Math.cos(turn) * 10)); this.pos.copy(e).applyMatrix4(M); this.look.copy(l).applyMatrix4(M); this.apply(dt, (this.cam.aspect < 1 ? 80 : inside ? 67 : 64) + (inside ? 5 : 14) * smooth(0, 62, sp), inside ? .06 : .10); const up = v3(0, 1, 0).transformDirection(M), q = this.cam; q.up.copy(inside ? up.lerp(UP, .45).normalize() : up); q.lookAt(this.look); if (this.shake > .001) q.rotation.z += (R() - .5) * this.shake * .03;
    } else this.movie(dt, v, D);
    if (was) this.vel.set(0, 0, 0); else if (dt > 0) this.vel.lerp(v3(this.pos.x - old.x, this.pos.y - old.y, this.pos.z - old.z).divideScalar(dt), .5); const c = this.cut || this.jumped; this.cut = this.jumped = false; return c;
  }
  movie(dt, v, D) { // a camera by the roadside that cuts to the next spot after the car has gone past
    const s = this.spot, dx = v.x - (s?.x ?? 0), dz = v.z - (s?.z ?? 0), dir = D.speed > 2 ? Math.atan2(D.vx, D.vz) : v.yaw; if (s) { s.t += dt; s.chk = (s.chk || 0) - dt; if (s.chk < 0) { s.chk = .2; s.block = this.clear(s.x, s.z, v.x, v.z, 0) ? 0 : (s.block || 0) + 1; } }
    const gone = s && (dx * Math.sin(dir) + dz * Math.cos(dir)) > 26 + D.speed * .5; if (!s || gone || s.t > 9 || s.block > 2) {
      let best = null; for (let k = 0; k < 26; k++) { const kind = k % 4, f = (kind === 2 ? 8 : 18) + R() * 26 + D.speed * (kind === 2 ? .4 : .9), side = (R() < .5 ? -1 : 1) * (4.2 + R() * 7.5), x = v.x + Math.sin(dir) * f + Math.cos(dir) * side, z = v.z + Math.cos(dir) * f - Math.sin(dir) * side, dk = deck(x, z); if (this.solidAt(x, z, 1.2) || dk === null && Math.abs(x - riverC(z)) < 84 && this.city.height(x, z) === 0 && this.overWater(x, z) || !this.clear(x, z, v.x, v.z, .4)) continue; best = { x, z, y: (dk ?? this.city.height(x, z)) + [.38, 1.5, 5.6, .9][kind], t: 0, zoom: [1, .82, 1.1, .62][kind], sway: R() * 6 }; break; }
      if (!best) { const a = v.yaw + 2.6 + R(); best = { x: v.x - Math.sin(a) * 7, z: v.z - Math.cos(a) * 7, y: v.y + 2.2, t: 0, zoom: 1, sway: 0, chase: 1 }; } this.spot = best; this.jumped = true;
    }
    const q = this.spot; if (q.chase) { q.x += D.vx * dt * .92; q.z += D.vz * dt * .92; } this.pos.set(q.x, q.y, q.z); const d = Math.hypot(v.x - q.x, v.z - q.z), lead = D.speed * .10; const L = v3(v.x + Math.sin(dir) * lead, v.y + .72, v.z + Math.cos(dir) * lead); if (this.jumped) this.look.copy(L); else this.look.lerp(L, 1 - Math.exp(-11 * dt)); this.look.y += Math.sin(q.t * 1.3 + q.sway) * .004; if (this.jumped) this.cut = true; this.apply(dt, clamp(2 * Math.atan(3.4 / Math.max(d, 4)) * 57.3 / q.zoom, 11, 62), .2);
  }
  overWater(x, z) { const c = riverC(z); return Math.abs(x - c) < 46 + 30 * smooth(-500, 250, z); }
  // slow circle around the car for the start menu
  menu(dt, t, car, shift) { const a = car.yaw + 2.55 + Math.sin(t * .085) * .95, d = this.cam.aspect < 1 ? 8.4 : 6.5, tx = Math.cos(a) * shift, tz = -Math.sin(a) * shift; this.pos.set(car.x + Math.sin(a) * d + 0 * tx, car.y + 1.05 + .35 * Math.sin(t * .11), car.z + Math.cos(a) * d); const r = v3(-Math.cos(a), 0, Math.sin(a)); this.look.set(car.x + r.x * shift, car.y + .62, car.z + r.z * shift); const c = this.cut; this.apply(dt, this.cam.aspect < 1 ? 50 : 40, .2); this.cut = false; return c; }
}

// The tour: eight long takes, each a smooth path for the camera and for the point it looks at.
const TOUR = [
  { s: 11, f: [42, 50], p: [[-269, 1.0, -232], [-268.5, 1.3, -205], [-268, 2.4, -172], [-268, 6.5, -138]], l: [[-268, 3.2, -190], [-268, 3.6, -160], [-268, 5, -120], [-266, 16, -60]] },
  { s: 11, f: [52, 58], p: [[-268, 9, -118], [-267, 26, -70], [-262, 60, -6], [-240, 92, 70]], l: [[-266, 22, -40], [-262, 50, 40], [-230, 78, 150], [-60, 60, 300]] },
  { s: 11, f: [46, 40], p: [[-100, 2.2, 168], [-101, 2.6, 206], [-100, 3.6, 246], [-96, 7.5, 284]], l: [[-100, 9, 240], [-99, 14, 290], [-90, 18, 330], [30, 14, 304]] },
  { s: 12, f: [44, 50], p: [[108, 5, 338], [140, 10, 332], [186, 19, 327], [244, 25, 322]], l: [[190, 12, 302], [214, 16, 300], [262, 14, 299], [330, 9, 300]] },
  { s: 11, f: [48, 44], p: [[420, 2.4, 306], [462, 3.4, 304], [486, 8, 268], [486, 22, 214]], l: [[480, 6, 290], [500, 8, 262], [500, 12, 210], [420, 16, 90]] },
  { s: 11, f: [40, 46], p: [[334, 15, 60], [330, 19, 14], [322, 22, -42], [306, 24, -112]], l: [[300, 20, -30], [300, 22, -90], [290, 22, -180], [262, 24, -420]] },
  { s: 12, f: [46, 38], p: [[262, 3.2, -420], [256, 5, -474], [252, 9.5, -536], [250, 15, -606]], l: [[252, 14, -600], [250, 22, -690], [250, 28, -735], [250, 34, -745]] },
  { s: 12, f: [50, 56], p: [[60, 46, -330], [-20, 70, -260], [-110, 96, -170], [-196, 128, -62]], l: [[-40, 8, -200], [-100, 20, -90], [-160, 46, 60], [-220, 70, 250]] },
];
const crv = (P, t) => { const u = t * (P.length - 1), i = Math.min(Math.floor(u), P.length - 2), f = u - i, a = P[Math.max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[Math.min(i + 2, P.length - 1)]; return [0, 1, 2].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
export const TOUR_LENGTH = TOUR.reduce((s, q) => s + q.s, 0);
export function tourAt(t) { t %= TOUR_LENGTH; let i = 0; while (t > TOUR[i].s) t -= TOUR[i++].s; const q = TOUR[i], k = t / q.s, e = k * .82 + .18 * (k * k * (3 - 2 * k)); return { i, pos: crv(q.p, e), look: crv(q.l, e), fov: lerp(q.f[0], q.f[1], k), fade: clamp(Math.min(t, q.s - t) / .45) }; }
