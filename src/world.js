// Puts the city together: ground, river, cliff, bridges and all the pools, bakes the glow map, and decides what to draw.
import { THREE, U, Pool, Build, Quad, material, VS_INST } from './gfx.js';
import { buildCity, bankL, bankR, riverC, LONG, SHORT, BRIDGES, EDGE, deck, KERB } from './city.js';
import { PIECES, PROPS } from './pieces.js';
import * as M from './mats.js';
import { signAtlas } from './signs.js';
import { rng, clamp } from './util.js';

const CELL = 100, cellOf = (x, z) => Math.floor((x + 2400) / CELL) * 64 + Math.floor((z + 2400) / CELL);

function groundMeshes(city) {
  const mk = () => ({ p: [], n: [], r: [], k: [], i: [] });
  const quad = (g, pts, n, rs, k) => { const b = g.p.length / 3; pts.forEach((q, j) => { g.p.push(...q); g.n.push(...n); g.r.push(...(rs ? rs[j] : [0, 0, 0, 0])); g.k.push(...k); }); g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const base = mk(), over = mk(), up = [0, 1, 0];
  // plain asphalt under everything, split by the river
  const zs = []; for (let z = -712; z <= 806; z += 10) zs.push(z); if (zs[zs.length - 1] < 806) zs.push(806);
  for (let i = 0; i < zs.length - 1; i++) { const a = zs[i], b = zs[i + 1]; quad(base, [[-806, 0, b], [bankL(b) - 8, 0, b], [bankL(a) - 8, 0, a], [-806, 0, a]], up, null, [0, 0, 0, 0]); quad(base, [[bankR(b) + 8, 0, b], [806, 0, b], [806, 0, a], [bankR(a) + 8, 0, a]], up, null, [0, 0, 0, 0]); }
  // pavement blocks with kerbs
  for (const b of city.blocks) {
    const k = [2, b.district, 0, 0], P = b.kerb, c = base.p.length / 3, n = P.length; base.p.push(b.c[0], KERB, b.c[1]); base.n.push(...up); base.r.push(0, 0, 0, 0); base.k.push(...k);
    for (const p of P) { base.p.push(p[0], KERB, p[1]); base.n.push(...up); base.r.push(0, 0, 0, 0); base.k.push(...k); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; base.i.push(c, c + 1 + i, c + 1 + j); const p = P[i], q = P[j], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l; if (nx * (p[0] - b.c[0]) + nz * (p[1] - b.c[1]) < 0) { nx = -nx; nz = -nz; } quad(base, [[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], KERB, q[1]], [p[0], KERB, p[1]]], [nx, 0, nz], null, [3, 0, 0, 0]); }
  }
  // riverside walks and the stone river walls, open where the bridges land
  for (const s of [-1, 1]) {
    const bank = s < 0 ? bankL : bankR, cuts = [-712, ...BRIDGES.flatMap(b => [b.z - b.hw - .6, b.z + b.hw + .6]).sort((a, b) => a - b), 806];
    for (let c = 0; c < cuts.length - 1; c++) { const gap = c % 2 === 1, A = cuts[c], B = cuts[c + 1], n = Math.max(1, Math.round((B - A) / 9)); for (let i = 0; i < n; i++) {
      const a = A + (B - A) * i / n, b = A + (B - A) * (i + 1) / n, ia = bank(a), ib = bank(b), oa = ia + s * 9, ob = ib + s * 9;
      if (!gap) { quad(base, [[oa, KERB, a], [ob, KERB, b], [ib, KERB, b], [ia, KERB, a]], up, null, [2, 1, 0, 0]); quad(base, [[oa, 0, a], [ob, 0, b], [ob, KERB, b], [oa, KERB, a]], [s, 0, 0], null, [3, 0, 0, 0]); }
      quad(base, [[ia, -5, a], [ib, -5, b], [ib, gap ? 0 : KERB, b], [ia, gap ? 0 : KERB, a]], [-s, 0, 0], null, [3, 0, 0, 0]);
    } }
  }
  // strips outside the edge roads
  for (const [x0, x1, z0, z1] of [[-806, EDGE.x0 + 1, -712, 806], [EDGE.x1 - 1, 806, -712, 806]]) quad(base, [[x0, KERB, z1], [x1, KERB, z1], [x1, KERB, z0], [x0, KERB, z0]], up, null, [2, 2, 0, 0]);
  for (const [z0, z1] of [[-712, EDGE.z0 + 1], [EDGE.z1 - 1, 806]]) for (const [x0, x1] of [[-806, bankL((z0 + z1) / 2) - 9], [bankR((z0 + z1) / 2) + 9, 806]]) quad(base, [[x0, KERB, z1], [x1, KERB, z1], [x1, KERB, z0], [x0, KERB, z0]], up, null, [2, 2, 0, 0]);
  for (const q of [[[-806, -5, 806], [806, -5, 806], [806, KERB, 806], [-806, KERB, 806]], [[806, -5, 806], [806, -5, -712], [806, KERB, -712], [806, KERB, 806]]]) quad(base, q, [0, 0, 1], null, [3, 0, 0, 0]);
  // painted road strips
  for (const e of city.edges) {
    if (e.bridge) continue; const px = -e.dz, pz = e.dx, L = e.len - e.ta - e.tb, k = [1, e.lanes, e.lw, (e.ca ? 2 : 0) + (e.cb ? 1 : 0)], at = (t, o) => [e.x + e.dx * (e.ta + t) + px * o, .004, e.z + e.dz * (e.ta + t) + pz * o];
    quad(over, [at(0, -e.hw), at(0, e.hw), at(L, e.hw), at(L, -e.hw)], up, [[-e.hw, 0, e.hw, L], [e.hw, 0, e.hw, L], [e.hw, L, e.hw, L], [-e.hw, L, e.hw, L]], k);
  }
  for (const b of BRIDGES) { // bridge decks
    const n = 64, L = b.x1 - b.x0, e = b === LONG ? city.eLong : city.eShort, k = [1, e.lanes, e.lw, 0], X = i => b.x0 + L * i / n, Y = i => b.h * .5 * (1 - Math.cos(i / n * Math.PI * 2)) + .012;
    for (let i = -1; i <= n; i++) { const a = clamp(i, 0, n), c = clamp(i + 1, 0, n), xa = i < 0 ? b.x0 - 2 : X(i), xb = i === n ? b.x1 + 2 : X(i + 1), ya = Y(a), yb = Y(c), l = Math.hypot(xb - xa, yb - ya), nn = [-(yb - ya) / l, (xb - xa) / l, 0]; quad(over, [[xa, ya, b.z + b.hw], [xb, yb, b.z + b.hw], [xb, yb, b.z - b.hw], [xa, ya, b.z - b.hw]], nn, [[b.hw, xa - b.x0, b.hw, L], [b.hw, xb - b.x0, b.hw, L], [-b.hw, xb - b.x0, b.hw, L], [-b.hw, xa - b.x0, b.hw, L]], k); }
  }
  const out = g => { const G = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); G.setAttribute('position', f(g.p, 3)); G.setAttribute('normal', f(g.n, 3)); G.setAttribute('aRoad', f(g.r, 4)); G.setAttribute('aKind', f(g.k, 4)); G.setIndex(new THREE.Uint32BufferAttribute(g.i, 1)); G.tris = g.i.length / 3; return G; };
  return [out(base), out(over)];
}

