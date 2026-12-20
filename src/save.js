// What a player keeps: points earned, cars unlocked, quests done, races won and their own best runs.
// It lives in this browser only. There is no server, so a save code holds the same things as text that can be carried to another device.
import { store } from './util.js';

// The order of these two lists is part of every save code: add new ones at the end, never in the middle.
export const CARS = ['riptide', 'moth', 'anvil', 'static'], QUEST_IDS = ['mail', 'noodles', 'shave', 'glass', 'flyer', 'sideways'];
export const PRICE = { riptide: 0, moth: 3000, anvil: 6000, static: 12000 }; // points
// low: a smaller number is better. min and max: anything outside is not a real result and is ignored.
export const BOARDS = { lap: { name: 'Timed lap', low: true, min: 58, max: 3600 }, race: { name: 'River race', low: true, min: 32, max: 3600 }, slide: { name: 'Best slide', low: false, min: 1, max: 9999999 } };
const KEEP = 3, FRIENDS = 4, MAX = 99999999; // own runs and friends' runs kept on each board, and the most points that count

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi, whole = v => num(v, 0, MAX) ? Math.floor(v) : 0, round = v => Math.round(v * 1000) / 1000;
const better = (id, a, b) => BOARDS[id].low ? a < b : a > b, order = (id, list) => list.sort((a, b) => BOARDS[id].low ? a[0] - b[0] : b[0] - a[0]);
const cost = cars => cars.reduce((s, n) => s + PRICE[n], 0), real = (id, r) => Array.isArray(r) && num(r[0], BOARDS[id].min, BOARDS[id].max) && !!CARS[r[1]];
const each = f => Object.fromEntries(Object.keys(BOARDS).map(id => [id, f(id)]));
// names come from a text box or from someone else's link: letters, numbers and a little punctuation, 12 at most
export const cleanName = s => [...String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 12).join('').trim();

// turn anything at all into a proper save, dropping whatever makes no sense
function tidy(d) {
  d = d && typeof d === 'object' ? d : {}; const list = (v, id, n) => order(id, (Array.isArray(v?.[id]) ? v[id] : []).filter(r => real(id, r))).slice(0, n), cars = CARS.filter(n => !PRICE[n] || Array.isArray(d.cars) && d.cars.includes(n));
  const friends = each(id => { const seen = new Set(); return list(d.friends, id, 99).map(r => [round(r[0]), r[1], cleanName(r[2])]).filter(r => r[2] && !seen.has(r[2]) && seen.add(r[2])).slice(0, FRIENDS); });
  return { name: cleanName(d.name), earned: Math.max(whole(d.earned), cost(cars)), cars, quests: Object.fromEntries(QUEST_IDS.map(q => [q, Math.min(3, whole(d.quests?.[q]))])), wins: whole(d.wins), races: Math.max(whole(d.races), whole(d.wins)), mine: each(id => list(d.mine, id, KEEP).map(r => [round(r[0]), r[1]])), friends };
}

const sum = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }; // spots a code that was cut short or mistyped
const pack = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unpack = s => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

export class Save {
  constructor() {
    const old = store.get('save', null); this.data = tidy(old); if (old) return;
    // the first version of the game had no unlocking: keep those points and records, and leave the player the car they were using
    const pts = whole(store.get('points', 0)), car = store.get('car', null), lap = store.get('lap', 0), slide = store.get('slide', 0), k = Math.max(0, CARS.indexOf(car));
    if (!pts && !lap && !slide && !k) return; const cars = CARS.filter((n, i) => !PRICE[n] || i === k); this.data = tidy({ cars, earned: pts + cost(cars), mine: { lap: lap ? [[lap, k]] : [], slide: slide ? [[slide, k]] : [] } }); this.write();
  }
  write() { store.set('save', this.data); this.onChange?.(); }
  // The game can be open in two tabs, for example after tapping a friend's link. Each one takes over what the other saves, so neither undoes it.
  sync() { const d = store.get('save', null); if (!d) return; this.data = tidy(d); this.onChange?.(); }

  // ---- points and cars. What has been spent is worked out from the cars, so it can never drift apart from them.
  get points() { return Math.max(0, this.data.earned - cost(this.data.cars)); }
  earn(n) { this.data.earned = Math.min(MAX, this.data.earned + whole(Math.round(n))); this.write(); }
  owns(car) { return this.data.cars.includes(car); }
  short(car) { return Math.max(0, PRICE[car] - this.points); } // points still missing
  buy(car) { if (this.owns(car) || this.short(car)) return false; this.data.cars = CARS.filter(n => n === car || this.owns(n)); this.write(); return true; }

