// Three computer drivers for the river race. They have the same physics as the player and are drawn with the traffic.
import { U } from './gfx.js';
import { Drive } from './physics.js';
import { Autopilot, makePath } from './autopilot.js';
import { clamp, damp, wrapPi } from './util.js';

// lane: metres left of the middle of the road. pace: how hard they push. lap, race and slide: their results on the records board.
// Their lap and race times were really driven, each alone on an empty road (node tools/sim.mjs alone). The slides are targets set by hand.
export const RIVALS = [
  { name: 'Juno', car: 'moth', paint: [.78, .12, .34], lane: 2.0, pace: .62, lap: 170.7, race: 86.18, slide: 900 },
  { name: 'Brick', car: 'anvil', paint: [.80, .19, .02], lane: 3.2, pace: .68, lap: 158.47, race: 80.63, slide: 4200 },
  { name: 'Vesper', car: 'static', paint: [.01, .30, .34], lane: 2.6, pace: .74, lap: 148.53, race: 75.62, slide: 1800 },
];
const CABIN = [9, 10, 11, 17]; // seats and dashboard: nobody can see them through dark glass

// Two driven cars against each other: three circles along each, pushed apart and bounced by their weight.
export function shunt(a, b) {
  if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 36) return 0; let worst = 0; const A = a.spec.mass, B = b.spec.mass, ra = a.hw, rb = b.hw, oa = a.hl - ra, ob = b.hl - rb;
  for (const i of [oa, 0, -oa]) for (const j of [ob, 0, -ob]) {
    const ax = a.x + Math.sin(a.yaw) * i, az = a.z + Math.cos(a.yaw) * i, bx = b.x + Math.sin(b.yaw) * j, bz = b.z + Math.cos(b.yaw) * j; let nx = ax - bx, nz = az - bz; const d = Math.hypot(nx, nz), dep = ra + rb - d; if (dep <= 0 || d < 1e-3) continue; nx /= d; nz /= d;
    const k = B / (A + B); a.x += nx * dep * k; a.z += nz * dep * k; b.x -= nx * dep * (1 - k); b.z -= nz * dep * (1 - k);
    const hx = bx + nx * rb, hz = bz + nz * rb, px = hx - a.x, pz = hz - a.z, qx = hx - b.x, qz = hz - b.z, vn = (a.vx + a.r * pz - b.vx - b.r * qz) * nx + (a.vz - a.r * px - b.vz + b.r * qx) * nz; if (vn >= 0) continue;
    const c1 = pz * nx - px * nz, c2 = qz * nx - qx * nz, J = -1.15 * vn / (1 / A + 1 / B + c1 * c1 / a.I + c2 * c2 / b.I); a.vx += J * nx / A; a.vz += J * nz / A; a.r += clamp(c1 * J / a.I, -1.2, 1.2); b.vx -= J * nx / B; b.vz -= J * nz / B; b.r -= clamp(c2 * J / b.I, -1.2, 1.2);
    a.hits.push({ x: hx, z: hz, nx, nz, v: -vn, t: 0, car: true }); b.hits.push({ x: hx, z: hz, nx: -nx, nz: -nz, v: -vn, t: 0, car: true }); worst = Math.max(worst, -vn);
  } return worst;
}

