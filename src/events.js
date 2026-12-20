// Runs the quests and the river race: the lights that start them, the clock, what counts, and how it ended.
import { THREE, U, Build } from './gfx.js';
import { deck } from './city.js';
import { Nav } from './nav.js';
import { Course, glowMat } from './race.js';
import { Rivals, RIVALS } from './rivals.js';
import { Autopilot, makePath } from './autopilot.js';
import { QUESTS, LOW, rank } from './quests.js';
import { clock } from './hud.js';
import { clamp, store } from './util.js';

const NEAR = 5.6, STOPPED = 2.6, PRIZE = [2000, 1200, 700, 300], ORD = ['1st', '2nd', '3rd', '4th'], n0 = v => Math.round(v).toLocaleString('en-AU');
export const FIRST = 1000, STAR = 500, AGAIN = 250; // points: the first time through a quest, every extra star, and doing it once more
const left = t => t >= 9.95 ? `${Math.floor(Math.ceil(t) / 60)}:${String(Math.ceil(t) % 60).padStart(2, '0')}` : Math.max(0, t).toFixed(1);

// a beam of light inside a ring on the road: stop inside the ring
const lightShape = () => { const b = new Build(), n = 28, Z = [0, 0, 0], W = .34; for (let k = 0; k < n; k++) { const a = k / n * 6.28318, c = (k + 1) / n * 6.28318; b.quad([[Z, [Math.cos(a) * W, 0, Math.sin(a) * W]], [Z, [Math.cos(c) * W, 0, Math.sin(c) * W]], [Z, [Math.cos(c) * W, 1, Math.sin(c) * W]], [Z, [Math.cos(a) * W, 1, Math.sin(a) * W]]], [0, 0, 1], 0); } b.quad([[Z, [-1.15, 0, 1.15]], [Z, [1.15, 0, 1.15]], [Z, [1.15, 0, -1.15]], [Z, [-1.15, 0, -1.15]]], [0, 1, 0], 1); const g = b.geo(THREE.BufferGeometry), T = g.attributes.aMat.array, u = g.attributes.aU.array, O = g.attributes.aOff.array; for (let i = 0; i < T.length; i++) u.set(T[i] ? [O[i * 3], O[i * 3 + 2], 1] : [O[i * 3], O[i * 3 + 1], 0], i * 3); return g; };
const lightMat = (c, k = 1) => glowMat(c, { far: true, fs: `float a; if (vU.z < .5) { float e = abs(dot(normalize(vO.xz), normalize(vW.xz - uCam.xz))); a = pow(e, 2.6) * pow(1. - vU.y, 1.5) * (.50 + .75 * smoothstep(.70, 1., fract(vU.y * ${'9.'} - uTime * .7))); } else { float r = length(vU.xy); a = 2.6 * (1. - smoothstep(.015, .07, abs(r - .98))) + .9 * (1. - smoothstep(0., .05, abs(r - fract(uTime * .5)))) * (1. - r) + .10 * step(r, 1.); } a *= ${k.toFixed(2)} * smoothstep(3., 14., distance(vW, uCam));` });

