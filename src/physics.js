// How the car moves. 120 small steps a second: tyres that grip, let go and catch again, weight that shifts, gears, kerbs, jumps and crashes.
import { clamp, lerp, smooth, damp, wrapPi } from './util.js';
import { bankL, bankR, deck, BRIDGES, EDGE } from './city.js';

export const STEP = 1 / 120, G = 9.81;
// k: pull. vg: how fast each gear can go, as a share of top speed. loose: how easily the tail lets go.
export const SPECS = {
  riptide: { name: 'Riptide', kind: 'Low sports car', note: 'Balanced. Slides when you ask, catches when you stop asking.', mass: 1380, top: 240, grip: 1.36, k: 1.9, cg: .50, h: .44, turn: 1.0, loose: .22, counter: .72, inertia: 1.62, gears: [.25, .40, .56, .72, .87, 1.04], front: 0, voice: 0 },
  moth: { name: 'Moth', kind: 'Small coupe', note: 'Light and quick to turn. Lives for tight corners.', mass: 960, top: 195, grip: 1.30, k: 1.168, cg: .52, h: .46, turn: 1.20, loose: .21, counter: .76, inertia: 1.25, gears: [.24, .41, .59, .79, 1.05], front: 0, voice: 1 },
  anvil: { name: 'Anvil', kind: 'Long-nosed muscle car', note: 'Heavy and loud. Goes sideways at every chance.', mass: 1720, top: 255, grip: 1.20, k: 1.752, cg: .53, h: .50, turn: .90, loose: .20, counter: .70, inertia: 1.90, gears: [.29, .47, .66, .85, 1.04], front: 0, voice: 2 },
  static: { name: 'Static', kind: 'Electric wedge', note: 'All four wheels pull at once. Sticks like glue.', mass: 1840, top: 225, grip: 1.46, k: .942, cg: .50, h: .40, turn: 1.02, loose: .12, counter: .78, inertia: 1.66, gears: [1.03], front: .45, voice: 3 },
};
const curveF = a => Math.sin(1.42 * Math.atan(13.5 * a)), curveR = a => Math.sin(1.50 * Math.atan(10.6 * a)); // sideways grip against slip angle: up, over the top, then less
const torque = (r, e) => e ? Math.min(1, .34 / Math.max(r, .04)) : clamp(1 - 1.25 * (r - .70) * (r - .70) - (r > 1 ? (r - 1) * 9 : 0), .1, 1);

export class Drive {
  constructor(city) { this.city = city; this.acc = 0; this.hits = []; this.set('riptide', { wb: 2.66, len: 4.5, trackF: 1.62 }); this.place(0, 0, 0); }
  set(name, meta) {
    const S = this.spec = SPECS[name], vt = S.top / 3.6; this.name = name; this.L = meta.wb; this.a = meta.wb * (1 - S.cg); this.b = meta.wb * S.cg; this.I = S.mass * S.inertia; this.hl = meta.len / 2; this.hw = (meta.trackF + .26) / 2; this.rw = .345; this.gear = 0; this.shift = 0;
    this.vg = S.gears.map(g => g * vt); const n = this.vg.length - 1, e = S.voice === 3, roll = .12 * S.mass; this.roll = roll; this.K = S.k * (e ? 11.2 : 119) * S.mass * (e ? 1 : 1);
    this.force = (g, r) => e ? this.K * torque(r, true) : this.K * torque(r) / this.vg[g] * .98; this.cd = Math.max(0, (this.force(n, vt / this.vg[n]) * .97 - roll)) / (vt * vt); // drag balances pull exactly at top speed
  }
  place(x, z, yaw) { Object.assign(this, { x, z, yaw, vx: 0, vz: 0, r: 0, y: deck(x, z) ?? 0, vy: 0, air: 0, steer: 0, delta: 0, gear: 0, shift: 0, rpm: .12, slip: 0, spin: 0, ax: 0, ay: 0, bp: 0, bpv: 0, br: 0, brv: 0, hv: 0, hvv: 0, kerb: 0, kp: 0, kr: 0, beta: 0, u: 0, w: 0, speed: 0, skidF: 0, skidR: 0, scrape: 0, slope: 0, rev: false, throttle: 0, brake: 0 }); this.prev = this.snap(); this.acc = 0; }
  snap() { const { x, y, z, yaw, bp, br, hv, kerb, kp, kr, slope, delta } = this; return { x, y, z, yaw, bp, br, hv, kerb, kp, kr, slope, delta }; }
  // inp: { steer -1..1 (left is +), gas 0..1, brake 0..1, hand bool }
  advance(inp, dt) { this.acc = Math.min(this.acc + dt, .1); while (this.acc >= STEP) { this.prev = this.snap(); this.step(inp, STEP); this.acc -= STEP; } return this.view(this.acc / STEP); }
  view(t) { const p = this.prev, c = this, m = k => lerp(p[k], c[k], t); return { x: m('x'), y: m('y') + m('kerb'), z: m('z'), yaw: p.yaw + wrapPi(c.yaw - p.yaw) * t, pitch: Math.atan(m('slope')) + m('kp'), roll: m('kr'), bodyPitch: m('bp'), bodyRoll: m('br'), heave: m('hv'), steer: m('delta'), spinF: c.u / c.rw, spinR: c.spin / c.rw, kmh: Math.abs(c.u) * 3.6, rpm: c.rpm, gear: c.rev ? 'R' : c.spec.voice === 3 ? 'D' : c.gear + 1, brake: c.brake > .05 ? 1 : 0 }; }

