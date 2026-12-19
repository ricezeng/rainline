// All shop signs, drawn by code. Letters are single neon strokes defined here, so no font file is needed.
// Channels: red = white-hot tube, green = coloured glow, blue = lit panel behind the tube.
import { THREE } from './gfx.js';
import { rng } from './util.js';
// Strokes on a 4 x 6 grid, y up. A curve is written as [cx, cy, rx, ry, from, to] in degrees.
const G = {
  A: [[0, 0, 2, 6, 4, 0], [.8, 2.2, 3.2, 2.2]], B: [[0, 0, 0, 6, 2.2, 6], [2.2, 4.6, 1.5, 1.4, 90, -90, 'c'], [0, 3.2, 2.4, 3.2], [2.3, 1.6, 1.7, 1.6, 90, -90, 'c'], [2.3, 0, 0, 0]], C: [[2.2, 3, 2.1, 3, 50, 310, 'c']],
  D: [[0, 0, 0, 6, 1.6, 6], [1.6, 3, 2.4, 3, 90, -90, 'c'], [1.6, 0, 0, 0]], E: [[3.7, 6, 0, 6, 0, 0, 3.7, 0], [0, 3.1, 3, 3.1]], F: [[3.7, 6, 0, 6, 0, 0], [0, 3.1, 2.9, 3.1]], G: [[2.2, 3, 2.1, 3, 50, 340, 'c'], [2.4, 2.4, 4.2, 2.4, 4.2, .6]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3.1, 4, 3.1]], I: [[.3, 0, .3, 6]], J: [[3.4, 6, 3.4, 1.8], [1.8, 1.8, 1.6, 1.8, 0, -170, 'c']], K: [[0, 0, 0, 6], [3.8, 6, 0, 2.6], [1.3, 3.7, 4, 0]], L: [[0, 6, 0, 0, 3.6, 0]],
  M: [[0, 0, .3, 6, 2.2, 1.6, 4.1, 6, 4.4, 0]], N: [[0, 0, 0, 6, 4, 0, 4, 6]], O: [[2.1, 3, 2.1, 3, 0, 360, 'c']], P: [[0, 0, 0, 6, 2.2, 6], [2.2, 4.3, 1.7, 1.7, 90, -90, 'c'], [2.2, 2.6, 0, 2.6]], Q: [[2.1, 3, 2.1, 3, 0, 360, 'c'], [2.6, 1.4, 4.2, -.4]],
  R: [[0, 0, 0, 6, 2.2, 6], [2.2, 4.4, 1.6, 1.6, 90, -90, 'c'], [2.2, 2.8, 0, 2.8], [1.8, 2.8, 4, 0]], S: [[2, 4.5, 1.7, 1.5, 35, 270, 'c'], [2, 1.5, 1.8, 1.5, 90, -145, 'c']], T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 2], [2, 2, 2, 2, 180, 360, 'c'], [4, 2, 4, 6]],
  V: [[0, 6, 2, 0, 4, 6]], W: [[0, 6, 1, 0, 2.4, 4.4, 3.8, 0, 4.8, 6]], X: [[0, 0, 4, 6], [0, 6, 4, 0]], Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]], Z: [[0, 6, 4, 6, 0, 0, 4, 0]], '&': [[4, 0, .9, 4.4], [1.9, 4.8, 1.1, 1.2, 190, -40, 'c'], [2.6, 3.9, .6, 2.2], [1.6, 1.5, 1.5, 1.5, 120, 380, 'c']],
  0: [[2, 3, 2, 3, 0, 360, 'c']], 2: [[2, 4.3, 1.8, 1.7, 170, -30, 'c'], [3.5, 3.4, 0, 0, 4, 0]], 4: [[3, 0, 3, 6, 0, 1.9, 4, 1.9]], 7: [[0, 6, 4, 6, 1.4, 0]], 9: [[2, 4.2, 1.8, 1.8, 0, 360, 'c'], [3.8, 4.2, 2.6, 0]], "'": [[1, 6, .8, 4.8]],
};
const W_OF = { I: .6, L: 3.7, "'": 1.6, M: 4.6, W: 5, ' ': 2.2 };
// Made-up names.
const H = ['TUMBLE NOODLE', 'VELVET OTTER', 'SLEEPY SQUID', 'OLD TIN DINER', 'PLUM & ASH', 'KETTLE CLUB', 'TWO HERONS', 'SALT LANTERN', 'PIXEL PALACE', 'DUMPLING 9', 'THE WET CAT', 'WOBBLE LAUNDRY', 'HALFMOON TEA', 'RADIO TURNIP', 'CROOKED FORK', 'HOTEL MARROW', 'ZINC RECORDS', 'LAST TRAM', 'DAMP KOALA', 'SUGAR VOLT', 'OCTO SUSHI', 'GRUMPY RAMEN', 'PAPER FOX', 'MIDNIGHT FIG'];
const V = ['NOODLE', 'KARAOKE', 'HOTEL', 'BAR', 'ARCADE', 'TEA', 'RAMEN', 'DISCO', 'PHO', 'CLUB', 'CURRY', 'BOOKS', 'SUSHI', 'JAZZ', 'GRILL', 'TATTOO', 'CAFE', 'MOTEL', 'DICE', 'BAO', 'VINYL', 'SPA', 'PIZZA', 'GAMES', 'SOUP', 'KEBAB', 'OPEN', 'LOTUS', 'DONUT', 'WOK', 'GIN', 'NEON'];
// little pictures, on a 10 x 10 grid
const ICON = {
  bowl: [[5, 5, 4.2, 4, 180, 360, 'c'], [.8, 5, 9.2, 5], [3, 5, 2, 9], [4.4, 5, 3.6, 9.4], [6.2, 6.2, 1, 1.2, 180, 0, 'c']], glass: [[1.5, 9, 8.5, 9, 5, 5, 1.5, 9], [5, 5, 5, 1], [3, 1, 7, 1], [6.4, 8, .8, .8, 0, 360, 'c']], fish: [[4.4, 5, 3.8, 2.4, 25, 335, 'c'], [7.8, 6, 9.6, 8, 9.6, 2, 7.8, 4], [2.8, 5.6, .3, .3, 0, 360, 'c']],
  cat: [[5, 4.4, 3.6, 3.2, 0, 360, 'c'], [1.9, 6, 2, 9.4, 4, 7.4], [8.1, 6, 8, 9.4, 6, 7.4], [3.7, 4.8, .3, .5, 0, 360, 'c'], [6.3, 4.8, .3, .5, 0, 360, 'c']], star: [[5, 9.6, 6.2, 6.2, 9.8, 6.2, 6.9, 4, 8, .6, 5, 2.7, 2, .6, 3.1, 4, .2, 6.2, 3.8, 6.2, 5, 9.6]], cup: [[1.5, 7.5, 2.2, 1.5, 6.8, 1.5, 7.5, 7.5, 1.5, 7.5], [7.4, 5.2, 1.6, 1.5, 80, -80, 'c'], [3.4, 8.4, 3.8, 9.8], [5.4, 8.4, 5.8, 9.8]],
  note: [[3, 2, 1.6, 1.2, 0, 360, 'c'], [4.6, 2, 4.6, 9, 8.6, 8, 8.6, 5.6, 4.6, 6.6]], moon: [[5, 5, 4, 4, 60, 300, 'c'], [7.4, 5, 3.4, 3.6, 105, 255, 'c']], bolt: [[6.4, 9.6, 2, 4.4, 5, 4.4, 3.6, .4, 8.2, 5.8, 5.2, 5.8, 6.4, 9.6]], wave: [[2, 5, 1.5, 1.5, 180, 0, 'c'], [5, 5, 1.5, 1.5, 180, 360, 'c'], [8, 5, 1.5, 1.5, 180, 0, 'c'], [2, 2.6, 1.5, 1.5, 180, 0, 'c'], [5, 2.6, 1.5, 1.5, 180, 360, 'c'], [8, 2.6, 1.5, 1.5, 180, 0, 'c']],
};
function trace(c, strokes, x, y, s) {
  for (const q of strokes) {
    c.beginPath();
    if (q[6] === 'c') { const [cx, cy, rx, ry, a, b] = q, n = 22; for (let i = 0; i <= n; i++) { const t = (a + (b - a) * i / n) * Math.PI / 180; c[i ? 'lineTo' : 'moveTo'](x + (cx + Math.cos(t) * rx) * s, y - (cy + Math.sin(t) * ry) * s); } }
    else for (let i = 0; i < q.length; i += 2) c[i ? 'lineTo' : 'moveTo'](x + q[i] * s, y - q[i + 1] * s);
    c.stroke();
  }
}
export const textWidth = t => [...t].reduce((w, k) => w + (W_OF[k] || 4.2) + 1.25, -1.25);
export function neonText(c, t, x, y, s) { for (const k of t) { if (G[k]) trace(c, G[k], x, y, s); x += ((W_OF[k] || 4.2) + 1.25) * s; } }
export const neonIcon = (c, k, x, y, s) => trace(c, ICON[k], x, y, s);