export class Events {
  constructor(g) {
    this.g = g; const { city, scene } = g; this.nav = new Nav(city); this.rivals = new Rivals(g); this.now = null; this.wait = 0; this.armed = false;
    // the river race: over the long bridge, up the far bank, back over Falls bridge and home down the near bank
    const bank = far => city.nodes.filter(n => n.x > 262 === far && n.e.some(e => e.type === 'river') && n.z > -600 && n.z < 310).sort((a, b) => far ? b.z - a.z : a.z - b.z).map(n => [n.x, n.z]), loop = [...bank(true), ...bank(false)];
    this.river = new Course(scene, city, [[108, 300], bank(false).at(-1), ...loop, [267, 300]], { gap: 150 }); this.line = [[56, 300], bank(false).at(-1), ...loop, [480, 300], [770, 300]];
    const shape = lightShape(), mats = { todo: lightMat([1, .42, .05], 2.2), done: lightMat([.55, .75, 1], .35), race: lightMat([1, .08, .50], 1.6), goal: this.goalMat = lightMat([.1, .8, 1], 2) }; this.mats = mats;
    const light = (p, mat, h) => { const m = new THREE.Mesh(shape, mat), y = deck(p.x, p.z) ?? 0; m.position.set(p.x, y + .06, p.z); m.scale.set(4.6, h, 4.6); m.frustumCulled = false; m.layers.disableAll(); m.layers.enable(0); m.layers.enable(1); m.renderOrder = 17; m.visible = false; scene.add(m); return { ...p, y, m }; }, at = p => this.nav.spot(...p);
    this.starts = [...QUESTS.map(q => ({ ...light(at(q.at), mats.todo, 46), id: q.id, name: q.name, q })), { ...light(at([62, 300, Math.PI / 2]), mats.race, 46), id: 'race', name: 'River race' }]; this.goals = Object.fromEntries(QUESTS.map(q => [q.id, (q.stops || (q.trap ? [[...q.trap, Math.PI / 2]] : [])).map(p => light(q.trap ? { x: p[0], z: p[1], yaw: p[2] } : at(p), mats.goal, 150))]));
    for (const l of this.goals.flyer) l.m.scale.set(10, 150, 10); this.lights();
  }
  get racing() { return this.now?.kind === 'race'; } get held() { return this.racing && this.now.t < 0; } // held: on the grid, waiting for the start
  color(c) { this.river.color(c); this.goalMat.uniforms.uC.value.set(...c); }
  lights() { const free = !this.now && !this.hidden; for (const s of this.starts) { s.m.visible = free; if (s.q) s.m.material = this.g.save.stars(s.id) ? this.mats.done : this.mats.todo; } for (const [id, L] of Object.entries(this.goals)) L.forEach((l, i) => { l.m.visible = this.now?.id === id && !this.now.got?.[i]; }); if (!this.racing) this.river.show(); }

  hide(on) { this.hidden = on; this.lights(); } // no lights in the menu or the movie tour

  // ---------------------------------------------------------------- starting and leaving
  begin(now, title, brief) {
    const g = this.g; this.now = now; this.pilot = null; this.way = null; this.wayT = 0; g.race.free(false); g.G.tips = 0; g.race.arrows.visible = false; g.race.run.on = false; this.keys = !store.get('drove', 0); store.set('drove', 1); g.go('drive'); g.hud.toast(title, brief, 4200); g.sound.chime(); this.lights();
  }
  // here: the player stopped in the light, so the car stays where it is
  start(id, here = false) {
    if (id === 'race') return this.race(); if (id === 'lap') return this.lap(); const q = QUESTS.find(o => o.id === id), g = this.g, s = this.starts.find(o => o.id === id); if (!q) return; this.leave(true); if (!here) { g.drive.place(s.x, s.z, s.yaw); g.traffic.refill(s.x, s.z); g.people.refill(s.x, s.z); g.G.cut = true; }
    this.begin({ kind: 'quest', id, q, t: 0, moving: false, got: (q.stops || []).map(() => false), knocks: 0, lastKnock: -9, n: 0, pts: 0, speed: 0 }, q.name, q.brief);
  }
  async race() {
    const g = this.g, { drive, traffic } = g; this.leave(true); const yaw = Math.PI / 2, slot = (x, off) => ({ x, z: 300 - off, yaw }), now = { kind: 'race', t: -60, gate: 1, i: 0, at: 0, place: 4, said: 4 }; traffic.thin = .45; drive.place(87, 300 - 5.8, yaw); traffic.refill(drive.x, drive.z, 120); g.people.refill(drive.x, drive.z); g.G.cut = true;
    this.begin(now, 'River race', this.rivals.list.length ? 'Once round the river, over both bridges' : 'The rivals are on their way'); this.river.show(1, 2);
    try { await this.rivals.load(); } catch { if (this.now === now) { this.leave(); g.hud.toast('The rivals did not arrive', 'Check your connection and try again', 3600); } return; } if (this.now !== now) return; // left while the cars were still loading
    this.rivals.grid(this.line, { from: [108, 300], to: [267, 300], len: this.river.path.length * 3 }, [slot(91, 2.2), slot(97, 5.8), slot(101, 2.2)], Math.min(5, g.save.data.wins) * .04); now.t = -4.2; g.hud.toast('River race', 'Once round the river, over both bridges', 1500);
  }
  // the timed lap is part of driving freely: this only sets the car down a little before its gate
  lap() { const g = this.g, P = g.race.lane, q = P[P.length - 16]; this.leave(true); g.G.tips = 0; g.race.arrows.visible = false; g.race.stop(true); g.drive.place(q.x, q.z, q.yaw); g.traffic.refill(q.x, q.z); g.people.refill(q.x, q.z); store.set('drove', 1); g.go('drive'); g.hud.toast('Timed lap', g.race.ghost.best ? 'The clock starts at the gate. Your ghost is waiting' : 'The clock starts at the gate', 3000); g.sound.chime(); }
  // back to driving freely
  leave(quiet) { const g = this.g, was = this.now; this.now = null; this.pilot = null; this.armed = false; this.wait = 0; if (was) { this.rivals.clear(); g.traffic.thin = 1; g.race.free(true); if (!quiet) g.hud.tip(''); } this.lights(); }
  again() { const N = this.now; if (N) this.start(N.id || 'race'); } // also from the result: now stays until the player moves on
  // R: on the race course the car goes back onto the line, not just onto the nearest street
  reset() { const N = this.now; if (!this.racing || N.t < 0) return this.racing; const P = this.river.path, q = P[Math.min(N.i, P.length - 1, Math.floor(this.river.gates[N.gate].s / 3) - 4)], d = this.g.drive; d.place(q.x + Math.cos(q.yaw) * 1.9, q.z - Math.sin(q.yaw) * 1.9, q.yaw); return true; }