// Suspension bridge (and the small arch bridge) in plain metres; one half per colour.
function bridgePiece(b, half) {
  const B = new Build(), Z = [0, 0, 0], L = b.x1 - b.x0, mid = (b.x0 + b.x1) / 2, n = 56, Y = x => deck(clamp(x, b.x0 + .01, b.x1 - .01), b.z) ?? 0, big = b === LONG, bar = (x0, y0, x1, y1, z, w, h, m) => { const q = [[x0, y0], [x1, y1]]; for (const s of [-1, 1]) B.quad(s > 0 ? [[Z, [x0, y0 - h / 2, z + w / 2]], [Z, [x1, y1 - h / 2, z + w / 2]], [Z, [x1, y1 + h / 2, z + w / 2]], [Z, [x0, y0 + h / 2, z + w / 2]]] : [[Z, [x1, y1 - h / 2, z - w / 2]], [Z, [x0, y0 - h / 2, z - w / 2]], [Z, [x0, y0 + h / 2, z - w / 2]], [Z, [x1, y1 + h / 2, z - w / 2]]], [0, 0, s], m); B.quad([[Z, [x0, y0 + h / 2, z + w / 2]], [Z, [x1, y1 + h / 2, z + w / 2]], [Z, [x1, y1 + h / 2, z - w / 2]], [Z, [x0, y0 + h / 2, z - w / 2]]], [0, 1, 0], m); B.quad([[Z, [x0, y0 - h / 2, z - w / 2]], [Z, [x1, y1 - h / 2, z - w / 2]], [Z, [x1, y1 - h / 2, z + w / 2]], [Z, [x0, y0 - h / 2, z + w / 2]]], [0, -1, 0], m); };
  for (let i = 0; i < n; i++) {
    const xa = b.x0 + L * i / n, xb = b.x0 + L * (i + 1) / n; if (((xa + xb) / 2 < mid) !== (half === 0)) continue; const ya = Y(xa), yb = Y(xb);
    for (const s of [-1, 1]) { const z = b.z + s * (b.hw + .25); bar(xa, ya + .38, xb, yb + .38, z, .5, .80, big ? 1 : 1); bar(xa, ya + 1.15, xb, yb + 1.15, z, .10, .10, 2); bar(xa, ya + .80, xb, yb + .80, z - s * .24, .06, .09, 3); if (i % 2 === 0) B.mbox(xa, ya + .7, z, .10, .5, .10, 2); bar(xa, ya - .7, xb, yb - .7, z + s * .5, .7, 1.5, 1); bar(xa, ya - .25, xb, yb - .25, z + s * .9, .10, .18, 3); }
    B.quad([[Z, [xa, ya - 1.3, b.z - b.hw]], [Z, [xb, yb - 1.3, b.z - b.hw]], [Z, [xb, yb - 1.3, b.z + b.hw]], [Z, [xa, ya - 1.3, b.z + b.hw]]], [0, -1, 0], 1);
  }
  if (big) {
    const tw = [b.x0 + L * .24, b.x0 + L * .76], top = 40, xt = tw[half];
    for (const s of [-1, 1]) { const z = b.z + s * (b.hw + 1.4); B.box(Z, [xt - 1.3, -6, z - 1.0], Z, [xt + 1.3, top, z + 1.0], { f: 1, d: null }); for (const e of [-1, 1]) B.box(Z, [xt + e * 1.32 - .07, 2, z - .16], Z, [xt + e * 1.32 + .07, top, z + .16], { f: 3, d: null }); B.box(Z, [xt - .4, top, z - .4], Z, [xt + .4, top + .8, z + .4], 18); }
    for (const y of [17, 29, 38]) { B.box(Z, [xt - .9, y, b.z - b.hw - 1], Z, [xt + .9, y + 1.8, b.z + b.hw + 1], 1); B.box(Z, [xt - .95, y - .15, b.z - b.hw], Z, [xt + .95, y, b.z + b.hw], 3); }
    const cable = x => x < tw[0] ? lerp2(1.2, top, (x - b.x0) / (tw[0] - b.x0)) : x > tw[1] ? lerp2(1.2, top, (b.x1 - x) / (b.x1 - tw[1])) : 11 + (top - 11) * Math.pow((x - mid) / (tw[1] - mid), 2), m = 72;
    function lerp2(a, c, t) { t = clamp(t); return a + (c - a) * (t * t * .35 + t * .65); }
    for (let i = 0; i < m; i++) { const xa = b.x0 + L * i / m, xb = b.x0 + L * (i + 1) / m; if (((xa + xb) / 2 < mid) !== (half === 0)) continue; for (const s of [-1, 1]) { const z = b.z + s * (b.hw + 1.4); bar(xa, cable(xa), xb, cable(xb), z, .28, .28, 2); bar(xa, cable(xa) + .20, xb, cable(xb) + .20, z, .12, .10, 3); if (i % 2 === 0 && cable(xa) > Y(xa) + 2.5) B.box(Z, [xa - .05, Y(xa), z - .05], Z, [xa + .05, cable(xa), z + .05], { f: 2, t: null, d: null }); } }
  } else for (const s of [-1, 1]) for (let i = 0; i < 20; i++) { const u = i / 20, v = (i + 1) / 20, xa = b.x0 + 14 + (L - 28) * u, xb = b.x0 + 14 + (L - 28) * v; if (((xa + xb) / 2 < mid) !== (half === 0)) continue; const y = t => -3.5 + Math.sin(t * Math.PI) * 5.2; bar(xa, y(u), xb, y(v), b.z + s * (b.hw + .5), 1.0, 1.1, 1); }
  return B;
}

