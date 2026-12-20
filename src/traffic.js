// Other cars. They keep to the left, follow lanes, stop at red lights, keep their distance, indicate, and can be shunted.
import { THREE, U, STRIDE, Build, material, VS_INST } from './gfx.js';
import { trafficModel, trafficMat, trafficShade } from './car.js';
import { deck } from './city.js';
import { clamp, damp, lerp, rng, wrapPi } from './util.js';

export const signal = (t, phase, axis) => { let k = (t + phase * 3) % 24 + (axis ? 12 : 0); k %= 24; return k < 9.5 ? 0 : k < 11.6 ? 1 : 2; }; // 0 green 1 amber 2 red, same sum as the lamp shader
const SPEED = { ave: 14.5, river: 14, col: 11, mkt: 8.5, lane: 7.5, dock: 12.5, bridgeL: 15, bridgeS: 10 };
const PAINT = [[.40, .41, .43], [.20, .21, .23], [.03, .03, .035], [.03, .06, .16], [.36, .04, .04], [.72, .42, .04], [.04, .16, .18], [.50, .46, .38], [.10, .12, .13], [.34, .36, .38], [.16, .07, .18]];

// do two paths through a junction come closer than a car's width?
const along = v => v.pts || (v.pts = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const t = i / 8, u = 1 - t; return [u * u * v.p[0] + 2 * u * t * v.c[0] + t * t * v.q[0], u * u * v.p[1] + 2 * u * t * v.c[1] + t * t * v.q[1]]; }));
const meet = (a, b) => { for (const p of along(a)) for (const q of along(b)) { const x = p[0] - q[0], z = p[1] - q[1]; if (x * x + z * z < 7.3) return true; } return false; };
export class Traffic {
  constructor(scene, city, n, halos) { Object.assign(this, { scene, city, n, cap: n, halos, cars: [], list: [], extra: [], thin: 1, R: rng(5), time: 0 }); this.lanes = new Map(); } // extra: cars that drive themselves but are drawn here. thin: share of the usual traffic
  async init() {
    const mat = trafficMat(), sh = trafficShade(); this.models = await Promise.all(['sedan', 'hatch', 'van'].map(n => trafficModel(n)));
    this.mats = [mat, sh]; this.models.forEach(m => this.ready(m, this.n));
    // soft pools of headlamp and tail lamp light on the road
    const b = new Build(), k = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([x, y]) => b.vert([0, 0, 0], [x, 0, y], [0, 1, 0], [0, 0, 0], 0)); b.i.push(k[0], k[2], k[1], k[0], k[3], k[2]); const g = this.pg = b.geo(), cap = (this.n + 8) * 2; this.pb = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE, 1); this.pb.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC'].forEach((q, i) => g.setAttribute(q, new THREE.InterleavedBufferAttribute(this.pb, 4, i * 4)));
    const pm = material({ add: true, transparent: true, offset: -3, side: THREE.DoubleSide, vs: VS_INST + `varying vec2 vU; varying vec3 vC, vW; void main() { vU = aOff.xz; vC = iC.rgb; vW = turn(vec3(aOff.x * iB.x * (1. + aOff.z * .9), 0., aOff.z * iB.z), iA.w) + iA.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fs: `varying vec2 vU; varying vec3 vC, vW; void main() { float a = exp(-vU.x * vU.x * 4.) * smoothstep(0., .12, vU.y) * pow(1. - clamp(vU.y, 0., 1.), 1.6); vec4 f = fogAt(vW); gl_FragColor = vec4(vC * a * f.a * (.75 + .5 * vn(vW.xz * 1.7)) * uFx, 0.); }` }); const p = new THREE.Mesh(g, pm); p.frustumCulled = false; p.layers.set(0); p.renderOrder = 12; this.scene.add(p); this.pm = p; return this;
  }
  ready(m, cap) { m.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE, 1); m.buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC'].forEach((k, i) => m.g.setAttribute(k, new THREE.InterleavedBufferAttribute(m.buf, 4, i * 4))); m.g.instanceCount = 0; const a = new THREE.Mesh(m.g, this.mats[0]), b = new THREE.Mesh(m.g, this.mats[1]); a.frustumCulled = b.frustumCulled = false; a.layers.disableAll(); a.layers.enable(0); a.layers.enable(1); b.layers.set(3); this.scene.add(a, b); m.mesh = a; m.shade = b; m.hl = m.meta.len / 2; m.hw = (m.meta.trackF + .24) / 2; return m; }
  // another kind of car to draw, for the rivals
  async adopt(name, skip) { const m = this.ready(await trafficModel(name, skip), 2); this.models.push(m); return this.models.length - 1; }
  // a lane: position on it, its direction and length
  lane(e, dir, i) {
    const key = e.id * 16 + (dir > 0 ? 8 : 0) + i; let L = this.lanes.get(key); if (L) return L; const dx = e.dx * dir, dz = e.dz * dir, o = (e.lanes > 1 ? .14 : 0) + e.lw * (i + .5) - (e.lanes === 1 ? .12 : 0), t0 = dir > 0 ? e.ta : e.tb, t1 = dir > 0 ? e.tb : e.ta, ox = dir > 0 ? e.x : e.x + e.dx * e.len, oz = dir > 0 ? e.z : e.z + e.dz * e.len;
    L = { e, dir, i, dx, dz, len: Math.max(1, e.len - t0 - t1), x: ox + dx * t0 + dz * o, z: oz + dz * t0 - dx * o, to: dir > 0 ? e.b : e.a, axis: Math.abs(dx) > Math.abs(dz) ? 0 : 1, stop: (dir > 0 ? e.cb : e.ca) ? 6.2 : 1.2, cars: [] }; this.lanes.set(key, L); return L;
  }
  pickNext(c) {
    const n = this.city.nodes[c.lane.to], out = [], L = c.lane; for (const e of n.e) { if (e === L.e) continue; const dir = e.a === n.id ? 1 : -1, dx = e.dx * dir, dz = e.dz * dir, dot = dx * L.dx + dz * L.dz, cr = L.dz * dx - L.dx * dz; const turn = dot > .75 ? 0 : cr > 0 ? -1 : 1; out.push([e, dir, turn, turn === 0 ? 3.2 : 1 + (e.type === 'lane' ? 0 : .5)]); } // turn: -1 left, 1 right
    if (!out.length) { c.next = this.lane(L.e, -L.dir, L.i); c.turn = 1; return; } let w = out.reduce((s, o) => s + o[3], 0) * this.R(), k = out[0]; for (const o of out) { w -= o[3]; if (w <= 0) { k = o; break; } }
    const m = k[0].lanes - 1, i = k[2] === 0 ? Math.min(L.i, m) : k[2] < 0 ? m : 0; c.next = this.lane(k[0], k[1], i); c.turn = k[2];
  }
  curve(a, b) { // smooth path across a junction
    const p = [a.x + a.dx * a.len, a.z + a.dz * a.len], q = [b.x, b.z], cr = a.dx * b.dz - a.dz * b.dx; let c; if (Math.abs(cr) < .2) c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; else { const t = ((q[0] - p[0]) * b.dz - (q[1] - p[1]) * b.dx) / cr; c = [p[0] + a.dx * t, p[1] + a.dz * t]; } const l1 = Math.hypot(c[0] - p[0], c[1] - p[1]), l2 = Math.hypot(q[0] - c[0], q[1] - c[1]), d = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, c, q, len: Math.max(.5, (2 * d + l1 + l2) / 3) };
  }
  spawn(c, px, pz, r0, r1, fx = 0, fz = 0) {
    const E = this.city.edges; for (let t = 0; t < 160; t++) {
      const e = E[Math.floor(this.R() * E.length)]; if (e.type === 'lane' && this.R() < .55 || e.len - e.ta - e.tb < 26) continue; const L = this.lane(e, this.R() < .5 ? 1 : -1, Math.floor(this.R() * e.lanes)), s = 4 + this.R() * (L.len - 16), x = L.x + L.dx * s, z = L.z + L.dz * s, d = Math.hypot(x - px, z - pz); if (d < r0 || d > r1) continue; if (d < 150 && ((x - px) * fx + (z - pz) * fz) / d > .35) continue; // never pop up in front of the player
      if (L.cars.some(o => Math.abs(o.s - s) < 11)) continue; this.leave(c); Object.assign(c, { lane: L, s, cv: null, v: SPEED[e.type] * .8, x, z, yaw: Math.atan2(L.dx, L.dz), free: 0, wait: 0, honk: 0, steer: 0, br: 0, spin: 0, dip: 0, slow: 0, ox: 0, oz: 0, y: deck(x, z) ?? 0, calm: .82 + this.R() * .36 }); L.cars.push(c); this.pickNext(c); return true;
    } return false;
  }
  // may this car cross the junction now? only if its path meets nobody who is already crossing, and there is room for it on the far side
  clear(c, N) {
    const q = this.curve(c.lane, c.next), long = this.models[c.m].hl * 2 + 2; let room = 1e9; for (const o of c.next.cars) if (!o.cv) room = Math.min(room, o.s - this.models[o.m].hl + o.v * 1.2);
    for (const o of this.cars) { if (o === c || !o.res || o.off || o.free > 0 || !o.lane || o.lane.to !== N.id || o.lane === c.lane && o.next !== c.next) continue; if (o.next === c.next) { if (o.lane !== c.lane) return false; room -= long; } else if (meet(q, o.cv || this.curve(o.lane, o.next))) return false; } return room > long;
  }
  leave(c) { c.res = false; if (c.lane) { const k = c.lane.cars.indexOf(c); if (k >= 0) c.lane.cars.splice(k, 1); } }
  fill(px, pz, r0 = 45) { while (this.cars.length < this.n) { const c = { id: this.cars.length, m: this.R() < .46 ? 0 : this.R() < .62 ? 1 : 2, paint: PAINT[Math.floor(this.R() * PAINT.length)], seed: this.R() }; if (!this.spawn(c, px, pz, r0, 330)) break; this.cars.push(c); } }

  refill(x, z, r0 = 35) { const most = this.cap * this.thin; this.cars.forEach(c => { c.off = false; if (c.id >= most || !this.spawn(c, x, z, r0, 330) && (r0 > 35 || !c.lane)) this.park(c); }); this.fill(x, z, r0); }
  park(c) { this.leave(c); Object.assign(c, { lane: null, cv: null, off: true, x: 1e6, z: 1e6, d: 1e6, v: 0, free: 0 }); } // out of the world until there is room for it again
  update(dt, time, me, cam) {
    this.time = time; const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw), px = me.x, pz = me.z; let moved = 0, best = null, bd = 1e9; const most = this.cap * this.thin * [1, 1, .62][this.city.district(px, pz)];
    for (const c of this.cars) {
      if (!c.lane && c.free <= 0 && !c.off) this.park(c);
      if (c.off) { if (c.id < most && moved < 2 && this.spawn(c, px, pz, 170, 330, fx, fz)) { c.off = false; moved++; } else continue; }
      const dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz); c.d = d; if (c.id >= most && (d > 190 || d > 45 && (dx * fx + dz * fz) / d < -.2)) { this.park(c); continue; } if (d > 350 && moved < 2 && this.spawn(c, px, pz, 170, 330, fx, fz)) { moved++; continue; } const M = this.models[c.m];
      if (c.free > 0) { // knocked by the player: slide, spin, stop, hazard lights
        c.x += c.vx * dt; c.z += c.vz * dt; c.yaw = wrapPi(c.yaw + c.r * dt); const sp = Math.hypot(c.vx, c.vz), k = Math.max(0, sp - 6.5 * dt) / (sp || 1); c.vx *= k; c.vz *= k; c.r *= Math.exp(-2.2 * dt); c.v = sp; c.br = 1; c.ind = 2; this.keepOut(c, M); if (sp < .3) c.free -= dt; c.y = deck(c.x, c.z) ?? 0; if (c.free <= 0 && !this.rejoin(c)) { if (d < 60 || !this.spawn(c, px, pz, 170, 330, fx, fz)) c.free = .6; } continue;
      }
      const L = c.lane, want0 = SPEED[L.e.type] * c.calm; let want = want0, gap = 1e9, lead = 0; c.ind = 0; const left = c.cv ? c.cv.len - c.s : L.len - c.s;
      if (!c.cv) {
        for (const o of L.cars) if (o !== c && !o.cv && o.s > c.s) { const g = o.s - c.s - M.hl - this.models[o.m].hl; if (g < gap) { gap = g; lead = o.v; } }
        if (c.turn && left < 34) { c.ind = c.turn < 0 ? -1 : 1; want = Math.min(want, lerp(c.turn < 0 ? 4.6 : 6, want0, clamp(left / 34))); } const N = this.city.nodes[L.to], g0 = left - L.stop - M.hl, line = g0 > -1.5 ? g0 : left - M.hl; let stop = false;
        if (N.signal) { const st = signal(time, N.id * 3 % 7, L.axis); stop = g0 > -1.5 && (st === 2 || st === 1 && g0 > c.v * c.v / 9); } else if (left < 12 && N.e.length > 2 && L.e.type === 'lane') want = Math.min(want, 5.5);
        if (N.e.length > 2 && !stop && !c.res && line < c.v * c.v / 8 + 5) { if (this.clear(c, N)) c.res = true; else stop = line > -1.5; } if (stop) { c.res = false; if (line < gap) { gap = Math.max(line, .01); lead = 0; } } else if (c.res && c.v < .3 && gap < 2.5) c.res = false; // held up before the line: let others go first
        if (left < 16) { const f = c.next.cars; for (const o of f) if (!o.cv) { const g = left + 8 + o.s - M.hl - this.models[o.m].hl; if (g < gap) { gap = g; lead = o.v; } } }
      } else { c.ind = c.turn < 0 ? -1 : c.turn > 0 ? 1 : 0; want = c.turn ? Math.min(want0, c.turn < 0 ? 5 : 6.5) : want0; for (const o of c.next.cars) if (!o.cv) { const g = left + o.s - M.hl - this.models[o.m].hl; if (g < gap) { gap = g; lead = o.v; } } }
      const cf = Math.sin(c.yaw), cz = Math.cos(c.yaw); if (d < 60 && !me.ghost) { const al = -dx * cf - dz * cz, la = Math.abs(dx * cz - dz * cf), g = al - M.hl - 2.4; if (al > 0 && la < 2.0 && g < gap) { gap = Math.max(g, .01); lead = Math.max(0, me.vx * cf + me.vz * cz); if (g < 7 && c.v < 2.5) { c.honk -= dt; if (c.honk < 0) { c.honk = 2.5 + this.R() * 4; this.onHonk?.(c); } } } }
      if (c.cv || left < 14) for (const o of this.cars) { if (o === c || o.off || o.lane === c.lane && !o.cv && !c.cv) continue; const ox = o.x - c.x, oz = o.z - c.z; if (Math.abs(ox) > 13 || Math.abs(oz) > 13) continue; const al = ox * cf + oz * cz, la = Math.abs(ox * cz - oz * cf); if (al > 1 && la < 1.75 + al * .04 && (o.free > 0 || Math.cos(o.yaw - c.yaw) > .5)) { const g = al - M.hl - this.models[o.m].hl; if (g < gap) { gap = Math.max(g, .01); lead = Math.max(0, o.v * Math.cos(o.yaw - c.yaw)); } } }
      const s0 = 2.2, safe = s0 + Math.max(0, c.v * 1.15 + c.v * (c.v - lead) / 9.5), a = clamp(2.7 * (1 - Math.pow(c.v / Math.max(want, .5), 4) - (gap < 1e8 ? Math.pow(safe / Math.max(gap, .3), 2) : 0)), -8.5, 2.7); c.v = Math.max(0, c.v + a * dt); if (gap < .4) c.v = 0; c.br = damp(c.br, a < -.8 || c.v < .3 ? 1 : 0, 12, dt); c.dip = damp(c.dip, clamp(-a * .0032, -.012, .022), 8, dt);
      if (c.v < .2) { c.wait += dt; if (c.wait > 26 && d > 130) { this.spawn(c, px, pz, 170, 330, fx, fz); continue; } } else c.wait = 0; c.s += c.v * dt; c.spin += c.v * dt / M.meta.rF;
      if (!c.cv && c.s > L.len) { c.s -= L.len; c.cv = this.curve(L, c.next); c.res = true; } else if (c.cv && c.s > c.cv.len) { c.s -= c.cv.len; this.leave(c); c.lane = c.next; c.lane.cars.push(c); c.cv = null; this.pickNext(c); }
      let nx, nz, yaw; if (c.cv) { const t = clamp(c.s / c.cv.len), u = 1 - t, { p, c: q, q: r } = c.cv; nx = u * u * p[0] + 2 * u * t * q[0] + t * t * r[0]; nz = u * u * p[1] + 2 * u * t * q[1] + t * t * r[1]; const tx = u * (q[0] - p[0]) + t * (r[0] - q[0]), tz = u * (q[1] - p[1]) + t * (r[1] - q[1]); yaw = Math.hypot(tx, tz) > .01 ? Math.atan2(tx, tz) : c.yaw; } else { nx = c.lane.x + c.lane.dx * c.s; nz = c.lane.z + c.lane.dz * c.s; yaw = Math.atan2(c.lane.dx, c.lane.dz); }
      if (c.slow > 0) { const k = Math.exp(-.30 * c.v * dt); c.ox *= k; c.oz *= k; nx += c.ox; nz += c.oz; c.slow = Math.abs(c.ox) + Math.abs(c.oz) + Math.abs(wrapPi(yaw - c.yaw)) > .05 ? 1 : 0; }
      const dy = wrapPi(yaw - c.yaw), st = c.v > .5 ? clamp(dy / Math.max(dt, .001) / c.v * M.meta.wb, -.5, .5) : 0; c.steer = damp(c.steer, st, 6, dt); c.yaw = wrapPi(c.yaw + dy * (1 - Math.exp(-(c.slow > 0 ? .28 * c.v : 14) * dt))); c.x = nx; c.z = nz; c.y = deck(nx, nz) ?? 0;
      if (d < bd && d < 60) { bd = d; best = c; }
    }
    this.nearest = best; this.draw(cam);
  }
  // after a bump: find the closest lane that points roughly the same way and drive off along it
  rejoin(c) {
    let b = null, bd = 7; for (const e of this.city.edges) { if (Math.abs(c.x - e.x - e.dx * e.len / 2) > e.len / 2 + 12 && Math.abs(c.z - e.z - e.dz * e.len / 2) > e.len / 2 + 12) continue; const dir = Math.sin(c.yaw) * e.dx + Math.cos(c.yaw) * e.dz >= 0 ? 1 : -1; for (let i = 0; i < e.lanes; i++) { const L = this.lane(e, dir, i), s = (c.x - L.x) * L.dx + (c.z - L.z) * L.dz; if (s < 1 || s > L.len - 5) continue; const d = Math.abs((c.x - L.x) * L.dz - (c.z - L.z) * L.dx); if (d < bd && !L.cars.some(o => Math.abs(o.s - s) < 7)) { bd = d; b = [L, s]; } } } if (!b) return false;
    const [L, s] = b; Object.assign(c, { lane: L, s, cv: null, v: 0, free: 0, br: 1, ox: c.x - L.x - L.dx * s, oz: c.z - L.z - L.dz * s, slow: 1 }); L.cars.push(c); this.pickNext(c); return true;
  }
  keepOut(c, M) { for (const b of this.city.near(c.x, c.z).s) { const dx = c.x - b.x, dz = c.z - b.z, lx = b.c * dx - b.s * dz, lz = b.s * dx + b.c * dz, qx = clamp(lx, -b.hx, b.hx), qz = clamp(lz, -b.hz, b.hz), ex = lx - qx, ez = lz - qz, q = Math.hypot(ex, ez); if (q < 1.6 && q > .001) { const nx = (b.c * ex + b.s * ez) / q, nz = (-b.s * ex + b.c * ez) / q; c.x += nx * (1.6 - q); c.z += nz * (1.6 - q); const vn = c.vx * nx + c.vz * nz; if (vn < 0) { c.vx -= 1.2 * vn * nx; c.vz -= 1.2 * vn * nz; } } } }
  // the player against every nearby car: circles along the player's car against the other car's box
  hit(drive) {
    let worst = 0; const R = drive.hw - .02, o = drive.hl - R; for (const c of this.cars) {
      if (Math.abs(c.x - drive.x) > 7 || Math.abs(c.z - drive.z) > 7) continue; const M = this.models[c.m], cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
      for (const k of [o, 0, -o]) {
        const cx = drive.x + Math.sin(drive.yaw) * k, cz = drive.z + Math.cos(drive.yaw) * k, dx = cx - c.x, dz = cz - c.z, lx = cs * dx - sn * dz, lz = sn * dx + cs * dz, qx = clamp(lx, -M.hw, M.hw), qz = clamp(lz, -M.hl, M.hl); let ex = lx - qx, ez = lz - qz, q = Math.hypot(ex, ez); if (q >= R) continue; if (q < 1e-4) { ex = Math.sign(lx) || 1; ez = 0; q = 1; } else { ex /= q; ez /= q; } const dep = Math.min(R - Math.min(q, R), .5), nx = cs * ex + sn * ez, nz = -sn * ex + cs * ez;
        if (c.free <= 0) { c.vx = Math.sin(c.yaw) * c.v; c.vz = Math.cos(c.yaw) * c.v; c.r = 0; } const hx = cx - nx * R, hz = cz - nz * R, m1 = drive.spec.mass, m2 = M === this.models[2] ? 2100 : 1400, rx = hx - drive.x, rz = hz - drive.z, sx = hx - c.x, sz = hz - c.z, vx = drive.vx + drive.r * rz - c.vx - c.r * sz, vz = drive.vz - drive.r * rx - c.vz + c.r * sx, vn = vx * nx + vz * nz; drive.x += nx * dep * .6; drive.z += nz * dep * .6; c.x -= nx * dep * .4; c.z -= nz * dep * .4; if (vn >= 0) continue;
        const c1 = rz * nx - rx * nz, c2 = sz * nx - sx * nz, I2 = m2 * 1.6, j = -1.22 * vn / (1 / m1 + 1 / m2 + c1 * c1 / drive.I + c2 * c2 / I2); drive.vx += j * nx / m1; drive.vz += j * nz / m1; drive.r += clamp(c1 * j / drive.I, -1.6, 1.6); if (-vn > 2.2 || c.free > 0) { if (c.free <= 0) this.leave(c); c.free = 3.5; c.vx -= j * nx / m2; c.vz -= j * nz / m2; c.r = clamp(c.r - c2 * j / I2, -4, 4); } else c.v = 0; drive.hits.push({ x: hx, z: hz, nx, nz, v: -vn, t: 0, car: true }); worst = Math.max(worst, -vn);
      }
    } return worst;
  }
  draw(cam) {
    const cnt = this.models.map(() => 0); let p = 0; const PB = this.pb.array, cx = cam.position.x, cz = cam.position.z, F = new THREE.Vector3(); cam.getWorldDirection(F);
    for (const c of this.extra.length ? [...this.cars, ...this.extra] : this.cars) {
      const M = this.models[c.m], dx = c.x - cx, dz = c.z - cz, d = Math.hypot(dx, dz); if (d > 300 || d > 12 && (dx * F.x + dz * F.z) / d < .25 * Math.hypot(F.x, F.z) - .1) continue; const k = cnt[c.m]++ * STRIDE, A = M.buf.array, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
      A[k] = c.x; A[k + 1] = c.y; A[k + 2] = c.z; A[k + 3] = c.yaw; A[k + 4] = c.paint[0]; A[k + 5] = c.paint[1]; A[k + 6] = c.paint[2]; A[k + 7] = c.br; A[k + 8] = c.spin % 6.28318; A[k + 9] = c.steer; A[k + 10] = c.ind === 2 ? (Math.floor(this.time * 1.5) % 2 ? 1 : -1) : c.ind; A[k + 11] = c.dip;
      if (d < 130) { const f = M.hl - .2; const put = (z, w, l, r, g, b, rot) => { const j = p++ * STRIDE; PB[j] = c.x + sn * z; PB[j + 1] = c.y + .025; PB[j + 2] = c.z + cs * z; PB[j + 3] = rot; PB[j + 4] = w; PB[j + 5] = 1; PB[j + 6] = l; PB[j + 7] = 0; PB[j + 8] = r; PB[j + 9] = g; PB[j + 10] = b; PB[j + 11] = 0; }; put(f, 1.5, 15, .17, .16, .14, c.yaw); put(-f, 1.1, 4.5, .10 + .22 * c.br, .002, .008, c.yaw + Math.PI); }
      const facing = -(dx * sn + dz * cs) / Math.max(d, .1), h = facing > 0 ? M.head : M.tail, a = facing > 0 ? Math.pow(facing, 1.5) * 1.5 : Math.pow(-facing, 1.2) * (.30 + .7 * c.br), col = facing > 0 ? [.95, .93, .88] : [1, .02, .07]; if (a > .04) for (const s of [1, -1]) this.halos.add(c.x + cs * h.x * s + sn * h.z, c.y + h.y, c.z - sn * h.x * s + cs * h.z, facing > 0 ? .55 : .42, col, a);
    }
    this.models.forEach((M, i) => { const n = cnt[i]; M.g.instanceCount = n; M.mesh.visible = M.shade.visible = n > 0; if (n) { M.buf.clearUpdateRanges(); M.buf.addUpdateRange(0, n * STRIDE); M.buf.needsUpdate = true; } }); this.pg.instanceCount = p; this.pm.visible = p > 0; if (p) { this.pb.clearUpdateRanges(); this.pb.addUpdateRange(0, p * STRIDE); this.pb.needsUpdate = true; }
  }
}
