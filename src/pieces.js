// The 12 building pieces and the street props. Every building in the city is some of these, stretched and stacked.
// Materials: 0 windows 1 concrete 2 dark metal 3 light strip 4 shop glass 5 awning 6 corrugated wall 7 container
// 8 crane paint 9 small lamp 10 pale metal 11 plain wall 12 vending front 13 paper lantern 14 leaves 15 bark
// 16 lamp head 17 corner light strip 20-22 traffic lights 30 coat 31 skin 32 trousers 33 umbrella
import { Build } from './gfx.js';
import { rng } from './util.js';
const Z = [0, 0, 0];

export const PIECES = {
  shaft() { // 1: square tower
    const b = new Build(); b.box([-.5, 0, -.5], Z, [.5, 1, .5], Z, { f: 0, t: 1, d: null });
    for (const x of [-.5, .5]) for (const z of [-.5, .5]) b.box([x, 0, z], [-.16, 0, -.16], [x, 1, z], [.16, 0, .16], { f: 17, d: null });
    return b;
  },
  octa() { // 2: tower with cut corners
    const b = new Build(), k = .27, P = [[-k, .5], [k, .5], [.5, k], [.5, -k], [k, -.5], [-k, -.5], [-.5, -k], [-.5, k]];
    P.forEach((p, i) => { const q = P[(i + 1) % 8], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); b.quad([[[p[0], 0, p[1]], Z], [[q[0], 0, q[1]], Z], [[q[0], 1, q[1]], Z], [[p[0], 1, p[1]], Z]], [-dz / l, 0, dx / l].map(x => x), 0, dx, dz); });
    const t = (i, j, m, n) => b.quad([i, j, m, n].map(a => [[P[a][0], 1, P[a][1]], Z]), [0, 1, 0], 1);
    t(0, 1, 2, 7); t(7, 2, 3, 6); t(6, 3, 4, 5);
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) b.box([P[i][0], 0, P[i][1]], [-.11, 0, -.11], [P[i][0], 1, P[i][1]], [.11, 0, .11], { f: 17, d: null, t: null });
    return b;
  },
  round() { // 3: round tower
    const b = new Build(), n = 28;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28319, c = (i + 1) / n * 6.28319, p = [Math.sin(a) * .5, Math.cos(a) * .5], q = [Math.sin(c) * .5, Math.cos(c) * .5], dx = q[0] - p[0], dz = q[1] - p[1], m = (a + c) / 2;
      b.quad([[[p[0], 0, p[1]], Z], [[q[0], 0, q[1]], Z], [[q[0], 1, q[1]], Z], [[p[0], 1, p[1]], Z]], [Math.sin(m), 0, Math.cos(m)], 0, dx, dz);
      b.quad([[[0, 1, 0], Z], [[p[0], 1, p[1]], Z], [[q[0], 1, q[1]], Z], [[0, 1, 0], Z]], [0, 1, 0], 1);
      for (const y of [.333, .666, 1]) { const s = 1.012; b.quad([[[p[0] * s, y, p[1] * s], [0, -.5, 0]], [[q[0] * s, y, q[1] * s], [0, -.5, 0]], [[q[0] * s, y, q[1] * s], [0, .1, 0]], [[p[0] * s, y, p[1] * s], [0, .1, 0]]], [Math.sin(m), 0, Math.cos(m)], 3, dx, dz); }
    }
    return b;
  },
  podium() { // 4: street-level base of a tower: glass hall, canopy, dark upper screen wall
    const b = new Build(), h = [0, 5.2, 0];
    b.box([-.5, 0, -.5], [.5, 0, .5], [.5, 0, .5], [-.5, 5.2, -.5], { f: 4, t: null, d: null });
    b.box([-.5, 0, -.5], [0, 5.9, 0], [.5, 1, .5], Z, { f: 0, t: 1, d: 2 });
    b.box([-.5, 0, -.5], [-1.9, 5.2, -1.9], [.5, 0, .5], [1.9, 5.55, 1.9], 2);
    for (const s of [-1, 1]) { b.box([-.5, 0, s * .5], [-1.95, 5.28, s * 1.9 - .06], [.5, 0, s * .5], [1.95, 5.48, s * 1.9 + .06], 3); b.box([s * .5, 0, -.5], [s * 1.9 - .06, 5.28, -1.95], [s * .5, 0, .5], [s * 1.9 + .06, 5.48, 1.95], 3); }
    for (const x of [-.5, -.25, 0, .25, .5]) for (const z of [-.5, .5]) b.box([x, 0, z], [-.3, 0, -.3], [x, 0, z], [.3, 5.2, .3], { f: 1, t: null, d: null });
    for (const z of [-.2, .2]) for (const x of [-.5, .5]) b.box([x, 0, z], [-.3, 0, -.3], [x, 0, z], [.3, 5.2, .3], { f: 1, t: null, d: null });
    b.box([-.5, 1, -.5], [-.12, -.7, -.12], [.5, 1, .5], [.12, -.35, .12], { f: 3, t: null, d: null });
    return b;
  },
  crown() { // 5: what a tower wears on its roof
    const b = new Build(); b.box([-.31, 0, -.31], Z, [.31, .72, .31], Z, { f: 2, d: null, t: 1 }); b.box([-.31, .72, -.31], [-.2, -.5, -.2], [.31, .72, .31], [.2, .0, .2], { f: 3, d: null, t: null });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { b.box([x * .5, 0, z * .5], [x > 0 ? -.5 : 0, 0, z > 0 ? -3.6 : 0], [x * .5, 1, z * .5], [x > 0 ? 0 : .5, 0, z > 0 ? 0 : 3.6], { f: 2, d: null }); b.box([x * .5, 0, z * .5], [x > 0 ? -3.6 : 0, 0, z > 0 ? -.5 : 0], [x * .5, 1, z * .5], [x > 0 ? 0 : 3.6, 0, z > 0 ? 0 : .5], { f: 2, d: null }); }
    b.box([-.5, 0, -.5], [-.1, .1, -.1], [.5, 0, .5], [.1, .7, .1], { f: 3, d: null, t: null });
    b.box([0, .7, 0], [-.35, 0, -.35], [0, .7, 0], [.35, 9, .35], 2); b.box([0, .7, 0], [-.14, 9, -.14], [0, .7, 0], [.14, 24, .14], 2); b.box([0, .7, 0], [-.55, 23.4, -.55], [0, .7, 0], [.55, 24.5, .55], 18); b.box([0, .7, 0], [-.5, 12, -.5], [0, .7, 0], [.5, 13, .5], 18);
    return b;
  },
  shop() { // 6: shop at street level
    const b = new Build();
    b.box([-.5, 0, -.5], Z, [.5, 1, .5], [0, 0, -.35], { f: null, l: 11, r: 11, b: 11, t: null, d: null });
    b.quad([[[-.5, 0, .5], [.32, .35, -.32]], [[.5, 0, .5], [-.32, .35, -.32]], [[.5, 0, .5], [-.32, 2.95, -.32]], [[-.5, 0, .5], [.32, 2.95, -.32]]], [0, 0, 1], 4);
    for (const s of [-1, 1]) b.box([s * .5, 0, .5], [s > 0 ? -.34 : 0, 0, -.36], [s * .5, 1, .5], [s > 0 ? 0 : .34, 0, .04], { f: 11, b: null, d: null });
    b.box([-.5, 0, .5], [.3, 0, -.36], [.5, 0, .5], [-.3, .35, -.06], { f: 11, b: null, d: null }); b.box([-.5, 0, .5], [0, 2.95, -.36], [.5, 1, .5], [0, 0, .06], { f: 2, b: null });
    b.quad([[[-.5, 0, .5], [.25, 2.50, 1.35]], [[.5, 0, .5], [-.25, 2.50, 1.35]], [[.5, 0, .5], [-.25, 3.02, .05]], [[-.5, 0, .5], [.25, 3.02, .05]]], [0, .93, .37], 5);
    b.quad([[[-.5, 0, .5], [.25, 3.00, .05]], [[.5, 0, .5], [-.25, 3.00, .05]], [[.5, 0, .5], [-.25, 2.48, 1.34]], [[-.5, 0, .5], [.25, 2.48, 1.34]]], [0, -.93, -.2], 5);
    b.quad([[[-.5, 0, .5], [.25, 2.22, 1.35]], [[.5, 0, .5], [-.25, 2.22, 1.35]], [[.5, 0, .5], [-.25, 2.50, 1.35]], [[-.5, 0, .5], [.25, 2.50, 1.35]]], [0, 0, 1], 5);
    return b;
  },
  floors() { // 7: flats above the shop
    const b = new Build(); b.box([-.5, 0, -.5], Z, [.5, 1, .5], Z, { f: 0, t: null, d: null });
    b.box([-.5, 1, .5], [-.1, -.45, -.1], [.5, 1, .5], [.1, .05, .32], 11); b.box([-.5, 0, .5], [-.04, -.12, -.1], [.5, 0, .5], [.04, .16, .20], 11);
    for (const s of [-.5, .5]) b.box([s, 0, .5], [-.10, 0, -.05], [s, 1, .5], [.10, -.4, .12], { f: 11, b: null, t: null, d: null });
    return b;
  },
  balcony(n = 3) { // 8: iron landings, ladders and air conditioners, one set per floor; spare floors are hidden
    const b = new Build();
    for (let k = 0; k < n; k++) {
      const y = k * 3.15, n0 = b.m.length;
      b.mbox(0, y + .25, .58, 3.1, .07, 1.1, 2); b.mbox(0, y + 1.22, 1.10, 3.1, .05, .05, 2); b.mbox(0, y + .75, 1.10, 3.1, .03, .03, 2);
      for (const x of [-1.5, -.75, 0, .75, 1.5]) b.mbox(x, y + .3, 1.10, .04, .95, .04, 2);
      for (const x of [-1.52, 1.52]) b.mbox(x, y + 1.22, .58, .04, .05, 1.1, 2);
      b.mbox(k % 2 ? 1.0 : -1.0, y + .32, .35, .85, .62, .42, 10); b.mbox(k % 2 ? 1.0 : -1.0, y + .40, .57, .5, .46, .02, 2);
      if (k % 3 === 1) b.mbox(-.2, y + 1.5, .05, .22, .12, .16, 9);
      for (let i = n0; i < b.m.length; i++) b.u[i * 3 + 2] = y + 2.2;
    }
    return b;
  },
  roof() { // 9: parapet, plant and tanks
    const b = new Build(), w = { f: 11, d: null };
    b.box([-.5, 0, .5], [0, 0, -.22], [.5, 0, .5], [0, .85, 0], w); b.box([-.5, 0, -.5], [0, 0, 0], [.5, 0, -.5], [0, .85, .22], w); b.box([-.5, 0, -.5], [0, 0, .2], [-.5, 0, .5], [.22, .85, -.2], w); b.box([.5, 0, -.5], [-.22, 0, .2], [.5, 0, .5], [0, .85, -.2], w);
    b.box([-.5, 0, -.5], [0, .02, 0], [.5, 0, .5], [0, .05, 0], { f: null, b: null, l: null, r: null, t: 1, d: null });
    const u = (ax, az, x, y, z, W, H, D, m) => b.box([ax, 0, az], [x - W / 2, y, z - D / 2], [ax, 0, az], [x + W / 2, y + H, z + D / 2], m);
    u(-.22, -.15, 0, 0, 0, 2.4, 2.5, 2.8, 11); u(.22, .12, 0, .3, 0, 1.7, 1.1, 1.3, 10); u(.22, .12, 0, 1.4, 0, 1.1, .08, 1.0, 2); u(.22, -.24, .3, .3, 0, 1.2, .9, 1.0, 10); u(-.1, .28, 0, .2, 0, .5, .5, 3.4, 10);
    for (const [x, z] of [[-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]]) u(.02, -.28, x, 0, z, .12, 1.7, .12, 2);
    u(.02, -.28, 0, 1.7, 0, 1.9, 1.7, 1.9, 1); u(.02, -.28, 0, 3.4, 0, 1.5, .3, 1.5, 2); u(-.3, .3, 0, 0, 0, .07, 4.6, .07, 2); u(-.3, .3, 0, 3.6, 0, 1.3, .05, .05, 2); u(-.3, .3, 0, 4.1, 0, .9, .05, .05, 2);
    return b;
  },
  shed() { // 10: dockside warehouse
    const b = new Build(); b.box([-.5, 0, -.5], Z, [.5, 1, .5], Z, { f: 6, t: null, d: null });
    const r = (s, n) => b.quad(s > 0 ? [[[.5, 1, .5], [.7, -.2, .5]], [[.5, 1, -.5], [.7, -.2, -.5]], [[0, 1, -.5], [0, 3.2, -.5]], [[0, 1, .5], [0, 3.2, .5]]] : [[[-.5, 1, -.5], [-.7, -.2, -.5]], [[-.5, 1, .5], [-.7, -.2, .5]], [[0, 1, .5], [0, 3.2, .5]], [[0, 1, -.5], [0, 3.2, -.5]]], n, 1, 0, 1);
    r(1, [.2, .98, 0]); r(-1, [-.2, .98, 0]);
    for (const s of [-1, 1]) { const q = [[[-.5, 1, s * .5], [0, -.01, 0]], [[.5, 1, s * .5], [0, -.01, 0]], [[0, 1, s * .5], [0, 3.1, 0]], [[0, 1, s * .5], [0, 3.1, 0]]]; b.quad(s > 0 ? q : [q[1], q[0], q[3], q[2]], [0, 0, s], 6); }
    for (const x of [-.25, .25]) for (const s of [-1, 1]) { b.box([x, 0, s * .5], [-.28, 5.5, s > 0 ? 0 : -.9], [x, 0, s * .5], [.28, 5.7, s > 0 ? .9 : 0], 2); b.box([x, 0, s * .5], [-.22, 5.40, s > 0 ? .45 : -.85], [x, 0, s * .5], [.22, 5.5, s > 0 ? .85 : -.45], 9); }
    for (const z of [-.33, 0, .33]) for (const s of [-1, 1]) b.box([s * .5, 0, z], [s > 0 ? 0 : -.5, 5.2, -.25], [s * .5, 0, z], [s > 0 ? .5 : 0, 5.4, .25], 9);
    for (const z of [-.3, -.1, .1, .3]) { b.box([0, 1, z], [-.8, 3.0, -.8], [0, 1, z], [.8, 4.0, .8], 2); }
    return b;
  },
  cont() { return new Build().box([-.5, 0, -.5], Z, [.5, 1, .5], Z, { f: 7, d: null }); }, // 11: shipping container
  crane() { // 12: quay crane reaching over the river
    const b = new Build(), g = (x, y, z, w, h, d, m = 8) => b.mbox(x, y, z, w, h, d, m);
    for (const x of [-4, 10]) for (const z of [-8, 8]) g(x, 0, z, 1.2, 30, 1.2);
    for (const x of [-4, 10]) { g(x, 2, 0, 1, 1.4, 16); g(x, 29, 0, 1, 1.6, 17); g(x, 15, 0, .6, .8, 16); } for (const z of [-8, 8]) { g(3, 29, z, 15, 1.6, 1); g(3, 12, z, 14, .7, .6); }
    for (const z of [-2.4, 2.4]) { g(-9, 32, z, 64, 1.4, .8); } for (let x = -40; x <= 22; x += 5) g(x, 32.2, 0, .4, .5, 5);
    g(3, 30, 0, 1.2, 18, 1.2); g(6, 33.6, 0, 8, 4, 5.5); g(-14, 28.8, 0, 2.6, 2.8, 2.6, 10); g(-14, 29.4, 1.35, 2.2, 1.4, .06, 9); g(-24, 18, 0, .12, 14, .12, 2); g(-24, 16.6, 0, 2.2, 1.2, 10, 8);
    const stay = (x0, y0, x1, y1) => { for (const z of [-1.6, 1.6]) { const n = 12; for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n; b.box(Z, [Math.min(x0 + (x1 - x0) * t, x0 + (x1 - x0) * u), Math.min(y0 + (y1 - y0) * t, y0 + (y1 - y0) * u), z - .1], Z, [Math.max(x0 + (x1 - x0) * t, x0 + (x1 - x0) * u), Math.max(y0 + (y1 - y0) * t, y0 + (y1 - y0) * u) + .2, z + .1], 2); } } };
    stay(3, 47, -38, 33.4); stay(3, 47, 21, 33.4);
    for (const [x, y] of [[3, 48.2], [-41, 33.6], [23, 33.6]]) g(x, y, 0, 1.1, 1.1, 1.1, 18); for (let x = -36; x < 22; x += 8) g(x, 31.7, 2.6, .5, .3, .3, 9);
    return b;
  },
};