function cliffMesh() {
  const R = rng(77), G = new THREE.BufferGeometry(), p = [], ny = 9, pts = []; for (let z = 830; z > -700; z -= 14) pts.push([-806, z, -1, 0]); for (let x = -806; x < 860; x += 13) pts.push([x, -714, 0, -1]);
  const H = pts.map((q, i) => { const notch = q[3] ? clamp(1 - Math.abs(q[0] - riverC(-720)) / 62) : 0; return { q, h: (q[3] ? 78 : 40) + Math.sin(i * .31) * 12 + Math.sin(i * .83) * 7 + R() * 9, n: notch > .12 ? 1 : 0 }; });
  const V = H.map(({ q, h, n }) => Array.from({ length: ny }, (_, k) => { const v = k / (ny - 1), out = n ? 22 + v * 4 : 2 + Math.pow(v, 1.5) * 26 + (R() - .5) * 8 * (k > 0 ? 1 : 0), hh = n ? 60 : h; return [q[0] + q[2] * out + (R() - .5) * (n ? 2 : 6), -5 + v * (hh + 5) + (k && k < ny - 1 ? (R() - .5) * 5 : 0), q[1] + q[3] * out + (R() - .5) * 3]; }));
  for (let i = 0; i < V.length - 1; i++) for (let k = 0; k < ny - 1; k++) { const a = V[i][k], b = V[i + 1][k], c = V[i + 1][k + 1], d = V[i][k + 1]; p.push(...a, ...b, ...c, ...a, ...c, ...d); }
  for (let i = 0; i < V.length - 1; i++) { const a = V[i][ny - 1], b = V[i + 1][ny - 1], o = H[i].q, e = [a[0] + o[2] * 160, a[1] + 14, a[2] + o[3] * 160], f = [b[0] + o[2] * 160, b[1] + 14, b[2] + o[3] * 160]; p.push(...a, ...b, ...f, ...a, ...f, ...e); }
  G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.computeVertexNormals(); const N = G.attributes.normal; for (let i = 0; i < N.count; i++) { const x = N.getX(i), y = N.getY(i), z = N.getZ(i); if (y < -.05 || (y < .2 && (p[i * 3 + 2] < -700 ? z < 0 : x < 0))) N.setXYZ(i, -x, -y, -z); } return G;
}
function fallMesh() {
  const x0 = bankL(-720) - 2, x1 = bankR(-720) + 2, nu = 46, nv = 26, p = [], uv = [], ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = i / nu, lip = v < .12 ? v / .12 : 1, y = v < .12 ? 61 - lip * lip * 1.5 : 59.5 - 63 * Math.pow((v - .12) / .88, 1.12); p.push(x0 + (x1 - x0) * u, y, -740 + lip * 5.5 + (v > .12 ? (v - .12) * 5 : 0) + Math.sin(u * 21) * .7 + Math.sin(u * 47) * .35); uv.push(u, v); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, b + 1, a, b + 1, a + 1); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(ix); return G;
}

