// The map: streets, blocks, buildings, street furniture, and the list of lights to bake into the glow map.
// x = east, z = south, metres. The waterfall is at the north edge; the river runs south and splits the city.
import { rng, clamp, lerp, smooth, NEON } from './util.js';

export const MAP = 800, KERB = .14;
export const EDGE = { x0: -778, x1: 779, z0: -668.5, z1: 787 }; // drivable area
export const riverC = z => 262 + 26 * Math.sin(z * .0065 + 1), riverH = z => 46 + 30 * smooth(-500, 250, z);
export const bankL = z => riverC(z) - riverH(z), bankR = z => riverC(z) + riverH(z);
export const LONG = { z: 300, h: 6.2, hw: 11, x0: bankL(300) - 8, x1: bankR(300) + 8 }, SHORT = { z: -584, h: 3, hw: 6, x0: bankL(-584) - 8, x1: bankR(-584) + 8 };
export const BRIDGES = [LONG, SHORT];
export function deck(x, z, pad = 1.2) {
  for (const b of BRIDGES) if (Math.abs(z - b.z) <= b.hw + pad && x > b.x0 && x < b.x1) { const t = (x - b.x0) / (b.x1 - b.x0); return b.h * .5 * (1 - Math.cos(t * Math.PI * 2)); }
  return null;
}
const R_OF = { ave: [11, 3, 3.3], river: [8, 2, 3.5], col: [7, 1, 3.6], mkt: [7, 1, 3.6], lane: [4.8, 1, 3.4], dock: [8, 2, 3.5], bridgeL: [11, 3, 3.3], bridgeS: [6, 1, 3.6] }; // half width, lanes each way, lane width

export function inset(poly, ds) {
  const n = poly.length, out = []; let area = 0;
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1, L = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, d = typeof ds === 'number' ? ds : ds[i];
    L.push([a[0] - dz / l * d * sg, a[1] + dx / l * d * sg, dx / l, dz / l]);
  }
  for (let i = 0; i < n; i++) {
    const p = L[(i + n - 1) % n], q = L[i], c = p[2] * q[3] - p[3] * q[2], t = Math.abs(c) < 1e-5 ? 0 : ((q[0] - p[0]) * q[3] - (q[1] - p[1]) * q[2]) / c;
    out.push([p[0] + p[2] * t, p[1] + p[3] * t]);
  }
  return out;
}
export function roundCorners(poly, r, k = 5) {
  const out = [], n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), q = Math.min(r, la * .4, lb * .4);
    const s = [p[0] + (a[0] - p[0]) / la * q, p[1] + (a[1] - p[1]) / la * q], e = [p[0] + (b[0] - p[0]) / lb * q, p[1] + (b[1] - p[1]) / lb * q];
    for (let j = 0; j <= k; j++) { const t = j / k, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
  }
  return out;
}