export function signAtlas() {
  const S = 2048, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), R = rng(21), K = Object.keys(ICON); c.fillStyle = '#000'; c.fillRect(0, 0, S, S); c.lineCap = c.lineJoin = 'round';
  // Draw one sign: wide soft glow, then the coloured tube, then its hot core. "lighter" adds the passes up.
  const glow = (f, lw, x, y, w, h) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalCompositeOperation = 'lighter'; for (const [k, a] of [[4.6, .05], [3.2, .08], [2.1, .14]]) { c.strokeStyle = `rgba(0,255,0,${a})`; c.lineWidth = lw * k; f(); } c.strokeStyle = 'rgb(0,200,0)'; c.lineWidth = lw; f(); c.strokeStyle = 'rgb(255,0,0)'; c.lineWidth = lw * .34; f(); c.restore(); };
  const back = (x, y, w, h, mode) => { const g = c.createLinearGradient(x, y, x, y + h); const b = mode === 1 ? 150 : mode === 2 ? 34 : 12; g.addColorStop(0, `rgb(0,${mode === 1 ? 70 : 6},${b})`); g.addColorStop(1, `rgb(0,${mode === 1 ? 46 : 2},${b * .7})`); c.fillStyle = g; c.fillRect(x + 2, y + 2, w - 4, h - 4); };
  for (let i = 0; i < 24; i++) {
    const x = i % 4 * 512, y = Math.floor(i / 4) * 128, t = H[i], mode = i % 5 === 3 ? 1 : i % 3 === 0 ? 2 : 0, icon = i % 2 === 0 ? K[i / 2 % K.length] : null; back(x, y, 512, 128, mode); const tw = textWidth(t), room = icon ? 390 : 470, s = Math.min(11.2, room / tw), w = tw * s, ox = icon ? x + 104 + (room - w) / 2 : x + (512 - w) / 2, oy = y + 64 + 3 * s;
    if (mode === 1) { c.save(); c.strokeStyle = 'rgb(0,0,0)'; c.lineWidth = s * 1.15; neonText(c, t, ox, oy, s); c.strokeStyle = 'rgb(0,0,40)'; c.lineWidth = s * .6; neonText(c, t, ox, oy, s); c.restore(); } else glow(() => neonText(c, t, ox, oy, s), s * .62, x, y, 512, 128);
    if (icon) glow(() => neonIcon(c, icon, x + 18, y + 108, 8.8), 5.4, x, y, 512, 128); if (i % 3 === 1 && mode !== 1) glow(() => { c.strokeRect(x + 12, y + 12, 488, 104); }, 4, x, y, 512, 128);
  }
  for (let i = 0; i < 32; i++) {
    const x = i % 16 * 128, y = 768 + Math.floor(i / 16) * 512, t = V[i], mode = i % 4 === 2 ? 1 : i % 3 === 0 ? 2 : 0, n = t.length, top = i % 3 === 1 ? 92 : 12, H_ = 512 - top - 16, s = Math.min(H_ / (n * 7.5), 15), step = H_ / n; back(x, y, 128, 512, mode);
    const word = () => { [...t].forEach((k, j) => { const w = (W_OF[k] || 4.2) * s; neonText(c, k, x + 64 - w / 2, y + top + step * (j + .5) + 3 * s, s); }); };
    if (mode === 1) { c.strokeStyle = 'rgb(0,0,0)'; c.lineWidth = s * 1.1; word(); } else glow(word, s * .60, x, y, 128, 512); if (top > 20) glow(() => neonIcon(c, K[i % K.length], x + 26, y + 86, 7.6), 5, x, y, 128, 512); if (i % 2 === 0 && mode !== 1) glow(() => c.strokeRect(x + 9, y + 9, 110, 494), 4, x, y, 128, 512);
  }
  // bottom strip: 8 picture tiles for the big screens
  for (let i = 0; i < 8; i++) glow(() => neonIcon(c, K[i], i * 256 + 32, 1792 + 224, 19), 13, i * 256, 1792, 256, 256);
  const T = new THREE.CanvasTexture(cv); T.colorSpace = THREE.NoColorSpace; T.anisotropy = 8; T.generateMipmaps = true; T.minFilter = THREE.LinearMipmapLinearFilter; T.flipY = false; return T;
}