  step(inp, h) {
    const S = this.spec, m = S.mass, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), u = this.vx * sy + this.vz * cy, w = this.vx * cy - this.vz * sy, v = Math.abs(u), speed = Math.hypot(u, w), wet = this.wet ?? 1;
    const beta = this.beta = speed > 2 ? Math.atan2(w, Math.max(v, .5)) : 0, ab = Math.abs(beta), fly = this.air > 0, slide = smooth(.10, .32, ab) * smooth(5, 9, speed);
    // pedals: the brake key becomes reverse once stopped
    let gas = inp.gas, brake = inp.brake; if (this.rev) { if (gas > .1 && u > -1) this.rev = false; else { const g = gas; gas = brake; brake = g; } } else if (brake > .1 && gas < .1 && u < .7) { this.rev = true; gas = brake; brake = 0; }
    this.throttle = damp(this.throttle, gas, gas > this.throttle ? 9 : 14, h); this.brake = damp(this.brake, brake, 16, h); gas = this.throttle; brake = this.brake;
    // steering: quick at low speed, calmer at high speed, with some automatic counter-steer in a slide
    const lim = lerp(.62, .105, smooth(2, 58, speed)) * S.turn * (1 + .9 * slide), rate = (Math.abs(inp.steer) > Math.abs(this.steer) * .999 && inp.steer * this.steer >= 0 ? 4.4 : 7.5) * lerp(1, .68, smooth(10, 55, speed)), ds = inp.steer - this.steer; this.steer += clamp(ds, -rate * h, rate * h);
    this.delta = clamp(this.steer * lim + (u > 0 ? beta * S.counter * smooth(.04, .16, ab) : 0), -.78, .78); const d = this.delta, cd = Math.cos(d), sd = Math.sin(d);
    // engine and gears
    const dir = this.rev ? -1 : 1, e = S.voice === 3; let g = this.gear, rr = v / this.vg[g]; if (this.shift > 0) this.shift -= h; else if (!this.rev && !e) { if (rr > .97 && g < this.vg.length - 1) { this.gear = ++g; this.shift = .16; this.shifted = 1; } else if (g > 0 && v < this.vg[g - 1] * (gas > .6 ? .80 : .62)) { this.gear = --g; this.shift = .10; this.shifted = -1; } } if (this.rev) g = this.gear = 0; rr = v / this.vg[g];
    const pull = this.shift > 0 && !e ? 0 : gas * this.force(g, this.rev ? Math.min(1.2, v / 13) * (v > 13 ? 3 : 1) : rr);
    // load on each axle
    const hg = S.h / this.L, down = 1 + speed * speed * 2.6e-5, Nf = Math.max(m * (G * this.b / this.L - this.ax * hg) * down, m * 1.2), Nr = Math.max(m * (G * this.a / this.L + this.ax * hg) * down, m * 1.2), mu = S.grip * lerp(1.12, 1, wet);
    const loose = S.loose * Math.abs(this.steer) * smooth(11, 26, speed) * (.45 + .55 * gas), muR = mu * (1.05 - loose), FR = muR * Nr, FF = mu * Nf;
    let Dr = pull * (1 - S.front), Df = pull * S.front; const cap = 1.02 + .40 * smooth(.25, .8, Math.abs(this.steer)) * smooth(4, 10, speed) + .25 * slide + (speed < 5 ? .12 : 0); let ks = Dr / FR; if (ks > cap) { Dr = FR * cap; ks = cap; } const burn = smooth(.94, 1.30, ks); let Xr = Math.min(Dr, FR) * dir, Xf = Math.min(Df, FF * .85) * dir;
    const sg = u > .05 ? 1 : u < -.05 ? -1 : 0; Xf -= sg * brake * FF * .86; Xr -= sg * brake * FR * .62; let lr = Math.sqrt(Math.max(.10, 1 - .62 * Math.min(1, ks * ks))) * (1 - .30 * burn) * (1 - .35 * brake), lf = Math.sqrt(Math.max(.12, 1 - .62 * brake * brake));
    if (inp.hand) { Xr = -sg * FR * .42; lr *= .40; }
    let Fx = 0, Fy = 0, Mz = 0; const af = Math.atan2(w + this.a * this.r, Math.max(v, 1.2)) - d * (u < -.3 ? -1 : 1), ar = Math.atan2(w - this.b * this.r, Math.max(v, 1.2)); let Yf = 0, Yr = 0;
    if (!fly) {
      Yf = -FF * lf * curveF(af); Yr = -FR * lr * curveR(ar); Fx = Xr + Xf * cd - Yf * sd; Fy = Yr + Yf * cd + Xf * sd; Mz = this.a * (Yf * cd + Xf * sd) - this.b * Yr;
      Fx += gas * slide * m * 1.9 * dir * Math.cos(beta); // keeps a powered slide alive instead of scrubbing all the speed off
      const over = Math.max(0, ab - (inp.hand ? 1.05 : .72)) * smooth(6, 14, speed); Mz += this.I * (Math.sign(beta) * over * 16 - this.r * (over * 5 + .35 + .9 * slide)); // stops a slide from becoming a spin
      Fx -= u * Math.abs(u) * this.cd + sg * this.roll; Fx -= this.slope * m * G * .9;
    }
    // weight transfer follows the push with a short delay
    this.ax = damp(this.ax, clamp(Fx / m, -14, 12), 11, h); this.ay = damp(this.ay, clamp(Fy / m, -16, 16), 11, h);
    this.vx += (Fx * sy + Fy * cy) / m * h; this.vz += (Fx * cy - Fy * sy) / m * h; this.r += Mz / this.I * h;
    // walking pace: roll like a trolley, no tyre maths
    const slow = 1 - smooth(1.2, 4.5, speed); if (slow > 0 && !fly) { const u2 = this.vx * sy + this.vz * cy, w2 = this.vx * cy - this.vz * sy, nw = w2 * (1 - slow * Math.min(1, 14 * h)); this.r = lerp(this.r, u2 * Math.tan(d) / this.L, slow * Math.min(1, 22 * h)); let nu = u2; if (gas < .05 && Math.abs(u2) < .25) nu = u2 * (1 - 6 * h); if (brake > .1 && Math.abs(u2) < .5) nu *= 1 - 20 * h; this.vx = nu * sy + nw * cy; this.vz = nu * cy - nw * sy; }
    this.yaw = wrapPi(this.yaw + this.r * h); this.x += this.vx * h; this.z += this.vz * h;
    // up and down: bridge slope, crest jumps, landing
    const gy = deck(this.x, this.z) ?? 0, f = 1.4, gy2 = deck(this.x + Math.sin(this.yaw) * f, this.z + Math.cos(this.yaw) * f), gy1 = deck(this.x - Math.sin(this.yaw) * f, this.z - Math.cos(this.yaw) * f), sl = ((gy2 ?? 0) - (gy1 ?? 0)) / (2 * f);
    if (this.air > 0) { this.vy -= G * h; this.y += this.vy * h; this.air += h; if (this.y <= gy) { const hit = Math.max(0, sl * u - this.vy); this.hvv -= Math.min(hit * .55, 2.4); this.y = gy; this.landed = hit; this.air = 0; this.vy = sl * u; } } else { const vg = (gy - this.y) / h, by = this.y + (this.vy - G * h) * h; if (by > gy + .004 && speed > 20) { this.air = h; this.vy -= G * h; this.y = by; } else { this.vy = Math.abs(vg) < 30 ? vg : 0; this.y = gy; } } this.slope = damp(this.slope, this.air > 0 ? clamp(this.vy / Math.max(speed, 10), -.12, .12) : sl, 14, h);
    if (this.city) { // kerbs, felt at each wheel
      const K = this.city.height, sx = Math.sin(this.yaw), cx = Math.cos(this.yaw), P = (dz, dx) => deck(this.x, this.z) !== null ? 0 : K(this.x + sx * dz + cx * dx, this.z + cx * dz - sx * dx), z = this.L / 2, x = this.hw - .15, fl = P(z, x), fr = P(z, -x), bl = P(-z, x), bd = P(-z, -x), q = 1 - Math.exp(-24 * h), k0 = this.kerb; this.kerb += ((fl + fr + bl + bd) / 4 - this.kerb) * q; this.kp += ((fl + fr - bl - bd) / 2 / this.L - this.kp) * q; this.kr += ((fl + bl - fr - bd) / 2 / (2 * x) - this.kr) * q; this.hvv -= (this.kerb - k0) / h * .35;
      if (Math.abs(this.kerb - k0) / h > .25 && speed > 4) this.bump = Math.max(this.bump || 0, clamp(speed / 30));
    }
    // body on its springs
    const spring = (p, v, t, k, c) => { const a = (t - p) * k - v * c; v += a * h; return [p + v * h, v]; };
    [this.bp, this.bpv] = spring(this.bp, this.bpv, -this.ax * .0042, 130, 11); [this.br, this.brv] = spring(this.br, this.brv, this.ay * .0050, 120, 10); [this.hv, this.hvv] = spring(this.hv, this.hvv, 0, 210, 15); this.hv = clamp(this.hv, -.075, .06);
    // numbers for sound, smoke and the dials
    const vw = burn > .02 && gas > .2 ? v + burn * lerp(9, 4, smooth(0, 40, v)) : v; this.spin = inp.hand && speed > 2 ? this.spin * .9 : dir * vw; const rt = e ? v / this.vg[0] : clamp(Math.max(vw / this.vg[g], .13 + .10 * gas * (v < 2 ? 1 : 0)), .12, 1.03); this.rpm = damp(this.rpm, rt, this.shift > 0 ? 16 : 22, h); this.u = u; this.w = w; this.speed = speed; this.burn = fly ? 0 : burn * gas;
    const on = fly ? 0 : smooth(3, 8, speed); this.skidR = on * Math.max(smooth(.14, .34, Math.abs(ar)), inp.hand ? smooth(3, 9, speed) : 0, burn * gas * .8, brake * smooth(.8, 1, brake) * .35); this.skidF = on * Math.max(smooth(.15, .34, Math.abs(af)) * .8, brake > .9 ? .35 : 0);
    this.collide(h);
  }

  // Push out of something solid at point (px, pz) with normal (nx, nz), and lose speed into it.
  bounce(px, pz, nx, nz, depth, e = .16, rub = .22) {
    this.x += nx * depth; this.z += nz * depth; const rx = px - this.x, rz = pz - this.z, vx = this.vx + this.r * rz, vz = this.vz - this.r * rx, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
    const m = this.spec.mass, c = rz * nx - rx * nz, j = -(1 + e) * vn / (1 / m + c * c / this.I), tx = -nz, tz = nx, vt = vx * tx + vz * tz, ct = rz * tx - rx * tz, jt = clamp(-vt / (1 / m + ct * ct / this.I), -j * rub, j * rub), ix = nx * j + tx * jt, iz = nz * j + tz * jt;
    this.vx += ix / m; this.vz += iz / m; this.r += clamp((rz * ix - rx * iz) / this.I, -2.2, 2.2); this.hits.push({ x: px, z: pz, nx, nz, v: -vn, t: Math.abs(vt) }); return -vn;
  }
  collide() {
    const R = this.hw - .02, o = this.hl - R; for (const k of [o, o / 2, 0, -o / 2, -o]) { // five overlapping circles, so a pole has no notch to lodge in
      let cx = this.x + Math.sin(this.yaw) * k, cz = this.z + Math.cos(this.yaw) * k; const hit = (px, pz, nx, nz, d) => { const ox = this.x, oz = this.z, v = this.bounce(px, pz, nx, nz, d); cx += this.x - ox; cz += this.z - oz; return v; };
      if (cx - R < EDGE.x0) hit(cx - R, cz, 1, 0, EDGE.x0 - cx + R); if (cx + R > EDGE.x1) hit(cx + R, cz, -1, 0, cx + R - EDGE.x1); if (cz - R < EDGE.z0) hit(cx, cz - R, 0, 1, EDGE.z0 - cz + R); if (cz + R > EDGE.z1) hit(cx, cz + R, 0, -1, cz + R - EDGE.z1);
      const bl = bankL(cz) - .45, br = bankR(cz) + .45; let onDeck = false;
      for (const b of BRIDGES) { const dz = cz - b.z, over = cx > b.x0 - R && cx < b.x1 + R; if (over && Math.abs(dz) < b.hw + .25) { onDeck = cx > bl - 6 && cx < br + 6; if (cx > b.x0 && cx < b.x1) { const lim = b.hw - .05 - R; if (dz > lim) hit(cx, cz + R, 0, -1, dz - lim); else if (dz < -lim) hit(cx, cz - R, 0, 1, -lim - dz); } else for (const s of [-1, 1]) { const ex = cx < b.x0 ? b.x0 : b.x1, ez = b.z + s * (b.hw + .25), qx = cx - ex, qz = cz - ez, q = Math.hypot(qx, qz); if (q < R + .25 && q > .01) hit(ex, ez, qx / q, qz / q, R + .25 - q); } }
        else if (over && Math.abs(dz) < b.hw + .5 + R && cx > b.x0 && cx < b.x1) { const s = Math.sign(dz); hit(cx, cz - s * R, 0, s, b.hw + .5 + R - Math.abs(dz)); onDeck = cx > bl && cx < br; } }
      if (!onDeck && cx + R > bl && cx - R < br) { if (cx < (bl + br) / 2) hit(cx + R, cz, -1, 0, cx + R - bl); else hit(cx - R, cz, 1, 0, br - cx + R); }
      if (!this.city) continue; const N = this.city.near(cx, cz);
      for (const b of N.s) { const dx = cx - b.x, dz = cz - b.z; if (Math.abs(dx) > b.r + R || Math.abs(dz) > b.r + R) continue; const lx = b.c * dx - b.s * dz, lz = b.s * dx + b.c * dz, qx = clamp(lx, -b.hx, b.hx), qz = clamp(lz, -b.hz, b.hz); let ex = lx - qx, ez = lz - qz, q = Math.hypot(ex, ez); if (q >= R) continue; let dep; if (q > 1e-4) { ex /= q; ez /= q; dep = R - q; } else { const ox = b.hx - Math.abs(lx), oz = b.hz - Math.abs(lz); if (ox < oz) { ex = Math.sign(lx) || 1; ez = 0; dep = ox + R; } else { ex = 0; ez = Math.sign(lz) || 1; dep = oz + R; } } const nx = b.c * ex + b.s * ez, nz = -b.s * ex + b.c * ez; hit(cx - nx * R, cz - nz * R, nx, nz, dep); }
      for (const p of N.r) { if (p.down) continue; const dx = cx - p.x, dz = cz - p.z, q = Math.hypot(dx, dz), need = R * .92 + p.r; if (q >= need || q < 1e-4) continue; const nx = dx / q, nz = dz / q, vn = -(this.vx * nx + this.vz * nz); if (p.ref && vn > 6) { p.down = true; this.knocked = p; this.vx *= .93; this.vz *= .93; this.hits.push({ x: p.x, z: p.z, nx, nz, v: 5, t: 0, post: true }); continue; } hit(p.x, p.z, nx, nz, need - q); }
    }
  }
}