  // ---------------------------------------------------------------- what the rest of the game reports
  knock(v) { const N = this.now; if (N?.kind !== 'quest' || N.over || !N.q.fragile || v < 2.4 || N.t - N.lastKnock < 1.2) return; N.lastKnock = N.t; N.knocks++; const k = N.q.fragile - N.knocks; if (k <= 0) this.end(0, 'The tank broke'); else this.g.hud.toast('Careful', k === 1 ? 'One more knock breaks it' : `${k} more knocks break it`, 1500); }
  get shaving() { const N = this.now; return N?.kind === 'quest' && N.q.kind === 'passes' && !N.over; } pass() { if (!this.shaving) return ''; return `${++this.now.n} so far`; }
  bank(p) { const N = this.now; if (N?.kind === 'quest' && N.q.kind === 'slide') N.pts += p; }

  // ---------------------------------------------------------------- every frame. px, pz: where the car was a frame ago
  update(dt, px, pz) {
    const N = this.now, D = this.g.drive; if (!N) return this.roam(dt); if (N.over) { if (this.racing) this.rivals.update(dt, D, N.at, N.t += dt, true); return; }
    if (N.kind === 'race') return this.run(dt, px, pz); const q = N.q, { hud, sound } = this.g; this.guide(dt, q.stops || q.trap ? this.goals[q.id].filter((l, i) => !N.got[i]) : []); if (!N.moving) { N.shown = (N.shown || 0) + dt; if (D.speed < 1.2) return; N.moving = true; } const was = q.time - N.t; N.t += dt; const now = q.time - N.t; if (now < 10 && Math.ceil(now) !== Math.ceil(was)) sound.tick();
    if (q.kind === 'stops') {
      this.goals[q.id].forEach((l, i) => { if (N.got[i] || Math.hypot(D.x - l.x, D.z - l.z) > NEAR || D.speed > STOPPED) return; N.got[i] = true; N.n++; sound.gate(N.n); this.wayT = 0; this.lights(); const k = N.got.length - N.n; if (k) hud.toast('Delivered', `${k} to go`, 1500); }); if (N.n === N.got.length) return this.end(q.fragile ? N.knocks : N.t);
    } else if (q.kind === 'speed') {
      const x = q.trap[0]; if ((px - x) * (D.x - x) <= 0 && px !== D.x && Math.abs(D.z - q.trap[1]) < 12) { const v = Math.floor(D.speed * 3.6); if (v >= q.goal[0]) return this.end(v); hud.toast(`${v} km/h`, `${q.goal[0] - v} too slow. Turn round and try again`, 2400); sound.lose(); }
    } else if (q.kind === 'slide') N.n = N.pts + (this.g.race.run.on ? this.g.race.run.pts : 0);
    if (N.t >= q.time || (q.kind === 'passes' || q.kind === 'slide' && !this.g.race.run.on) && N.n >= q.goal[2]) return this.end(N.n, LOW(q) || q.kind === 'speed' ? 'Out of time' : '');
  }
  // the line on the map to the closest place that is left
  guide(dt, to) { this.wayT -= dt; if (this.wayT > 0 || !to.length) return; this.wayT = .5; const D = this.g.drive; let b = null; for (const l of to) { const r = this.nav.route(D.x, D.z, l.x, l.z, D.yaw); if (!b || r.len < b.len) b = r; } this.way = b; }
  run(dt, px, pz) {
    const N = this.now, { drive: D, hud, sound } = this.g, C = this.river, P = C.path, was = N.t; N.t += dt; if (N.t < -5) { if (this.rivals.on) this.rivals.update(dt, D, 0, 0); return; }
    for (const k of [3, 2, 1]) if (was < -k && N.t >= -k) { hud.toast(String(k), '', 750); sound.beep(); } if (was < 0 && N.t >= 0) { hud.toast('Go', '', 900); sound.beep(true); this.rivals.go(); }
    let bd = 1e9, b = N.i; for (let i = Math.max(0, N.i - 5); i < Math.min(P.length, N.i + 34); i++) { const d = (P[i].x - D.x) ** 2 + (P[i].z - D.z) ** 2; if (d < bd) { bd = d; b = i; } } N.i = b; const g = C.gates[N.gate]; N.at = Math.min(b * 3, g.s); N.missed = b * 3 > g.s + 24; N.off = Math.sqrt(bd);
    this.rivals.update(dt, D, N.at, N.t, N.at > P.length * 3 - 320); const ahead = this.rivals.list.filter(r => r.done || r.s > N.at).length; N.place = ahead + 1; if (N.t < 0) return;
    if (C.through(g, px, pz, D) || N.gate < C.n && b * 3 > g.s + 6 && N.off < g.w + 4) { /* squeezing past the post still counts, leaving the road does not */ if (N.gate === C.n) { N.place = this.rivals.list.filter(r => r.done).length + 1; return this.end(N.t); } N.gate++; C.show(N.gate, N.gate + 1); sound.gate(N.gate); }
    if (N.place !== N.said && N.t > 3) { N.hold = (N.hold || 0) + dt; if (N.hold > .8) { hud.toast(ORD[N.place - 1], N.place < N.said ? 'You gained a place' : 'You lost a place', 1100); N.said = N.place; N.hold = 0; } } else N.hold = 0;
    const first = this.rivals.list.filter(r => r.done).map(r => r.time).sort((a, b) => a - b)[0]; if (first && N.t > first + 70) this.end(0, 'The others have gone home');
  }
  // driving freely: stop in a light to start what it stands for
  roam(dt) {
    const D = this.g.drive; let b = null, bd = 1e9; for (const s of this.starts) { const d = Math.hypot(D.x - s.x, D.z - s.z); s.m.visible = d < 620; if (d < bd) { bd = d; b = s; } } this.close = bd < 46 ? b : null;
    if (!this.armed) { if (bd > 16 || D.speed > 7) this.armed = true; return; } if (bd < NEAR && D.speed < STOPPED && D.air <= 0) { this.wait += dt; if (this.wait > .35) { this.wait = 0; this.start(b.id, b.id !== 'race'); } } else this.wait = 0;
  }

