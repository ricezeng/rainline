// Keyboard, gamepad and touch, boiled down to steer / gas / brake / handbrake plus named presses.
import { clamp, damp } from './util.js';
const MAP = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand' };
const PRESS = { KeyC: 'camera', KeyR: 'reset', KeyT: 'tour', KeyM: 'sound', KeyF: 'fps', KeyH: 'keys', KeyN: 'weather', KeyL: 'lights', KeyQ: 'quests', Escape: 'pause', KeyP: 'pause', Enter: 'enter', Digit1: 'cam0', Digit2: 'cam1', Digit3: 'cam2', Digit4: 'cam3' };
let padsOk = true; const pads = () => { if (!padsOk) return []; try { return [...(navigator.getGamepads?.() || [])]; } catch { padsOk = false; return []; } }; // some embedded pages forbid gamepads
export class Input {
  constructor(on) {
    this.k = {}; this.state = { steer: 0, gas: 0, brake: 0, hand: false, back: false }; this.on = on; this.touch = { steer: 0, gas: 0, brake: 0, hand: false, used: false }; this.pad = {};
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || e.code !== 'Escape' && e.target.closest?.('input')) return; /* typing a name or a code is not driving */ const a = MAP[e.code]; if (a) { this.k[e.code] = a; if (e.target === document.body || !e.target.closest?.('button,select,input')) e.preventDefault(); } if (e.code === 'KeyB') this.state.back = true; if (PRESS[e.code] && !e.repeat && !(e.code === 'Enter' && e.target.closest?.('button'))) on(PRESS[e.code], e); });
    addEventListener('keyup', e => { delete this.k[e.code]; if (e.code === 'KeyB') this.state.back = false; }); addEventListener('blur', () => { this.k = {}; this.state.back = false; });
  }
  update(dt) {
    const v = Object.values(this.k), h = n => v.includes(n), T = this.touch, s = this.state; let steer = (h('left') ? 1 : 0) - (h('right') ? 1 : 0), gas = h('gas') ? 1 : 0, brake = h('brake') ? 1 : 0, hand = h('hand'); const g = pads().find(p => p && p.connected && p.buttons.length > 7);
    if (g) { const b = i => g.buttons[i]?.value || 0, x = g.axes[0] || 0, dead = Math.abs(x) < .12 ? 0 : (x - Math.sign(x) * .12) / .88; if (dead) steer = -Math.sign(dead) * Math.pow(Math.abs(dead), 1.4); gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6)); hand ||= b(0) > .5 || b(5) > .5; for (const [i, n] of [[3, 'camera'], [9, 'pause'], [1, 'reset']]) { const d = b(i) > .5; if (d && !this.pad[i]) this.on(n); this.pad[i] = d; } }
    if (T.used) { if (T.steer) steer = T.steer; gas = Math.max(gas, T.gas); brake = Math.max(brake, T.brake); hand ||= T.hand; } s.steer = clamp(steer, -1, 1); s.gas = gas; s.brake = brake; s.hand = hand; return s;
  }
  bindTouch(root) { // a steering strip under the left thumb, pedals under the right
    const T = this.touch, strip = root.querySelector('#t-steer'), knob = strip.firstElementChild; let id = null; const move = e => { const r = strip.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), k = Math.sign(x) * Math.pow(Math.abs(x), 1.25); T.steer = -k; knob.style.transform = `translateX(${x * (r.width / 2 - 34)}px)`; };
    strip.addEventListener('pointerdown', e => { T.used = true; id = e.pointerId; strip.setPointerCapture(id); move(e); e.preventDefault(); }); strip.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); }); const up = e => { if (e.pointerId === id) { id = null; T.steer = 0; knob.style.transform = ''; } }; strip.addEventListener('pointerup', up); strip.addEventListener('pointercancel', up);
    for (const [q, k, v] of [['#t-gas', 'gas', 1], ['#t-brake', 'brake', 1], ['#t-hand', 'hand', true]]) { const b = root.querySelector(q), off = () => { T[k] = v === true ? false : 0; b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { T.used = true; b.setPointerCapture(e.pointerId); T[k] = v; b.classList.add('on'); e.preventDefault(); }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('contextmenu', e => e.preventDefault()); }
    root.querySelector('#t-cam').addEventListener('click', () => this.on('camera')); root.querySelector('#t-pause').addEventListener('click', () => this.on('pause'));
  }
}
