// Rain, fog, sky colour and lightning. Values glide from one kind of weather to another.
import { U } from './gfx.js';
import { clamp, damp, lerp, rng, smooth } from './util.js';
export const WEATHERS = { changing: { name: 'Changing', note: 'light to heavy and back' }, drizzle: { name: 'Drizzle', rain: .26 }, downpour: { name: 'Downpour', rain: .84 }, storm: { name: 'Storm', rain: 1, bolts: 1 }, after: { name: 'Just stopped', rain: 0 } };
const SKY = [[.034, .026, .048], [.016, .021, .038], [.017, .031, .046]], FOGC = [[.018, .011, .026], [.007, .010, .020], [.008, .016, .026]], mix3 = (A, t) => { const i = t < 1 ? 0 : 1, k = t - i; return A[i].map((v, j) => lerp(v, A[i + 1][j], clamp(k))); };

export class Weather {
  constructor(sky) { this.sky = sky; this.mode = 'changing'; this.t = 0; this.rain = .3; this.wet = 1; this.R = rng(8); this.next = 6; this.bolt = 9; this.dens = 1; this.clock = 20; }
  set(m, now) { this.mode = m; this.t = 0; if (now) { this.rain = this.target(); this.wet = 1; } }
  target() { if (this.mode !== 'changing') return WEATHERS[this.mode].rain; const t = this.t % 170; return t < 28 ? lerp(.22, .34, t / 28) : t < 56 ? lerp(.34, .92, smooth(28, 56, t)) : t < 92 ? .92 : lerp(.92, .22, smooth(92, 150, t)); }
  update(dt, x, z, district) {
    this.t += dt; this.clock += dt; this.rain = damp(this.rain, this.target(), .55, dt); const r = this.rain; this.wet = damp(this.wet, r > .05 ? 1 : .80, r > .05 ? .5 : .02, dt); U.uRain.value = r < .015 ? 0 : r; U.uWet.value = this.wet;
    const cyc = this.clock % 480, d = cyc < 240 ? cyc / 120 : 4 - cyc / 120; U.uDusk.value = clamp(d, 0, 2); const S = mix3(SKY, clamp(d, 0, 2)), F = mix3(FOGC, clamp(d, 0, 2)); // dusk, night, blue hour, and back
    this.dens = damp(this.dens, [1, .86, 1.5][district] ?? 1, .5, dt); U.uFog.value.set((.0040 + .0046 * r) * this.dens, .019 - .007 * r, 1.55, .0010 + .0012 * r); U.uSky.value.set(...S); U.uFogC.value.set(...F); this.sky.material.uniforms.uCloud.value = lerp(.42, 1, clamp(r * 1.5));
    let f = 0; if (WEATHERS[this.mode].bolts || this.mode === 'changing' && r > .88) { this.next -= dt; if (this.next < 0) { this.next = 6 + this.R() * 11; this.bolt = 0; this.far = .4 + this.R() * 2.6; this.power = .45 + .55 * this.R(); this.onBolt?.(this.far, this.power); } } if (this.bolt < .9) { this.bolt += dt; const b = this.bolt; f = (Math.exp(-b * 26) + .75 * Math.exp(-Math.abs(b - .13) * 34) + .45 * Math.exp(-Math.abs(b - .29) * 20)) * this.power * smooth(.9, .5, b); } U.uFlash.value = f * 1.15;
  }
}