export function buildWorld(renderer, Q) {
  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true; const P = {}, pools = [], atlas = signAtlas();
  const city_ = M.cityMat(), clip = M.cityMat({ CLIP: 1 }), prop = M.propMat(), tree = M.propMat({ TREE: 1 }, THREE.DoubleSide), hang = M.propMat({ HANG: 1 }), sign = M.signMat(atlas), scr = M.screenMat(atlas);
  const pool = (name, B, mat, opt) => { const p = new Pool(name, B.geo(), mat, opt); P[name] = p; pools.push(p); scene.add(p.mesh); return p; };
  const big = { big: 1 };
  for (const [k, far] of Object.entries({ shaft: 2400, octa: 2400, round: 2400, podium: 900, crown: 1500, shop: 420, floors: 900, roof: 260, shed: 900, cont: 520, crane: 1200 })) { pool(k, PIECES[k](), city_, { far, layers: k === 'roof' ? [0] : ['crown', 'crane', 'cont'].includes(k) ? [0, 1] : [0, 1, 2] }); P[k].big = ['shaft', 'octa', 'round', 'podium', 'crown', 'shed', 'crane'].includes(k); }
  pool('balcony', PIECES.balcony(3), clip, { far: 170, layers: [0, 1] }); pool('balconyTall', PIECES.balcony(8), clip, { far: 170, layers: [0, 1] });
  pool('sign', PROPS.sign(), sign, { far: 620 }); pool('screen', PROPS.screen(), scr, { far: 1100 }); P.screen.big = true;
  pool('lamp', PROPS.lamp(), prop, { far: 480 }); pool('signal', PROPS.signal(), prop, { far: 320, layers: [0, 1] }); pool('tree', PROPS.tree(), tree, { far: 230, layers: [0, 1] }); pool('lantern', PROPS.lantern(), hang, { far: 240 }); pool('wire', PROPS.wire(), prop, { far: 110, layers: [0] }); pool('vend', PROPS.vend(), prop, { far: 200 });
  const rail = new Build(); for (const x of [-3, 0]) rail.mbox(x + 1.5, 0, 0, .07, 1.05, .07, 2); rail.mbox(0, 1.02, 0, 6, .07, .09, 10); rail.mbox(0, .55, 0, 6, .04, .04, 2); rail.mbox(0, .25, 0, 6, .04, .04, 2); pool('rail', rail, prop, { far: 170, layers: [0, 1] });
  const bar = new Build(); bar.box([0, 0, 0], [-3, 0, -.35], [0, 0, 0], [3, .35, .35], { f: 1, d: null }); bar.box([0, 0, 0], [-3, .35, -.16], [0, 0, 0], [3, .95, .16], { f: 1, d: null }); bar.box([0, 0, 0], [-2.8, .70, .16], [0, 0, 0], [2.8, .78, .19], { f: 3, d: null }); pool('barrier', bar, city_, { far: 300, layers: [0, 1] });
  const t0 = performance.now(), city = buildCity(P);
  // railings and edge barriers
  for (const bank of [bankL, bankR]) for (let z = -708; z < 803; z += 6) { if (BRIDGES.some(b => Math.abs(z - b.z) < b.hw + 3.2)) continue; const a = Math.atan2(bank(z + 3) - bank(z - 3), 6); P.rail.add(bank(z) + (bank === bankL ? -.3 : .3), KERB, z, Math.PI / 2 + a, 1, 1, 1, 0); }
  for (let x = EDGE.x0 + 3; x < EDGE.x1; x += 6) for (const [z, r] of [[EDGE.z0, 0], [EDGE.z1, Math.PI]]) if (x < bankL(z) - 1 || x > bankR(z) + 1) P.barrier.add(x, 0, z, r, 1, 1, 1, 0, 0, 2, 0, 0); for (let z = EDGE.z0 + 3; z < EDGE.z1; z += 6) for (const [x, r] of [[EDGE.x0, Math.PI / 2], [EDGE.x1, -Math.PI / 2]]) P.barrier.add(x, 0, z, r, 1, 1, 1, 0, 0, 2, 0, 0);
  // cones and halos reuse the lamp positions
  pool('cone', PROPS.cone(), M.coneMat(), { far: 130, layers: [0], order: 20 }); pool('halo', PROPS.halo(), M.haloMat(), { far: 420, layers: [0, 1], order: 21 });
  for (const r of P.lamp.list) { P.cone.list.push([...r]); const h = [...r]; h[4] = 1; h[11] = r[11] * 1.0; P.halo.list.push(h); }
  for (const b of BRIDGES) { const m = Math.round((b.x1 - b.x0) / 7); for (let k = 0; k <= m; k++) { const x = b.x0 + (b.x1 - b.x0) * k / m; for (const s of [-1, 1]) { const c = b === SHORT ? [1, .45, .14] : k / m < .5 ? [.12, .80, 1] : [1, .12, .60]; P.halo.add(x, (deck(x, b.z) ?? 0) + 1, b.z + s * b.hw, 1.1, 0, 0, 0, 0, ...c, .55); } } }
  for (let k = 0; k < 18; k++) { const u = k / 17; P.halo.add(bankL(-718) + (bankR(-718) - bankL(-718)) * u, 1 + (k % 3) * 5, -722 + (k % 4) * 3, 17 + (k % 5) * 4, 0, 0, 0, 0, .16, .40, .70, .50); }
  // single pieces
  const one = (name, B, hue) => { pool(name, B, city_, { far: 1400 }); P[name].big = true; P[name].add(riverC(0) + 10, 0, 0, 0, 1, 1, 1, .5, 0, hue, 0, 1); P[name].fixed = true; };
  const place = (name, b, half, hue) => { const B = bridgePiece(b, half), cx = half ? b.x1 - 30 : b.x0 + 30; for (let i = 0; i < B.o.length; i += 3) { B.o[i] -= cx; B.o[i + 2] -= b.z; } pool(name, B, city_, { far: 1500 }); P[name].big = true; P[name].add(cx, 0, b.z, 0, 1, 1, 1, .5, 0, hue, 0, 1); };
  place('longA', LONG, 0, 0); place('longB', LONG, 1, 1); place('shortA', SHORT, 0, 2); place('shortB', SHORT, 1, 2);
  for (const p of pools) p.seal(cellOf);

  const [gb, go] = groundMeshes(city), still = (g, m, layers, order = 0) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.matrixAutoUpdate = false; x.renderOrder = order; x.layers.disableAll(); layers.forEach(l => x.layers.enable(l)); scene.add(x); return x; };
  const ground = [still(gb, M.groundMat({ offset: 1 }), [0], 2), still(go, M.groundMat({ offset: -1 }), [0], 1)];
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([-2600, -3.2, 2600, 2600, -3.2, 2600, 2600, -3.2, -745, -2600, -3.2, -745], 3)); wg.setIndex([0, 1, 2, 0, 2, 3]); const water = still(wg, M.waterMat(), [0], 3);
  still(cliffMesh(), M.rockMat(), [0, 1], 1); still(fallMesh(), M.fallMat(), [0, 1], 10); const sky = still(new THREE.IcosahedronGeometry(1, 4), M.skyMat(), [0, 1, 2], 4); sky.material.depthFunc = THREE.LessEqualDepth;

  // ---- bake the glow map
  const glow = new THREE.WebGLRenderTarget(Q.glow, Q.glow, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const splash = new Pool('splash', (() => { const b = new Build(), k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => b.vert([0, 0, 0], [x, y, 0], [0, 0, 1], [0, 0, 0], 0)); b.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); return b.geo(); })(), M.splashMat());
  splash.list = city.lights; splash.mesh.material.side = THREE.DoubleSide; splash.seal(() => 0); const bs = new THREE.Scene(), bc = new THREE.Camera(); bs.add(splash.mesh);
  const bake = () => { splash.buf.array.set(splash.all); splash.flush(splash.total); renderer.setRenderTarget(glow); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(bs, bc); renderer.setRenderTarget(null); U.uGlow.value = glow.texture; };
  bake();
  // switch one lamp's light off again (when its post is knocked down): draw the same splash with a minus sign
  const unlight = i => { const l = city.lights[i]; if (!l) return; const a = splash.buf.array; a.set(l); a[3] = -l[3]; splash.flush(1); renderer.autoClear = false; renderer.setRenderTarget(glow); renderer.render(bs, bc); renderer.setRenderTarget(null); renderer.autoClear = true; };

  // ---- what to draw: whole map cells in front of the camera, plus everything close by (for reflections on the car)
  const cells = [...new Set(pools.flatMap(p => [...p.cells.keys()]))].map(id => ({ id, x: Math.floor(id / 64) * CELL - 2400 + CELL / 2, z: (id % 64) * CELL - 2400 + CELL / 2 }));
  let last = ''; const dir = new THREE.Vector3(), stats = { cells: 0, inst: 0 };
  function cull(cam, reach = 1) {
    cam.getWorldDirection(dir); const x = cam.position.x, z = cam.position.z, l = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / l, fz = dir.z / l, half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.max(cam.aspect, 1) / Math.max(l, .4)) + .06, s = Math.sin(half), c = Math.cos(half), all = l < .75;
    const pick = pad => { const ids = [], ds = []; let key = ''; for (const q of cells) { const dx = q.x - x, dz = q.z - z, d = Math.max(0, Math.hypot(dx, dz) - 60); const al = dx * fx + dz * fz, la = Math.abs(dx * fz - dz * fx); if (!all && d > 95 && (al < -pad || la * c - al * s > pad)) continue; ids.push(q.id); ds.push(d / reach); key += q.id + (d > 420 ? 'c' : d > 170 ? 'b' : 'a'); } return { ids, ds, key }; };
    const S = pick(78), B = pick(135), key = S.key + '|' + B.key; if (key === last) return; last = key; stats.cells = S.ids.length; stats.inst = 0;
    for (const p of pools) { const v = p.big ? B : S; p.show(v.ids, v.ds); stats.inst += p.count; }
  }
  stats.gen = performance.now() - t0; stats.tris = () => pools.reduce((s, p) => s + p.count * p.geo.tris, 0) + gb.tris + go.tris;
  return { scene, city, P, pools, atlas, glow, bake, unlight, cull, refresh: () => { last = ''; }, stats, sky, water, ground, cellOf, mats: { city_, prop, tree, hang, sign, scr, clip } };
}