  // ---------------------------------------------------------------- the end. value: seconds, points, km/h, cars or knocks
  end(value, fail = '') {
    const N = this.now, { save, sound, hud, G } = this.g; if (!N || N.over) return; N.over = true; hud.tip(''); hud.hush(); const had = save.points, out = { id: N.id || 'race', value, fail };
    if (N.kind === 'race') {
      const ok = !fail, place = ok ? N.place : 4; out.place = place; out.time = ok ? N.t : 0; out.pay = ok ? PRIZE[place - 1] : 0; out.gold = ok && save.raced(place === 1); if (!ok) save.raced(false); out.record = ok && save.record('race', N.t, G.pick); out.table = [...this.rivals.list.map(r => ({ name: r.name, car: r.car, t: this.rivals.eta(r, N.t) })), { me: true, name: save.data.name || 'You', car: G.pick, t: ok ? N.t : Infinity }]; if (ok) out.table.forEach(r => { if (!r.me && this.rivals.list.find(o => o.name === r.name).done === false) r.t = Math.max(r.t, N.t + .05); }); out.table.sort((a, b) => a.t - b.t); out.good = ok && place < 4; if (ok) save.earn(out.pay);
    } else {
      const q = N.q, stars = fail ? 0 : rank(q, value); out.q = q; out.stars = stars; out.good = stars > 0; if (!stars && !fail) out.fail = 'Not quite'; const f = save.finish(q.id, stars); out.first = f.first; out.pay = stars ? f.first ? FIRST + STAR * (stars - 1) : AGAIN + STAR * f.more : 0; if (out.pay) save.earn(out.pay);
    }
    const R = this.g.race.run; if (R.on && R.pts > 60) { save.earn(R.pts); save.record('slide', Math.round(R.pts), G.pick); R.best = save.best('slide'); } out.had = had; if (out.good) sound.win(); else sound.lose(); this.lights(); this.river.show(); this.way = null; this.g.go('done'); this.g.result(out);
  }
  // while the result is on screen the car rolls to a stop along the street
  coast(dt) { const D = this.g.drive; if (!this.pilot) this.pilot = new Autopilot(makePath(this.nav.ahead(D.x, D.z, D.yaw), clamp(Math.abs(this.nav.on(D.x, D.z, D.yaw).d), 1.9, 6)), { pace: .5 }).seek(D.x, D.z); const a = this.pilot.drive(D, dt); return D.speed > 1.4 ? { steer: D.speed > 3 ? a.steer : 0, gas: 0, brake: .75, hand: false } : { steer: 0, gas: 0, brake: 0, hand: true }; }