export class Rivals {
  constructor({ city, traffic, fx }) { Object.assign(this, { city, traffic, fx }); this.list = []; this.on = false; }
  async load() { // their cars are only downloaded for a race
    if (!this.list.length) { const k = await Promise.all(RIVALS.map(r => this.traffic.adopt(r.car, CABIN))); this.list = RIVALS.map((r, i) => ({ ...r, m: k[i], D: new Drive(this.city), seed: .2 + i * .3, spin: 0, steer: 0, ind: 0, dip: 0, br: 0, v: 0, d: 1e6 })); this.list.forEach(r => r.D.set(r.car, this.traffic.models[r.m].meta)); } return this.list;
  }
  // pts: the corners of the course, with some road before the start and after the finish. slots: where each car waits. faster: extra pace after the player has won before
  grid(pts, { from, to, len }, slots, faster = 0) {
    this.len = len; this.on = true; this.going = false; this.list.forEach((r, i) => {
      const path = makePath(pts, r.lane), s = slots[i], half = path.length >> 1, close = ([x, z], a, b) => { let k = a, bd = 1e9; for (let j = a; j < b; j++) { const d = (path[j].x - x) ** 2 + (path[j].z - z) ** 2; if (d < bd) { bd = d; k = j; } } return k; }; // the course crosses its own start, so look in the right half
      r.i0 = close(from, 0, half); r.i1 = close(to, half, path.length); r.A = new Autopilot(path, { pace: r.pace, lane: r.lane }); r.A.i = close([s.x, s.z], 0, half); r.base = r.pace + faster; r.D.place(s.x, s.z, s.yaw); Object.assign(r, { time: 0, stuck: 0, spin: 0, br: 1, done: false, gone: false, s: 0, far: 0, idle: 0, saved: 0 }); this.pose(r, 0);
    }); this.traffic.extra = [...this.list];
  }
  go() { this.going = true; }
  clear() { this.on = this.going = false; this.traffic.extra = []; }
  pose(r, dt) { const D = r.D; r.x = D.x; r.z = D.z; r.y = D.y + D.kerb; r.yaw = D.yaw; r.vx = D.vx; r.vz = D.vz; r.r = D.r; r.v = D.speed; r.steer = D.delta; r.spin = (r.spin + D.u / D.rw * dt) % 6.28318; r.dip = damp(r.dip, -D.slope + clamp(D.bp * 1.4, -.03, .03), 12, dt); r.br = damp(r.br, D.brake > .08 || !this.going ? 1 : 0, 14, dt); }
  // me: the player's physics. at: metres the player has covered. clock: race time. fair: hold nobody back any more
  update(dt, me, at, clock, fair) {
    if (!this.on) return; this.seen ||= { city: this.city, cars: [] }; const you = this.you ||= {}; Object.assign(you, { x: me.x, z: me.z, yaw: me.yaw, v: me.speed });
    for (const r of this.list) {
      if (r.gone) continue; const D = r.D; D.wet = U.uWet.value; let inp = { steer: 0, gas: 0, brake: 0, hand: true }; // the handbrake only: a held brake pedal would turn into reverse
      if (this.going) {
        // keep the race close: a rival far in front eases off, one far behind tries harder
        const gap = r.s - at, hold = fair || r.done ? 0 : gap > 0 ? -clamp((gap - 12) / 400, 0, .24) : clamp((-gap - 30) / 900, 0, .07); r.A.pace = Math.max(.42, r.base + hold) * (r.done ? .55 : 1);
        const seen = this.seen.cars; seen.length = 0; for (const c of this.traffic.cars) if (!c.off && Math.abs(c.x - D.x) < 220 && Math.abs(c.z - D.z) < 220) seen.push(c); for (const o of this.list) if (o !== r && !o.gone) seen.push(o); seen.push(you); inp = r.A.i > r.A.p.length - 26 ? { steer: 0, gas: 0, brake: D.speed > 1 ? .7 : 0, hand: D.speed <= 1 } : r.A.drive(D, dt, this.seen);
      }
      D.advance(inp, dt); this.traffic.hit(D);
    }
    const L = this.list.filter(r => !r.gone); L.forEach((r, i) => { shunt(me, r.D); for (const o of L.slice(i + 1)) shunt(r.D, o.D); });
    for (const r of L) {
      const D = r.D; for (const h of D.hits) { if (h.post) this.fx.fell(D.knocked, -h.nx, -h.nz, D.speed); else if (h.v > 3 && Math.hypot(D.x - me.x, D.z - me.z) < 70) this.fx.burst(h.x, .4, h.z, h.nx, h.nz, h.v, 8); } D.hits.length = 0; D.knocked = null; D.bump = D.landed = D.shifted = 0;
      this.pose(r, dt); r.d = Math.hypot(D.x - me.x, D.z - me.z); if (!this.going) continue; r.s = Math.max(r.s, clamp((r.A.i - r.i0) / (r.i1 - r.i0)) * this.len); // measured along the course, whichever lane it drives in
      if (!r.done && r.A.i >= r.i1) { r.done = true; r.time = clock; }
      if (r.done && r.d > 150 && r.A.i > r.i1 + 70) { r.gone = true; this.traffic.extra = this.traffic.extra.filter(o => o !== r); continue; } // home and out of sight
      // spun, wedged or off the street: put it back on its line, out of the player's sight if possible
      r.stuck = r.done ? 0 : D.speed < 1.5 || r.A.off > 13 || Math.abs(wrapPi(D.yaw - r.A.p[r.A.i].yaw)) > 1.9 ? r.stuck + dt : Math.max(0, r.stuck - dt * 2); if (r.A.i > r.far) { r.far = r.A.i; r.idle = 0; } else if (!r.done) r.idle += dt; if (r.stuck > 3.2 && (r.d > 45 || r.stuck > 5) || r.idle > 8) this.rescue(r); // idle: rocking back and forth without getting anywhere
    }
  }
  rescue(r) { const k = Math.min(r.A.i + 2, r.A.p.length - 1), q = r.A.p[k], busy = [...this.traffic.cars, ...this.list].some(c => c !== r && !c.off && Math.hypot(c.x - q.x, c.z - q.z) < 7) || Math.hypot(this.you.x - q.x, this.you.z - q.z) < 7; if (busy && r.stuck < 9 && r.idle < 12) return; r.D.place(q.x, q.z, q.yaw); r.D.vx = Math.sin(q.yaw) * 9; r.D.vz = Math.cos(q.yaw) * 9; Object.assign(r.A, { i: k, o: 0, side: 0, stuck: 0, back: 0 }); r.stuck = r.idle = 0; r.saved++; }
  // when a rival that is still on the road would finish
  eta(r, clock) { return r.done ? r.time : clock + Math.max(.3, (this.len - r.s) / clamp(r.v, 18, 45)); }
}