  // ---- quests and races
  stars(q) { return this.data.quests[q] || 0; }
  get done() { return QUEST_IDS.filter(q => this.stars(q)).length; }
  finish(q, stars) { const had = this.stars(q); if (stars > had) { this.data.quests[q] = stars; this.write(); } return { first: !had && stars > 0, more: Math.max(0, stars - had) }; }
  raced(won) { const first = won && !this.data.wins; this.data.races++; if (won) this.data.wins++; this.write(); return first; }

  // ---- the records board: the player's own runs, friends' runs that came by link, and the game's own drivers
  best(id) { return this.data.mine[id][0]?.[0] || 0; }
  record(id, v, car) { const r = [round(v), CARS.indexOf(car)], had = this.best(id); if (!real(id, r)) return false; this.data.mine[id] = order(id, [...this.data.mine[id], r]).slice(0, KEEP); this.write(); return !had || better(id, r[0], had); }
  board(id, rivals = []) { return order(id, [...this.data.mine[id].map(r => [...r, this.data.name || 'You', 'me']), ...this.data.friends[id].map(r => [...r, 'friend']), ...rivals.filter(r => real(id, [r[id], CARS.indexOf(r.car)])).map(r => [r[id], CARS.indexOf(r.car), r.name, 'rival'])]).map(([v, c, name, who]) => ({ v, car: CARS[c], name, who })); }
  // the closest result still ahead of the player's best: something to aim for
  next(id, rivals) { const mine = this.best(id), up = this.board(id, rivals).filter(r => r.who !== 'me' && (!mine || better(id, r.v, mine))); return up[up.length - 1] || null; }

  // ---- save codes
  code() { const d = this.data, s = JSON.stringify([1, d.name, d.earned, d.cars.reduce((m, n) => m | 1 << CARS.indexOf(n), 0), QUEST_IDS.map(q => d.quests[q]).join(''), d.wins, d.races, d.mine.lap, d.mine.race, d.mine.slide]), p = pack(s); return `RL${p}.${sum(p)}`; }
  // reads a code, or a whole link with a code in it. Returns the save inside, or null if it is damaged.
  static read(text) {
    const m = /RL([\w-]+)\.([0-9a-z]+)/.exec(String(text)); if (!m || sum(m[1]) !== m[2]) return null;
    try { const [v, name, earned, mask, quests, wins, races, lap, race, slide] = JSON.parse(unpack(m[1])); return v === 1 ? tidy({ name, earned, cars: CARS.filter((n, i) => mask >> i & 1), quests: Object.fromEntries(QUEST_IDS.map((q, i) => [q, +String(quests)[i] || 0])), wins, races, mine: { lap, race, slide } }) : null; } catch { return null; }
  }
  // Loading never takes anything away: the result is the best of what was here and what came in.
  merge(d) {
    const a = this.data, cars = CARS.filter(n => a.cars.includes(n) || d.cars.includes(n)), same = r => r.join(); this.data = tidy({ name: a.name || d.name, earned: Math.max(a.earned, d.earned), cars, quests: Object.fromEntries(QUEST_IDS.map(q => [q, Math.max(a.quests[q], d.quests[q])])), wins: Math.max(a.wins, d.wins), races: Math.max(a.races, d.races), friends: a.friends, mine: each(id => [...a.mine[id], ...d.mine[id].filter(r => !a.mine[id].some(q => same(q) === same(r)))]) }); this.write();
  }
  wipe() { this.data = tidy(null); this.write(); }

  // ---- a challenge: one result in a short link. Anyone could write one by hand, so it is only ever a friendly target.
  dare(id) { const r = this.data.mine[id][0]; return r ? `${id}.${BOARDS[id].low ? Math.round(r[0] * 100) : Math.round(r[0])}.${r[1]}.${encodeURIComponent(this.data.name || 'A friend')}` : ''; }
  accept(text) {
    const [id, n, c, ...rest] = String(text).split('.'); if (!Object.hasOwn(BOARDS, id)) return null; let name = ''; try { name = cleanName(decodeURIComponent(rest.join('.'))); } catch { return null; }
    const r = [BOARDS[id].low ? +n / 100 : +n, +c, name]; if (!name || !/^\d+$/.test(n) || !real(id, r)) return null; const F = this.data.friends; F[id] = order(id, [...F[id].filter(q => q[2] !== name || better(id, q[0], r[0])), r].filter((q, i, all) => all.findIndex(o => o[2] === q[2]) === i)).slice(0, FRIENDS); this.write(); return { id, v: r[0], name, car: CARS[r[1]] };
  }
}
