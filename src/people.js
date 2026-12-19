// People on the pavements. They walk, wait, carry umbrellas when it rains, and always jump clear of the car: they cannot be hit.
import { THREE, STRIDE, Pool } from './gfx.js';
import { PROPS } from './pieces.js';
import { propMat } from './mats.js';
import { inset, KERB } from './city.js';
import { clamp, damp, rng, wrapPi } from './util.js';

export class People {
  constructor(scene, city, n) {
    this.city = city; this.n = this.cap = n; this.R = rng(99); this.list = []; this.pool = new Pool('people', PROPS.person().geo(), propMat({ WALK: 1 }, THREE.DoubleSide), { layers: [0, 1] }); this.pool.bind(n); scene.add(this.pool.mesh);
    // a walking loop around every block, halfway across the pavement
    this.loops = city.blocks.map(b => { const p = inset(b.raw, b.sw * .5), seg = p.map((a, i) => { const c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); return { x: a[0], z: a[1], dx: (c[0] - a[0]) / l, dz: (c[1] - a[1]) / l, l }; }); return { b, seg, len: seg.reduce((s, q) => s + q.l, 0), x: b.c[0], z: b.c[1], w: b.district === 0 ? 3 : b.district === 1 ? 2 : .12 }; });
  }
  at(L, t) { t = (t % L.len + L.len) % L.len; for (const s of L.seg) { if (t <= s.l) return { x: s.x + s.dx * t, z: s.z + s.dz * t, dx: s.dx, dz: s.dz, end: Math.min(t, s.l - t) }; t -= s.l; } const s = L.seg[0]; return { x: s.x, z: s.z, dx: s.dx, dz: s.dz, end: 0 }; }
  spawn(p, px, pz, r0, r1, fx, fz) {
    const near = this.loops.filter(l => Math.hypot(l.x - px, l.z - pz) < r1 + 70); let tot = near.reduce((s, l) => s + l.w * l.len, 0); if (!tot) return false;
    for (let k = 0; k < 14; k++) { let w = this.R() * tot, L = near[0]; for (const l of near) { w -= l.w * l.len; if (w <= 0) { L = l; break; } } const t = this.R() * L.len, q = this.at(L, t), d = Math.hypot(q.x - px, q.z - pz); if (d < r0 || d > r1 || d < 70 && ((q.x - px) * fx + (q.z - pz) * fz) / d > .3 && r0 > 20) continue; const dir = this.R() < .5 ? 1 : -1, still = this.R() < .16; Object.assign(p, { L, t, dir, still, o: (this.R() - .5) * Math.min(1.9, L.b.sw * .42), v: still ? 0 : .95 + this.R() * .75, x: q.x, z: q.z, yaw: Math.atan2(q.dx * dir, q.dz * dir) + (still ? (this.R() - .5) * 3 : 0), ph: this.R() * 6, ox: 0, oz: 0, jump: 0, scared: 0, y: 0, vx: 0, vz: 0 }); return true; } return false;
  }
  fill(px, pz) { for (let k = 0; k < this.n * 4 && this.list.length < this.n; k++) { const p = { seed: this.R(), size: .94 + this.R() * .13, brolly: this.R() }; if (this.spawn(p, px, pz, 8, 125, 0, 1)) this.list.push(p); } }
  refill(x, z) { const most = Math.min(this.cap, this.n) * [1, .72, .16][this.city.district(x, z)]; this.list.forEach((p, i) => { p.off = i >= most || !this.spawn(p, x, z, 6, 125, 0, 1); }); }
  update(dt, me, rain, cam) {
    const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw), sp = Math.hypot(me.vx, me.vz), ux = sp > 1 ? me.vx / sp : fx, uz = sp > 1 ? me.vz / sp : fz; let moved = 0, n = 0; const A = this.pool.buf.array, F = new THREE.Vector3(); cam.getWorldDirection(F); this.screams = 0; const most = Math.min(this.cap, this.n) * [1, .72, .16][this.city.district(me.x, me.z)]; let i = -1;
    for (const p of this.list) {
      if (++i >= most) { if (!p.off) { const dx = p.x - cam.position.x, dz = p.z - cam.position.z, q = Math.hypot(dx, dz); if (q > 75 || q > 9 && (dx * F.x + dz * F.z) / q < .1) p.off = true; } if (p.off) continue; } else if (p.off) { if (moved < 3 && this.spawn(p, me.x, me.z, 60, 128, fx, fz)) { moved++; p.off = false; } continue; }
      const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz); if (d > 135 && moved < 3 && this.spawn(p, me.x, me.z, 60, 128, fx, fz)) { moved++; continue; }
      if (d < 26 && p.jump <= 0 && !me.ghost) { // will the car pass through here soon?
        const al = dx * ux + dz * uz, la = dx * uz - dz * ux, reach = sp * .85 + 2.6; if (sp > 2.5 && al > -2.6 && al < reach && Math.abs(la) < 1.75 || d < 2.4 && sp > .8) { const s = la >= 0 ? 1 : -1; p.jump = .62; p.scared = 3.2; const v = 4.2 + clamp(sp * .10, 0, 3); p.vx = uz * s * v; p.vz = -ux * s * v; p.still = false; this.screams++; }
      }
      const q = this.at(p.L, p.t); if (p.jump > 0) { p.jump -= dt; p.ox += p.vx * dt; p.oz += p.vz * dt; p.y = Math.sin(clamp(p.jump / .62) * Math.PI) * .55; p.yaw = wrapPi(p.yaw + wrapPi(Math.atan2(p.vx, p.vz) - p.yaw) * Math.min(1, 14 * dt)); }
      else { p.y = 0; if (p.scared > 0) { p.scared -= dt; const a = Math.atan2(-dx, -dz); p.yaw = wrapPi(p.yaw + wrapPi(a - p.yaw) * Math.min(1, 6 * dt)); } else { const k = Math.exp(-.5 * dt); p.ox *= k; p.oz *= k; if (!p.still) { p.t += p.v * p.dir * dt; const a = Math.atan2(q.dx * p.dir, q.dz * p.dir); p.yaw = wrapPi(p.yaw + wrapPi(a - p.yaw) * Math.min(1, 5 * dt)); } } }
      const walk = p.jump > 0 ? 1.4 : p.scared > 0 || p.still ? 0 : 1; p.st = damp(p.st || 0, walk, 8, dt); p.ph += dt * (p.jump > 0 ? 13 : 4.1 * p.v + 1.2); p.x = q.x + q.dz * p.o + p.ox; p.z = q.z - q.dx * p.o + p.oz;
      // last resort: the car's box always pushes people aside
      const rx = p.x - me.x, rz = p.z - me.z, la = rx * fz - rz * fx, al = rx * fx + rz * fz, hw = 1.5, hl = 2.9; if (!me.ghost && Math.abs(la) < hw && Math.abs(al) < hl) { const s = la >= 0 ? 1 : -1, push = hw - Math.abs(la); p.ox += fz * s * push; p.oz -= fx * s * push; p.x += fz * s * push; p.z -= fx * s * push; if (p.jump <= 0) { p.jump = .5; p.scared = 3; p.vx = fz * s * 4; p.vz = -fx * s * 4; } }
      const cx = p.x - cam.position.x, cz = p.z - cam.position.z, cd = Math.hypot(cx, cz); if (cd > 110 || cd > 6 && (cx * F.x + cz * F.z) / cd < .2) continue; const k = n++ * STRIDE; A[k] = p.x; A[k + 1] = this.city.height(p.x, p.z); A[k + 2] = p.z; A[k + 3] = p.yaw; A[k + 4] = p.size; A[k + 5] = A[k + 6] = 1; A[k + 7] = p.seed; A[k + 8] = p.ph; A[k + 9] = p.st; A[k + 10] = p.y; A[k + 11] = p.brolly < clamp(rain * 1.5, 0, .78) ? 3 : 0;
    }
    this.pool.flush(n);
  }
}
