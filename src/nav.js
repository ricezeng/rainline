// Finds the way through the streets: the line on the small map, places to stop, and the road ahead when the car has to steer itself.
import { clamp } from './util.js';
const SLOW = { lane: 1.5, mkt: 1.1, col: 1.1 }; // narrow streets count as longer, so routes prefer the big ones

export class Nav {
  constructor(city) { this.city = city; }
  // the closest street to a point and how far along it that is. With yaw, streets running that way are preferred.
  on(x, z, yaw) {
    let b = null, bd = 1e9; for (const e of this.city.edges) { const t = clamp((x - e.x) * e.dx + (z - e.z) * e.dz, 0, e.len), px = e.x + e.dx * t, pz = e.z + e.dz * t, d = Math.hypot(x - px, z - pz) + (yaw !== undefined && Math.abs(Math.sin(yaw) * e.dx + Math.cos(yaw) * e.dz) < .7 ? 14 : 0); if (d < bd) { bd = d; b = { e, t, x: px, z: pz, d }; } } return b;
  }
  // the same point moved into the lane next to the kerb, facing along the street
  spot(x, z, yaw) { const p = this.on(x, z, yaw), e = p.e, s = Math.sin(yaw) * e.dx + Math.cos(yaw) * e.dz >= 0 ? 1 : -1, dx = e.dx * s, dz = e.dz * s, o = e.lw * (e.lanes - .5); return { x: p.x + dz * o, z: p.z - dx * o, yaw: Math.atan2(dx, dz) }; }
  // the quickest way from one place to another as a list of corners, with its length in metres
  route(x, z, tx, tz, yaw) {
    const N = this.city.nodes, n = N.length, A = this.on(x, z), B = this.on(tx, tz), w = e => SLOW[e.type] || 1, cost = new Float64Array(n).fill(1e9), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), E = A.e, F = B.e;
    if (E === F) return { pts: [{ x: A.x, z: A.z }, { x: B.x, z: B.z }], len: Math.abs(A.t - B.t) };
    const turn = yaw === undefined ? 0 : Math.sin(yaw) * E.dx + Math.cos(yaw) * E.dz; cost[E.a] = A.t * w(E) + (turn > .5 ? 70 : 0); cost[E.b] = (E.len - A.t) * w(E) + (turn < -.5 ? 70 : 0); // turning round costs time
    for (;;) { let i = -1, c = 1e9; for (let k = 0; k < n; k++) if (!done[k] && cost[k] < c) { c = cost[k]; i = k; } if (i < 0 || done[F.a] && done[F.b]) break; done[i] = 1; for (const e of N[i].e) { const j = e.a === i ? e.b : e.a, q = c + e.len * w(e); if (q < cost[j]) { cost[j] = q; prev[j] = i; } } }
    let i = cost[F.a] + B.t * w(F) < cost[F.b] + (F.len - B.t) * w(F) ? F.a : F.b; const pts = [{ x: B.x, z: B.z }]; for (; i >= 0; i = prev[i]) pts.push({ x: N[i].x, z: N[i].z }); pts.push({ x: A.x, z: A.z }); pts.reverse(); let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); return { pts, len };
  }
  // straight on along the streets for a while
  ahead(x, z, yaw, far = 260) {
    const p = this.on(x, z, yaw), out = [[p.x, p.z]]; let e = p.e, s = Math.sin(yaw) * e.dx + Math.cos(yaw) * e.dz >= 0 ? 1 : -1, len = s > 0 ? e.len - p.t : p.t;
    for (let k = 0; k < 12; k++) { const id = s > 0 ? e.b : e.a, n = this.city.nodes[id], dx = e.dx * s, dz = e.dz * s; if (len > 1) out.push([n.x, n.z]); far -= len; if (far < 0) break; let b = null, bd = -.2; for (const f of n.e) { if (f === e) continue; const t = f.a === id ? 1 : -1, d = (f.dx * dx + f.dz * dz) * t; if (d > bd) { bd = d; b = [f, t]; } } if (!b) break; [e, s] = b; len = e.len; } return out;
  }
}