export const PROPS = {
  lamp() { // post + arm (arm stretches along z)
    const b = new Build(); b.box(Z, [-.16, 0, -.16], Z, [.16, .7, .16], 2); b.box(Z, [-.065, .6, -.065], [0, 1, 0], [.065, 0, .065], { f: 2, d: null }); b.box([0, 1, 0], [-.05, -.12, 0], [0, 1, 1], [.05, 0, .1], 2);
    b.box([0, 1, 1], [-.19, -.06, -.75], [0, 1, 1], [.19, .10, .25], { f: 2, d: null }); b.quad([[[0, 1, 1], [-.17, -.07, -.72]], [[0, 1, 1], [.17, -.07, -.72]], [[0, 1, 1], [.17, -.07, .22]], [[0, 1, 1], [-.17, -.07, .22]]], [0, -1, 0], 16); return b;
  },
  signal() { // traffic light; arm stretches along x, lamps face +z
    const b = new Build(); b.box(Z, [-.09, 0, -.09], [0, 1, 0], [.09, .1, .09], { f: 2, d: null }); b.box([0, 1, 0], [0, -.1, -.06], [1, 1, 0], [0, .04, .06], 2);
    for (const [a, x, y] of [[[1, 1, 0], -.1, -1.35], [[.45, 1, 0], 0, -1.35], [[0, 0, 0], .28, 2.6]]) { b.box(a, [x - .2, y, -.16], a, [x + .2, y + 1.2, .12], 2); [22, 21, 20].forEach((m, i) => b.quad([[a, [x - .13, y + .08 + i * .37, .135]], [a, [x + .13, y + .08 + i * .37, .135]], [a, [x + .13, y + .34 + i * .37, .135]], [a, [x - .13, y + .34 + i * .37, .135]]], [0, 0, 1], m)); }
    return b;
  },
  tree() {
    const b = new Build(), R = rng(3); b.tube(0, 0, 0, 2.6, .17, .10, 6, 15); for (const [x, z] of [[.6, .2], [-.5, .4], [.1, -.6]]) { for (let i = 0; i < 3; i++) b.mbox(x * (i + .6) / 3, 2.3 + i * .42, z * (i + .6) / 3, .09 - i * .02, .5, .09 - i * .02, 15); }
    for (let i = 0; i < 105; i++) { // leaf cards spread over a soft crown
      const a = R() * 6.283, u = R() * 2 - 1, r = Math.pow(R(), .42), s = Math.sqrt(1 - u * u), c = [Math.cos(a) * s * r * 1.75, 4.1 + u * r * 1.5, Math.sin(a) * s * r * 1.75], h = .34 + R() * .30, t = R() * 6.283, e = (R() - .5) * 1.8;
      const X = [Math.cos(t) * h, 0, Math.sin(t) * h], Y = [-Math.sin(t) * Math.sin(e) * h, Math.cos(e) * h, Math.cos(t) * Math.sin(e) * h], l = Math.hypot(c[0], c[1] - 3.6, c[2]) || 1, n = [c[0] / l, (c[1] - 3.6) / l, c[2] / l];
      const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => b.vert(Z, [c[0] + X[0] * p + Y[0] * q, c[1] + X[1] * p + Y[1] * q, c[2] + X[2] * p + Y[2] * q], n, [p, q, R()], 14)); b.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    } return b;
  },
  lantern() { const b = new Build(); b.ball(0, 0, 0, .34, .40, .34, 8, 5, 13); b.mbox(0, .36, 0, .22, .07, .22, 2); b.mbox(0, -.43, 0, .22, .07, .22, 2); b.mbox(0, -.75, 0, .05, .34, .05, 13); return b; },
  wire() { const b = new Build(), n = 10; for (let i = 0; i < n; i++) { const a = i / n - .5, c = (i + 1) / n - .5, y = u => -.9 * (1 - 4 * u * u); b.quad([[[0, 0, a], [.012, y(a), 0]], [[0, 0, c], [.012, y(c), 0]], [[0, 0, c], [.012, y(c) + .025, 0]], [[0, 0, a], [.012, y(a) + .025, 0]]], [1, 0, 0], 2); b.quad([[[0, 0, c], [-.012, y(c), 0]], [[0, 0, a], [-.012, y(a), 0]], [[0, 0, a], [-.012, y(a) + .025, 0]], [[0, 0, c], [-.012, y(c) + .025, 0]]], [-1, 0, 0], 2); } return b; },
  vend() { return new Build().mbox(0, 0, 0, 1.02, 1.86, .78, { f: 12, b: 2, l: 10, r: 10, t: 2, d: null }); },
  sign() { return new Build().box([-.5, -.5, 0], [0, 0, -.09], [.5, .5, 0], [0, 0, .09], { f: 40, b: 40, l: 2, r: 2, t: 2, d: 2 }); },
  screen() { const b = new Build(); b.box([-.5, -.5, 0], [-.2, -.2, -.4], [.5, .5, 0], [.2, .2, .1], { f: 2, b: null }); b.quad([[[-.5, -.5, 0], [0, 0, .12]], [[.5, -.5, 0], [0, 0, .12]], [[.5, .5, 0], [0, 0, .12]], [[-.5, .5, 0], [0, 0, .12]]], [0, 0, 1], 41); return b; },
  cone() { const b = new Build(); b.tube(0, 0, 0, 1, 1, .06, 16, 50); return b; },
  halo() { const b = new Build(), k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => b.vert(Z, [x, y, 0], [0, 0, 1], [x, y, 0], 51)); b.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); return b; },
  // aU.x = which limb (0 body, 1 left leg, 2 right leg, 3 left arm, 4 umbrella), used to animate the walk
  person() {
    const b = new Build(), part = (id, f) => { const n = b.m.length; f(); for (let i = n; i < b.m.length; i++) b.u[i * 3] = id; };
    part(1, () => { b.tube(-.09, 0, .06, .84, .06, .085, 6, 32); b.mbox(-.09, 0, .05, .10, .09, .26, 2); }); part(2, () => { b.tube(.09, 0, .06, .84, .06, .085, 6, 32); b.mbox(.09, 0, .05, .10, .09, .26, 2); });
    part(0, () => { b.tube(0, 0, .70, 1.16, .20, .17, 8, 30); b.tube(0, 0, 1.16, 1.46, .17, .10, 8, 30, true); b.ball(0, 1.62, 0, .105, .13, .115, 8, 6, 31); b.ball(0, 1.66, -.02, .115, .115, .12, 8, 4, 34); b.tube(.20, .06, 1.02, 1.40, .05, .055, 6, 30, true); b.mbox(.17, 1.0, .20, .09, .10, .30, 30); });
    part(3, () => { b.tube(-.22, 0, .84, 1.40, .042, .055, 6, 30, true); });
    part(4, () => { b.tube(.15, .30, 1.0, 2.12, .012, .012, 4, 10); b.tube(.15, .30, 1.90, 2.16, .62, .02, 8, 33); b.tube(.15, .30, 1.895, 1.90, .02, .62, 8, 33); }); return b;
  },
};