  // ---------------------------------------------------------------- for the screen
  hud() {
    const N = this.now; if (!N || N.over) return null; if (N.kind === 'race') return N.t < 0 ? { big: 'Get ready', small: ['three rivals', `${this.river.n} gates`] } : { big: ORD[N.place - 1], small: [clock(Math.max(0, N.t)), `gate ${N.gate} of ${this.river.n}`] };
    const q = N.q, k = q.kind === 'slide' || q.kind === 'passes' ? N.n : 0, next = q.goal.findIndex(g => k < g), goal = q.goal[next < 0 ? 2 : next], stars = '★'.repeat(next < 0 ? 3 : next); const far = this.way ? [this.way.len > 950 ? (this.way.len / 1000).toFixed(1) + ' km' : Math.round(this.way.len / 10) * 10 + ' m'] : [], k3 = q.fragile - N.knocks;
    const what = q.kind === 'slide' || q.kind === 'passes' ? [`${n0(N.n)} of ${n0(goal)}`, ...stars ? [stars] : []] : q.kind === 'speed' ? [`${q.goal[0]} km/h or more`, ...far] : q.fragile ? [`${k3} knock${k3 > 1 ? 's' : ''} left`, ...far] : [...N.got.length > 1 ? [`${N.got.length - N.n} to go`] : [], ...far]; return { big: left(q.time - N.t), small: [q.name, ...what], hot: q.time - N.t < 10 };
  }
  tip(touch) {
    const N = this.now, K = k => `<kbd>${k}</kbd>`; if (!N) return this.close && this.armed && this.g.drive.speed < 30 ? `Stop in the light: <b>${this.close.name}</b>` : ''; if (N.over) return ''; const early = N.kind === 'race' ? N.t < 5 : N.moving ? N.t < 6 : true;
    if (this.keys && early) return touch ? 'Slide your left thumb to steer. <b>Go</b> and <b>Brake</b> are on the right.' : `${K('W')}${K('A')}${K('S')}${K('D')} or arrow keys to drive &nbsp; ${K('Space')} handbrake`; if (N.kind === 'race') return N.t > 0 && (N.missed || N.off > 22) ? `${touch ? 'Open the menu and choose Back on the road' : K('R') + ' puts you back on the course'}` : ''; return early ? N.q.tip : '';
  }
  marks(hex) { const N = this.now; if (!N) return this.starts.filter(s => !s.q || !this.g.save.stars(s.id)).map(s => ({ x: s.x, z: s.z, col: s.q ? '#ffb340' : '#ff4fa0', loose: true })); if (N.kind === 'race') return [...this.rivals.on ? this.rivals.list.filter(r => !r.gone).map(r => ({ x: r.x, z: r.z, col: '#ff4fa0', loose: true })) : [], { ...this.river.gates[Math.min(N.gate, this.river.n)], col: hex }]; return this.goals[N.id].filter((l, i) => !N.got[i]).map(l => ({ x: l.x, z: l.z, col: hex })); }
  get path() { return this.racing ? this.river.path : this.way?.pts; }
}
export { RIVALS, QUESTS };