export function buildCity(P, seed = 11) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], range = (a, b) => a + (b - a) * R();
  const nodes = [], edges = [], blocks = [], solid = [], round = [], lights = [], walks = [], route = {}; let buildings = 0;
  const node = (x, z) => { nodes.push({ id: nodes.length, x, z, e: [], big: 0, signal: false }); return nodes.length - 1; };
  const edge = (a, b, type) => {
    const A = nodes[a], B = nodes[b], len = Math.hypot(B.x - A.x, B.z - A.z), [hw, lanes, lw] = R_OF[type];
    const e = { id: edges.length, a, b, type, hw, lanes, lw, len, dx: (B.x - A.x) / len, dz: (B.z - A.z) / len, x: A.x, z: A.z, ta: 0, tb: 0, ca: false, cb: false }; edges.push(e); A.e.push(e); B.e.push(e); return e;
  };
  const between = (a, b) => nodes[a].e.find(e => e.a === b || e.b === b) || { hw: 11, type: 'ave' }; // z = 0 is cut into short pieces on its north side
  // light(x, z, turn, half size along, half size out, colour, strength)
  const light = (x, z, rot, rx, rz, col, amp) => lights.push([x, z, rot, amp, rx, rz, 0, 0, col[0], col[1], col[2], 0]);
  const box = (x, z, rot, hx, hz, h) => solid.push({ x, z, c: Math.cos(rot), s: Math.sin(rot), hx, hz, h, r: Math.hypot(hx, hz) });
  const post = (x, z, r, kind, ref) => round.push({ x, z, r, kind, ref });

  // ---------------------------------------------------------------- street grid
  const cN = [-770, -690, -610, -525, -440, -355, -270, -185, -100, -25, 50, 122, 'R'], rN = [0, -72, -146, -218, -292, -364, -438, -510, -584, -660];
  const cS = [-770, -610, -440, -270, -100, 50, 'R'], rS = [0, 150, 300, 460, 620, 775], cD = ['R', 480, 620, 770], rD = [-660, -584, -430, -280, -120, 40, 170, 300, 460, 620, 775];
  const gN = rN.map((z, j) => cN.map((x, i) => {
    const free = j > 0 && j < 9 && i > 0 && i < 12, keepZ = j === 8 || j === 4, keepX = i === 6;
    const jx = free && !keepX ? (R() - .5) * 20 : (R(), 0), jz = free && !keepZ ? (R() - .5) * 18 : (R(), 0);
    return node(x === 'R' ? bankL(z) - 17 : x + jx, z + jz);
  }));
  const gS = rS.map((z, j) => cS.map((x, i) => j === 0 ? gN[0][cN.indexOf(x)] : node(x === 'R' ? bankL(z) - 17 : x, z)));
  const gD = rD.map(z => cD.map(x => node(x === 'R' ? bankR(z) + 17 : x, z)));
  rN.forEach((z, j) => { for (let i = 0; i < 12; i++) edge(gN[j][i], gN[j][i + 1], j === 0 ? 'ave' : j === 4 ? 'mkt' : j >= 8 ? 'col' : 'lane'); });
  for (let j = 0; j < 9; j++) cN.forEach((x, i) => edge(gN[j][i], gN[j + 1][i], i === 12 ? 'river' : i === 6 ? 'mkt' : i === 0 || i === 10 ? 'col' : 'lane'));
  for (let j = 1; j < 6; j++) for (let i = 0; i < 6; i++) edge(gS[j][i], gS[j][i + 1], 'ave');
  for (let j = 0; j < 5; j++) cS.forEach((x, i) => edge(gS[j][i], gS[j + 1][i], i === 6 ? 'river' : 'ave'));
  rD.forEach((z, j) => { for (let i = 0; i < 3; i++) edge(gD[j][i], gD[j][i + 1], 'dock'); });
  for (let j = 0; j < 10; j++) cD.forEach((x, i) => edge(gD[j][i], gD[j + 1][i], i === 0 ? 'river' : 'dock'));
  const eLong = edge(gS[2][6], gD[7][0], 'bridgeL'), eShort = edge(gN[8][12], gD[1][0], 'bridgeS'); eLong.bridge = LONG; eShort.bridge = SHORT;

  for (const n of nodes) {
    n.big = Math.max(...n.e.map(e => e.hw)); n.wide = n.e.filter(e => e.hw >= 7).length; n.signal = n.e.length >= 3 && n.e.filter(e => e.hw >= 7).length >= 3;
    for (const e of n.e) {
      const s = e.a === n.id ? 1 : -1, other = n.e.filter(f => { const t = f.a === n.id ? 1 : -1; return f !== e && Math.abs(f.dx * t * e.dx * s + f.dz * t * e.dz * s) < .8; });
      const through = e.type === 'ave' && !n.signal, t = through ? 0 : other.length ? Math.max(...other.map(f => f.hw)) + 2.5 : 0, cross = !through && (n.signal && e.hw >= 7);
      if (s > 0) { e.ta = t; e.ca = cross; } else { e.tb = t; e.cb = cross; }
    }
  }
  // route through the city for the timed lap and the first minute: lists of [x, z]
  const at = id => [nodes[id].x, nodes[id].z], iN = x => cN.indexOf(x);
  route.lap = [[392, 300], at(gD[7][3]), at(gD[4][3]), at(gD[4][1]), at(gD[1][1]), at(gD[1][0]), at(gN[8][12]), at(gN[8][iN(50)]), at(gN[7][iN(50)]), at(gN[6][iN(50)]), at(gN[5][iN(50)]), at(gN[4][iN(50)]), at(gN[4][6]), at(gN[0][6]), at(gS[2][3]), at(gS[3][3]), at(gS[3][4]), at(gS[2][4]), at(gS[2][6]), at(gD[7][0]), [392, 300]];
  route.intro = [[-270, -216], at(gN[0][6]), at(gN[0][iN(50)]), at(gS[2][5]), at(gS[2][6]), at(gD[7][0]), [392, 300]];
  route.start = { x: -268.2, z: -216, yaw: 0 };

  // ---------------------------------------------------------------- blocks
  const face = (ids, district) => {
    const poly = ids.map(at), hw = ids.map((id, k) => between(id, ids[(k + 1) % ids.length]).hw), sw = district === 0 ? 3 : district === 1 ? 5.5 : 3.2;
    const types = ids.map((id, k) => between(id, ids[(k + 1) % ids.length]).type), kerb = inset(poly, hw), lot = inset(kerb, sw), c = lot.reduce((s, p) => [s[0] + p[0] / lot.length, s[1] + p[1] / lot.length], [0, 0]);
    const b = { id: blocks.length, district, kerb: roundCorners(kerb, district === 0 ? 4 : 7), raw: kerb, lot, hw, types, sw, c }; blocks.push(b); return b;
  };
  for (let j = 0; j < 9; j++) for (let i = 0; i < 12; i++) face([gN[j][i], gN[j][i + 1], gN[j + 1][i + 1], gN[j + 1][i]], 0);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) face([gS[j][i], gS[j][i + 1], gS[j + 1][i + 1], gS[j + 1][i]].map((x, k) => x), 1);
  for (let j = 0; j < 10; j++) for (let i = 0; i < 3; i++) face([gD[j][i], gD[j][i + 1], gD[j + 1][i + 1], gD[j + 1][i]], 2);
  // along z = 0 the tower blocks touch several short avenue pieces, so look the width up directly
  function sideInfo(lot, k) { const a = lot[k], b = lot[(k + 1) % lot.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, l, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; }
  const outward = (s, c) => { let nx = s.dz, nz = -s.dx; if (nx * (s.a[0] - c[0]) + nz * (s.a[1] - c[1]) < 0) { nx = -nx; nz = -nz; } return [nx, nz]; };

  // ---------------------------------------------------------------- signs
  const sign = (kind, x, y, z, rot, w, h, hue, idx, glow = 1) => P.sign.add(x, y, z, rot, w, h, .16, R(), idx, hue, kind, glow);
  let hIdx = 0, vIdx = 0;
  const nextH = () => (hIdx = (hIdx + 7) % 24), nextV = () => (vIdx = (vIdx + 5) % 32);

  // ---------------------------------------------------------------- Lantern Row: tight terraces of shops
  const walkUp = (x, z, rot, w, d, b, street) => {
    const nx = Math.sin(rot), nz = Math.cos(rot), tx = nz, tz = -nx, seed = R(), hue = Math.floor(R() * 8), floors = 2 + Math.floor(R() * R() * 5 + R() * 1.6), gh = 3.9, fh = floors * 3.15, wide = street !== 'lane';
    P.shop.add(x, KERB, z, rot, w, gh, d, seed, hue, pick([3, 2, 1, 0, 7, 5]), R() < .86 ? 1 : 0, R());
    P.floors.add(x, KERB + gh, z, rot, w, fh, d, seed, 4, hue, range(.28, .62), R());
    P.roof.add(x, KERB + gh + fh, z, rot, w, 1, d, seed, 0, hue, 0, 0); box(x, z, rot, w / 2, d / 2, gh + fh); buildings++;
    const fx = x + nx * d / 2, fz = z + nz * d / 2;
    if (R() < .62) { const o = (R() - .5) * (w - 4.2); (floors > 3 ? P.balconyTall : P.balcony).add(fx + tx * o, KERB + gh, fz + tz * o, rot, 3.2, fh, 1.15, R(), 0, hue, 0, 0); }
    const sh = pick([1, 3, 2, 0, 7, 5, 4, 1, 3, 2]), sw = Math.min(w * .82, 7.6);
    if (R() < .93) { sign(0, fx + nx * .22, KERB + gh - .02, fz + nz * .22, rot, sw, sw / 4.4, sh, nextH()); light(fx + nx * 2.6, fz + nz * 2.6, rot, w * .9, 6.5, NEON[sh], .50); }
    if (R() < .70) {
      const vh = pick([1, 3, 2, 0, 7, 4, 1, 3]), side = R() < .5 ? -1 : 1, o = side * (w / 2 - .9), bh = Math.min(fh - .4, range(4.6, 7.2)), bw = bh / 4;
      sign(1, fx + tx * o + nx * (bw / 2 + .25), KERB + gh + .7 + bh / 2, fz + tz * o + nz * (bw / 2 + .25), rot + Math.PI / 2, bw, bh, vh, nextV()); light(fx + tx * o + nx * 3, fz + tz * o + nz * 3, rot, 7, 8, NEON[vh], .42);
    }
    if (R() < .10) { const rh = pick([0, 1, 3, 4]); sign(0, x + nx * (d / 2 - .8), KERB + gh + fh + 2.1, z + nz * (d / 2 - .8), rot, 8, 1.9, rh, nextH(), 1.2); light(x + nx * d * .9, z + nz * d * .9, rot, 16, 14, NEON[rh], .30); }
    light(fx + nx * 1.7, fz + nz * 1.7, rot, w * .62, 3.4, [1, .72, .42], .62); // shop window spill
    if (wide && R() < .35) { const o = (R() - .5) * (w - 3); P.vend.add(fx + tx * o + nx * .55, KERB, fz + tz * o + nz * .55, rot, 1, 1, 1, R(), pick([0, 1, 3, 5]), 0, 0, 0); light(fx + tx * o + nx * 2, fz + tz * o + nz * 2, rot, 2.6, 2.6, [.8, .92, 1], .5); }
  };
  // a shop on a street corner also gets neon, a vending machine and light on its side wall
  const corner = (x, z, ex, ez, hw, d) => {
    const rot = Math.atan2(ex, ez), fx = x + ex * hw, fz = z + ez * hw, sh = pick([1, 3, 0, 2, 7, 4]), tx = ez, tz = -ex; light(fx + ex * 2.6, fz + ez * 2.6, rot, d * .6, 6, [1, .70, .42], .34);
    if (R() < .80) { const w = Math.min(d * .62, 6.6), o = (R() - .5) * (d - w - 1); sign(0, fx + ex * .16 + tx * o, KERB + 3.55, fz + ez * .16 + tz * o, rot, w, w / 4.4, sh, nextH()); light(fx + ex * 2.6 + tx * o, fz + ez * 2.6 + tz * o, rot, w * .9, 6.5, NEON[sh], .52); }
    if (R() < .75) { const vh = pick([1, 3, 2, 0, 7, 4]), bh = range(5, 7), bw = bh / 4, o = d * .5 - 1.1; sign(1, fx + tx * o + ex * (bw / 2 + .25), KERB + 5 + bh / 2, fz + tz * o + ez * (bw / 2 + .25), rot + Math.PI / 2, bw, bh, vh, nextV()); light(fx + tx * o + ex * 3, fz + tz * o + ez * 3, rot, 7, 8, NEON[vh], .44); }
    if (R() < .5) { const o = (R() - .5) * (d - 3); P.vend.add(fx + tx * o + ex * .55, KERB, fz + tz * o + ez * .55, rot, 1, 1, 1, R(), pick([0, 1, 3, 5]), 0, 0, 0); light(fx + tx * o + ex * 2, fz + tz * o + ez * 2, rot, 2.6, 2.6, [.8, .92, 1], .5); }
  };
  const PARKS = new Set([18, 43, 70, 93]);
  for (const b of blocks) if (b.district === 0) {
    const L = b.lot, minD = Math.min(sideInfo(L, 0).l, sideInfo(L, 1).l, sideInfo(L, 2).l, sideInfo(L, 3).l);
    if (PARKS.has(b.id)) {
      b.park = true;
      for (let k = 0; k < 16; k++) { const u = range(.12, .88), w = range(.12, .88), x = lerp(lerp(L[0][0], L[1][0], u), lerp(L[3][0], L[2][0], u), w), z = lerp(lerp(L[0][1], L[1][1], u), lerp(L[3][1], L[2][1], u), w); P.tree.add(x, KERB, z, R() * 6.28, range(1, 1.5), range(1, 1.5), 1, R(), R() < .4 ? 1 : 0, 0, 0, 0); post(x, z, .28, 'tree'); }
      for (let k = 0; k < 5; k++) { const t = k / 4; for (let m = 0; m < 9; m++) { const u = .1 + m / 8 * .8, x = lerp(lerp(L[0][0], L[1][0], u), lerp(L[3][0], L[2][0], u), .1 + t * .8), z = lerp(lerp(L[0][1], L[1][1], u), lerp(L[3][1], L[2][1], u), .1 + t * .8); P.lantern.add(x, 4.8 - Math.sin(u * Math.PI) * .9, z, R() * 6, 1, 1, 1, R(), R() < .7 ? 3 : 2, 0, 0, 0); } }
      light(b.c[0], b.c[1], 0, 30, 26, [1, .28, .10], .75); continue;
    }
    for (let k = 0; k < 4; k++) {
      const s = sideInfo(L, k), [nx, nz] = outward(s, b.c), rot = Math.atan2(nx, nz), dep = Math.min(13, minD * .40), odd = k % 2, end = s.l - (odd ? dep + .6 : 0); let u = odd ? dep + .6 : 0;
      while (u < end - 5) {
        let w = range(9.5, 17.5); if (end - u - w < 8) w = end - u; w = Math.min(w, 24); const d = dep - R() * 2.2, m = u + w / 2;
        walkUp(s.a[0] + s.dx * m - nx * d / 2, s.a[1] + s.dz * m - nz * d / 2, rot, w - .05, d, b, b.types[k]); if (!odd && u === 0) corner(s.a[0] + s.dx * m - nx * d / 2, s.a[1] + s.dz * m - nz * d / 2, -s.dx, -s.dz, w / 2, d); if (!odd && u + w > s.l - .5) corner(s.a[0] + s.dx * m - nx * d / 2, s.a[1] + s.dz * m - nz * d / 2, s.dx, s.dz, w / 2, d); u += w + (R() < .10 ? 2.6 : 0);
      }
    }
  }
  // lantern strings over the narrow streets and the market streets
  for (const e of edges) if ((e.type === 'lane' && (e.id * 7) % 3 !== 0) || e.type === 'mkt') {
    const n = Math.floor((e.len - e.ta - e.tb) / (e.type === 'mkt' ? 13 : 19)), span = e.hw + 3, px = -e.dz, pz = e.dx;
    for (let k = 0; k < n; k++) {
      const t = e.ta + (k + .5) / n * (e.len - e.ta - e.tb), cx = e.x + e.dx * t, cz = e.z + e.dz * t, hue = (k + e.id) % 4 === 0 ? 2 : 3, m = e.type === 'mkt' ? 7 : 5, hgt = range(6.2, 7.2);
      for (let q = 0; q < m; q++) { const u = (q + .5) / m * 2 - 1, sag = (1 - u * u) * .9; P.lantern.add(cx + px * u * span, hgt - sag, cz + pz * u * span, R() * 6.28, 1, 1, 1, R(), hue, 0, 0, 0); }
      P.wire.add(cx, hgt + .42, cz, Math.atan2(px, pz), 1, .9, span * 2, 0, 0, 0, 0, 0); light(cx, cz, Math.atan2(e.dx, e.dz) + Math.PI / 2, 8, span + 1.5, hue === 3 ? [1, .16, .06] : [1, .50, .12], .34);
    }
  }

  // ---------------------------------------------------------------- The Spires: glass towers on lit podiums
  const screen = (x, y, z, rot, w, h, type, hue) => { P.screen.add(x, y, z, rot, w, h, .5, R(), type, hue, 0, 0); const nx = Math.sin(rot), nz = Math.cos(rot); light(x + nx * (h * .4 + 5), z + nz * (h * .4 + 5), rot, w * .9 + 8, h * .6 + 12, NEON[hue], .55); };
  const tower = (x, z, rot, w, d, h, y0) => {
    const kind = Math.floor(R() * 3), seed = R(), style = pick([0, 0, 1, 2, 3, 0]), hue = pick([0, 1, 6, 4, 0, 6, 1]), lit = range(.22, .55), pool = [P.shaft, P.octa, P.round][kind]; if (kind === 2) d = w = Math.max(w, d) * .96;
    const h1 = h * range(.58, .78), k = range(.70, .86); pool.add(x, y0, z, rot, w, h1, d, seed, style, hue, lit, R() < .55 ? 1 : 0);
    const p2 = kind === 0 && R() < .4 ? P.octa : pool; p2.add(x, y0 + h1, z, rot, w * k, h - h1, d * k, seed + .31, style, hue, lit * .9, R() < .6 ? 1 : 0); P.crown.add(x, y0 + h, z, rot, w * k, range(5, 14), d * k, R(), 0, hue, 0, 1); buildings++;
    if (kind !== 2) P.roof.add(x, y0 + h1, z, rot, w, 1, d, seed, 1, hue, 0, 0);
  };
  const podium = (x, z, rot, w, d, h) => {
    const seed = R(), hue = pick([0, 1, 6, 4, 2, 0]); P.podium.add(x, KERB, z, rot, w, h, d, seed, 0, hue, 1, R()); P.roof.add(x, KERB + h, z, rot, w, 1, d, seed, 1, hue, 0, 0); box(x, z, rot, w / 2, d / 2, h);
    for (let k = 0; k < 4; k++) {
      const a = rot + k * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), hd = k % 2 ? w / 2 : d / 2, fw = k % 2 ? d : w, fx = x + nx * hd, fz = z + nz * hd, tx = nz, tz = -nx;
      light(fx + nx * 3, fz + nz * 3, a, fw * .55, 6, [.75, .86, 1], .55); light(fx + nx * 5, fz + nz * 5, a, fw * .5, 11, NEON[hue], .22);
      const r = R(); if (fw > 22 && r < .42) { const sh = h * range(.55, .75); screen(fx + nx * .5, KERB + h * .56, fz + nz * .5, a, Math.min(fw * .6, sh * 2.1), sh, Math.floor(R() * 5), pick([0, 1, 4, 7, 2, 5])); }
      else if (r < .80) { const s = pick([0, 1, 6, 4, 2]), sw = Math.min(fw * .62, 15); sign(0, fx + nx * .35, KERB + h * .62, fz + nz * .35, a, sw, sw / 4.2, s, nextH(), 1.1); light(fx + nx * 6, fz + nz * 6, a, sw, 13, NEON[s], .42); }
      if (R() < .55) { const s = pick([0, 1, 4, 3, 5]), bh = h * range(.6, .85), bw = bh / 4, o = (R() < .5 ? -1 : 1) * (fw / 2 - 1.2); sign(1, fx + tx * o + nx * (bw / 2 + .3), KERB + h * .55, fz + tz * o + nz * (bw / 2 + .3), a + Math.PI / 2, bw, bh, s, nextV(), 1.1); light(fx + tx * o + nx * 5, fz + tz * o + nz * 5, a, 11, 11, NEON[s], .38); }
    }
  };
  for (const b of blocks) if (b.district === 1) {
    const L = b.lot, x0 = Math.min(L[0][0], L[3][0]), x1 = Math.min(L[1][0], L[2][0]), z0 = L[0][1], z1 = L[2][1], W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, far = Math.hypot(cx + 60, cz - 260), tall = h => h * lerp(1.15, .66, clamp(far / 620)), r = R();
    if (b.id === 108 + 8) b.plaza = true;
    if (b.plaza) { // one open square with a single great tower
      podium(cx, cz, 0, 46, 46, 12); tower(cx, cz, 0, 34, 34, 224, 12 + KERB);
      for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283, x = cx + Math.cos(a) * W * .42, z = cz + Math.sin(a) * D * .42; P.tree.add(x, KERB, z, R() * 6, 1.25, 1.35, 1, R(), 2, 0, 0, 0); post(x, z, .3, 'tree'); } light(cx, cz, 0, 55, 55, [.2, .7, 1], .42);
    } else if (r < .34) { const h = range(11, 17); podium(cx, cz, 0, W - 3, D - 3, h); tower(cx - W * .23, cz - D * .18, 0, range(30, 40), range(30, 40), tall(range(95, 200)), h + KERB); tower(cx + W * .22, cz + D * .20, 0, range(28, 38), range(28, 38), tall(range(80, 165)), h + KERB); }
    else if (r < .75) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const w = W / 2 - 7, d = D / 2 - 7, h = range(8, 19), px = cx + sx * (W / 4 + 2), pz = cz + sz * (D / 4 + 2); podium(px, pz, 0, w, d, h); if (R() < .88) tower(px, pz, 0, w * range(.58, .80), d * range(.58, .80), tall(range(60, 170)), h + KERB); }
    else for (const s of [-1, 1]) { const h = range(9, 18), px = cx + s * (W / 4 + 2.5); podium(px, cz, 0, W / 2 - 7, D - 4, h); tower(px, cz - D * .2, 0, W * .32, 34, tall(range(90, 190)), h + KERB); if (R() < .7) tower(px, cz + D * .24, 0, W * .30, 28, tall(range(60, 130)), h + KERB); }
  }

  // ---------------------------------------------------------------- The Docks: sheds, container stacks, cranes
  for (const b of blocks) if (b.district === 2) {
    const L = b.lot, x0 = Math.max(L[0][0], L[3][0]), x1 = L[1][0], z0 = L[0][1], z1 = L[2][1], W = x1 - x0, D = z1 - z0, r = R();
    if (D < 60) { P.shed.add((x0 + x1) / 2, KERB, (z0 + z1) / 2, 0, W - 16, 9, D - 8, R(), 0, Math.floor(R() * 8), 0, 0); box((x0 + x1) / 2, (z0 + z1) / 2, 0, (W - 16) / 2, (D - 8) / 2, 11); buildings++; continue; }
    const stacks = (xa, xb, za, zb) => { for (let z = za + 7; z < zb - 6; z += 15.5) for (let x = xa + 2; x < xb - 1.5; x += 2.62) { if (R() < .13) { x += 5.5; continue; } const n = 1 + Math.floor(R() * 3.6); for (let k = 0; k < n; k++) P.cont.add(x, KERB + k * 2.6, z, R() < .5 ? 0 : Math.PI, 2.44, 2.6, 12.2, R(), Math.floor(R() * 8), 0, 0, 0); box(x, z, 0, 1.25, 6.1, n * 2.6); } };
    const shed = (x, z, w, d) => { const h = range(8, 12.5), hue = Math.floor(R() * 8); P.shed.add(x, KERB, z, 0, w, h, d, R(), 0, hue, 1, 0); box(x, z, 0, w / 2, d / 2, h + 3); buildings++; for (const s of [-1, 1]) { light(x + s * (w / 2 + 4), z, Math.PI / 2, d * .45, 9, R() < .75 ? [1, .46, .10] : [.2, 1, .5], .62); light(x, z + s * (d / 2 + 4), 0, w * .4, 9, [1, .46, .10], .62); } if (R() < .6) { const s = pick([2, 5, 2, 3]); sign(0, x, KERB + h * .62, z + d / 2 + .3, 0, 14, 3.2, s, nextH(), .9); light(x, z + d / 2 + 7, 0, 14, 12, NEON[s], .34); } };
    if (r < .45) { shed(x0 + W * .28, (z0 + z1) / 2, W * .44, D * .72); stacks(x0 + W * .62, x1 - 4, z0 + 6, z1 - 6); }
    else if (r < .75) { shed(x0 + W / 2, z0 + D * .25, W * .80, D * .34); shed(x0 + W / 2, z0 + D * .76, W * .80, D * .32); }
    else { stacks(x0 + 5, x0 + W * .40, z0 + 6, z1 - 6); stacks(x0 + W * .60, x1 - 5, z0 + 6, z1 - 6); light((x0 + x1) / 2, (z0 + z1) / 2, 0, 18, D * .5, [1, .46, .10], .5); }
    for (const [u, w] of [[.5, .04], [.5, .96]]) { const x = lerp(x0, x1, u), z = lerp(z0, z1, w); P.lamp.add(x, KERB, z, w < .5 ? Math.PI : 0, 1, 15, 1.2, R(), 1, .46, .10, 1.5); post(x, z, .2, 'lamp', { light: lights.length, lamp: P.lamp.list.length - 1 }); light(x, z, 0, 24, 24, [1, .46, .10], .75); }
  }
  for (const z of [-480, -350, -205, -45, 110, 420, 540, 700]) { const x = bankR(z) + 5.5; P.crane.add(x, KERB, z, 0, 1, 1, 1, R(), 0, 2, 0, 0); for (const s of [-1, 1]) box(x, z + s * 7, 0, 1, 1, 30); light(x, z, 0, 24, 24, [1, .5, .12], .6); }

  for (let x = -780; x < 800; x += 46) { const d = Math.abs(x - riverC(-720)); light(x, -712, 0, 26, 17, d < 80 ? [.16, .46, 1] : x < riverC(-720) ? pick([[1, .20, .42], [.55, .22, 1], [1, .42, .16]]) : [1, .44, .12], d < 80 ? .85 : range(.30, .62)); }
  for (let z = -690; z < 780; z += 52) light(-804, z, Math.PI / 2, 28, 16, z < 0 ? pick([[1, .20, .42], [.55, .22, 1], [1, .42, .16]]) : pick([[.16, .60, 1], [.45, .22, 1], [.70, .85, 1]]), range(.30, .60));
  // ---------------------------------------------------------------- street lamps, trees, traffic lights
  for (const e of edges) {
    if (e.bridge) continue;
    const L = e.len - e.ta - e.tb, px = -e.dz, pz = e.dx, conf = { ave: [34, 8.6, 2.6, [.46, .76, 1], 1.05, 17], river: [30, 7.6, 2.2, [1, .80, .55], .85, 14], dock: [46, 10, 2.4, [1, .46, .10], .95, 19], col: [30, 6.2, 1.6, [1, .70, .38], .75, 12], mkt: [34, 5.4, 1.2, [1, .62, .30], .55, 10], lane: [44, 5.2, 1.0, [1, .62, .30], .55, 9] }[e.type];
    const [gap, h, arm, col, amp, rad] = conf, n = Math.max(1, Math.round(L / gap));
    for (let k = 0; k < n; k++) for (const s of e.hw > 7.5 && e.type !== 'dock' ? [-1, 1] : [(k + e.id) % 2 ? 1 : -1]) {
      const t = e.ta + (k + .5 + (s > 0 && e.hw > 7.5 ? .22 : -.1)) / n * L, o = s * (e.hw + .6), x = e.x + e.dx * t + px * o, z = e.z + e.dz * t + pz * o, rot = Math.atan2(-px * s, -pz * s), lx = x - px * s * arm, lz = z - pz * s * arm;
      const ref = lights.length; P.lamp.add(x, KERB, z, rot, 1, h, arm, R(), ...col, 1); post(x, z, .16, 'lamp', { light: ref, lamp: P.lamp.list.length - 1 }); light(lx, lz, 0, rad, rad, col, amp);
    }
    if (e.type === 'ave' || e.type === 'river' || e.type === 'mkt') {
      const m = Math.floor(L / (e.type === 'mkt' ? 20 : 17));
      for (let k = 0; k < m; k++) for (const s of [-1, 1]) { if (R() < .22) continue; const t = e.ta + (k + .05 + R() * .12) / m * L, o = s * (e.hw + 1.1), x = e.x + e.dx * t + px * o, z = e.z + e.dz * t + pz * o, q = e.type === 'mkt' ? range(.62, .85) : range(.9, 1.25); P.tree.add(x, KERB, z, R() * 6.28, q, q, 1, R(), e.type === 'mkt' ? 1 : e.type === 'ave' ? 2 : 0, 0, 0, 0); post(x, z, .24, 'tree'); }
    }
  }
  for (const n of nodes) if (n.signal) for (const e of n.e) {
    const s = e.a === n.id ? 1 : -1, t = (s > 0 ? e.ta : e.tb) - 1.4, ax = Math.abs(e.dx) > Math.abs(e.dz) ? 0 : 1, dx = e.dx * s, dz = e.dz * s, lx = -dz, lz = dx; // the left kerb for cars arriving here
    const x = n.x + dx * t + lx * (e.hw + .5), z = n.z + dz * t + lz * (e.hw + .5); if (deck(x, z) !== null) continue;
    P.signal.add(x, KERB, z, Math.atan2(dx, dz), Math.min(e.hw - 1.5, 7), 6.2, 1, R(), ax, (n.id * 3) % 7, 0, 0); post(x, z, .18, 'post', { signal: P.signal.list.length - 1 });
  }
  // the two bridges carry their own light
  for (const b of BRIDGES) { const m = Math.round((b.x1 - b.x0) / 14); for (let k = 0; k <= m; k++) for (const s of [-1, 1]) light(b.x0 + (b.x1 - b.x0) * k / m, b.z + s * (b.hw - 1), 0, 13, 13, b === LONG ? (k / m < .5 ? [.15, .75, 1] : [1, .18, .70]) : [1, .42, .12], .55); }
  light(riverC(-770), -735, 0, 70, 46, [.20, .62, 1], .9); // waterfall floodlights

  // ---------------------------------------------------------------- distant skyline past the edges of the map
  for (let k = 0; k < 130; k++) { const a = range(-.30, 2.2), d = range(1180, 1700), x = Math.cos(a) * d, z = Math.sin(a) * d; if (x < 900 && z < 900) continue; const h = range(60, 260) * (R() < .2 ? 1.4 : 1); P.shaft.add(x, -4, z, R() * 1.5, range(30, 60), h, range(30, 60), R(), pick([0, 1, 2]), 6, range(.25, .5), 0); }

  // ---------------------------------------------------------------- lookups for driving
  const G = 24, hash = new Map(), key = (i, j) => i * 4096 + j, put = (o, r) => { for (let i = Math.floor((o.x - r) / G); i <= Math.floor((o.x + r) / G); i++) for (let j = Math.floor((o.z - r) / G); j <= Math.floor((o.z + r) / G); j++) { const k = key(i, j); (hash.get(k) || hash.set(k, { s: [], r: [], b: [] }).get(k)); } };
  const fill = (arr, f, radius) => arr.forEach(o => { const r = radius(o); put(o, r); for (let i = Math.floor((o.x - r) / G); i <= Math.floor((o.x + r) / G); i++) for (let j = Math.floor((o.z - r) / G); j <= Math.floor((o.z + r) / G); j++) hash.get(key(i, j))[f].push(o); });
  fill(solid, 's', o => o.r); fill(round, 'r', o => o.r);
  blocks.forEach(b => { b.x = b.c[0]; b.z = b.c[1]; b.R = Math.max(...b.kerb.map(p => Math.hypot(p[0] - b.x, p[1] - b.z))); const r = b.raw, s = r.reduce((q, p, i) => { const n = r[(i + 1) % r.length]; return q + p[0] * n[1] - n[0] * p[1]; }, 0) > 0 ? 1 : -1; b.lines = r.map((p, i) => { const n = r[(i + 1) % r.length], dx = n[0] - p[0], dz = n[1] - p[1], l = Math.hypot(dx, dz); return [-dz / l * s, dx / l * s, -(-dz / l * s * p[0] + dx / l * s * p[1])]; }); }); fill(blocks, 'b', b => b.R);
  const EMPTY = { s: [], r: [], b: [] }, near = (x, z) => hash.get(key(Math.floor(x / G), Math.floor(z / G))) || EMPTY;
  const inBlock = (x, z) => { for (const b of near(x, z).b) { let d = 1e9; for (const l of b.lines) d = Math.min(d, l[0] * x + l[1] * z + l[2]); if (d > 0) return d; } return 0; };
  const height = (x, z) => {
    const h = deck(x, z); if (h !== null) return h;
    if (x > bankL(z) - 9 && x < bankR(z) + 9) return KERB * clamp(Math.min(Math.abs(x - bankL(z) + 9), Math.abs(x - bankR(z) - 9)) / .25);
    return KERB * clamp(inBlock(x, z) / .25);
  };
  const district = (x, z) => x > riverC(z) ? 2 : z > -4 ? 1 : 0;
  const km = edges.reduce((s, e) => s + e.len, 0) / 1000;
  return { nodes, edges, blocks, solid, round, lights, route, near, inBlock, height, district, km, buildings, eLong, eShort };
}
