// Small helpers shared by everything.
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapPi = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
export function rng(s) {
  return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const store = {
  get(k, d) { try { const v = localStorage.getItem('rainline.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('rainline.' + k, JSON.stringify(v)); } catch { /* private window: just don't remember */ } },
  get ok() { try { localStorage.setItem('rainline.try', '1'); localStorage.removeItem('rainline.try'); return true; } catch { return false; } }, // false when the browser refuses to keep anything
};
// The neon colours. Index order matches neon() in the shaders.
export const NEON = [[.10, .80, 1], [1, .10, .55], [1, .50, .08], [1, .035, .10], [.48, .18, 1], [.12, 1, .46], [.78, .90, 1], [1, .34, .58]];
