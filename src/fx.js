// Things that move in the air and on the road: rain, spray, tyre smoke, skid marks, sparks, glows, and lamp posts that fall.
import { THREE, U, STRIDE, Build, Pool, material, VS_INST } from './gfx.js';
import { haloMat, propMat } from './mats.js';
import { PROPS } from './pieces.js';
import { clamp, rng } from './util.js';

const R = rng(1234), unit = (m, x0 = -1, y0 = -1) => { const b = new Build(), k = [[x0, y0], [1, y0], [1, 1], [x0, 1]].map(([x, y]) => b.vert([0, 0, 0], [x, y, 0], [0, 0, 1], [0, 0, 0], m || 0)); b.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); return b.geo(); };
const add = (scene, g, m, order, layers) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.matrixAutoUpdate = false; x.renderOrder = order; x.layers.disableAll(); layers.forEach(l => x.layers.enable(l)); scene.add(x); return x; };

class Dyn { // instances rewritten every frame
  constructor(scene, geo, mat, cap, order, layers) { this.cap = cap; this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC'].forEach((k, i) => geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); this.geo = geo; this.n = 0; this.mesh = add(scene, geo, mat, order, layers); }
  put(...v) { if (this.n >= this.cap) return; this.buf.array.set(v, this.n++ * STRIDE); }
  send() { const n = this.n; this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * STRIDE); this.buf.needsUpdate = true; } this.n = 0; }
}

export class Fx {
  constructor(scene, world, Q) {
    this.scene = scene; this.world = world; this.halo = new Dyn(scene, unit(), haloMat(), 420, 22, [0, 1]); this.halos = { add: (x, y, z, s, c, a) => this.halo.put(x, y, z, s, 0, 0, 0, 0, c[0], c[1], c[2], a) };
    // ---- rain
    const n = this.rainN = Q.rain, g = unit(0, -1, 0), r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = R(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(r, 4)); this.rainU = { uFall: { value: new THREE.Vector3() }, uRV: { value: new THREE.Vector3(0, -9, 0) }, uIn: { value: 0 }, uMid: { value: new THREE.Vector3() } };
    this.rain = add(scene, g, material({ add: true, transparent: true, uniforms: this.rainU, vs: /* glsl */`
attribute vec3 aOff; attribute vec4 aR; uniform vec3 uFall, uRV, uMid; uniform float uIn; varying vec3 vC; varying vec2 vU;
void main() {
  const vec3 B = vec3(34., 17., 34.); vec3 fall = uFall * (.85 + .3 * aR.w), p = mod(aR.xyz * B + fall - uMid + B * .5, B) - B * .5 + uMid; vec3 v = uRV; float sp = length(v); vec3 dir = v / sp, q = p - dir * aOff.y * clamp(sp * .021, .16, 1.5);
  float d = distance(p, uCam); vec4 a = viewMatrix * vec4(p, 1.), b = viewMatrix * vec4(p - dir, 1.); vec2 s = normalize((a.xy / -a.z - b.xy / -b.z) + 1e-6); vec4 e = viewMatrix * vec4(q, 1.); e.xy += vec2(-s.y, s.x) * aOff.x * (.0034 + d * .00055);
  vec3 l = normalize(uHL0 - p); float k = smoothstep(.5, 2.2, d) * smoothstep(18., 10., d) * step(.02, p.y); vC = (cityLight(p, vec3(0.), 2.5) * .60 + uSky * 1.1 + headlight(p, l) * .42 + uFlash * .4) * k * uFx; vU = aOff.xy;
  if (uIn > .5) { vec3 c = p - uCar.xyz; vec2 m = vec2(c.x * uCarS.w - c.z * uCarS.z, c.x * uCarS.z + c.z * uCarS.w); if (abs(m.x) < .8 && m.y > -2. && m.y < 1.2 && c.y < 1.35) vC *= 0.; }
  gl_Position = projectionMatrix * e; if (k <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`, fs: `varying vec3 vC; varying vec2 vU; void main() { gl_FragColor = vec4(vC * (1. - abs(vU.x)) * (1. - vU.y * .8) * .85, 0.); }` }), 25, [0]);
    // ---- smoke and spray
    this.puffs = []; this.puff = new Dyn(scene, unit(), material({ transparent: true, premul: true, vs: VS_INST + /* glsl */`
varying vec2 vU; varying vec3 vC, vW; varying vec3 vS;
void main() { float c = cos(iB.x), s = sin(iB.x); vec2 q = vec2(aOff.x * c - aOff.y * s, aOff.x * s + aOff.y * c); vec4 v = viewMatrix * vec4(iA.xyz, 1.); v.xy += q * iA.w; vU = aOff.xy; vS = vec3(iB.y, iB.z, iA.y - iB.w + (viewMatrix[1][0] * q.x + viewMatrix[1][1] * q.y) * iA.w); vW = iA.xyz; // vS.z: height of this corner above the road
  vC = (cityLight(iA.xyz, vec3(0.), 2.5) * .85 + uSky * 1.6 + uFlash * .5) * iC.rgb; vec2 d = iA.xz - uCar.xz; float back = -(d.x * uCarS.z + d.y * uCarS.w) - uCarS.y; vC += uTail.rgb * .85 * exp(-max(back, 0.) * .5) * step(-.6, back) * exp(-dot(d, d) * .02); vC += headlight(iA.xyz, normalize(uHL0 - iA.xyz)) * .16; gl_Position = projectionMatrix * v; }`, fs: /* glsl */`
varying vec2 vU; varying vec3 vC, vW; varying vec3 vS;
void main() { float r = length(vU); if (r > 1.) discard; float n = vn(vU * 1.7 + vS.y * 31.) * .65 + vn(vU * 4.1 + vS.y * 57. + uTime * .3) * .35; float a = smoothstep(1., .15, r + (n - .5) * .75) * vS.x * smoothstep(0., .6, vS.z); vec4 f = fogAt(vW); gl_FragColor = vec4((vC * f.a) * a, a * .85); }` }), 340, 24, [0]);
    // ---- sparks: short bright lines
    this.sparks = []; this.spark = new Dyn(scene, unit(0, -1, 0), material({ add: true, transparent: true, vs: VS_INST + `varying vec3 vC; varying vec2 vU; void main() { vec3 p = iA.xyz + iB.xyz * aOff.y; vec4 a = viewMatrix * vec4(iA.xyz, 1.), b = viewMatrix * vec4(iA.xyz + iB.xyz, 1.), v = viewMatrix * vec4(p, 1.); vec2 s = normalize(a.xy - b.xy + 1e-5); v.xy += vec2(-s.y, s.x) * aOff.x * iA.w; vC = iC.rgb * iC.w; vU = aOff.xy; gl_Position = projectionMatrix * v; }`, fs: `varying vec3 vC; varying vec2 vU; void main() { gl_FragColor = vec4(vC * (1. - abs(vU.x)), 0.); }` }), 220, 23, [0, 1]);
    // ---- skid marks: a ring of flat strips
    const S = this.SK = 900, sg = new THREE.BufferGeometry(); this.sp = new THREE.BufferAttribute(new Float32Array(S * 12), 3); this.sa = new THREE.BufferAttribute(new Float32Array(S * 8), 2); this.sp.setUsage(THREE.DynamicDrawUsage); this.sa.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('position', this.sp); sg.setAttribute('aA', this.sa); const ix = new Uint16Array(S * 6); for (let i = 0; i < S; i++) ix.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6); sg.setIndex(new THREE.BufferAttribute(ix, 1));
    add(scene, sg, material({ transparent: true, premul: true, offset: -4, side: THREE.DoubleSide, vs: `attribute vec2 aA; varying float vA; varying vec3 vW; void main() { vW = position; vA = aA.x * smoothstep(55., 30., uTime - aA.y); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, fs: `varying float vA; varying vec3 vW; void main() { float a = vA * (.6 + .4 * vn(vW.xz * 9.)) * .62; if (a < .01) discard; gl_FragColor = vec4(fog(vec3(.002), vW) * a, a); }` }), 11, [0]); this.sk = 0; this.last = [null, null, null, null]; this.falling = [];
  }
  smoke(x, y, z, vx, vy, vz, size, grow, life, alpha, col) { if (this.puffs.length >= 340) this.puffs.shift(); this.puffs.push({ x, y, z, vx, vy, vz, size, grow, life, t: 0, alpha, col, rot: R() * 6.28, seed: R(), road: y - .17 }); }
  burst(x, y, z, nx, nz, v, n = 16) { for (let i = 0; i < n; i++) { if (this.sparks.length > 210) break; const a = Math.atan2(nz, nx) + (R() - .5) * 2.4, s = (1.5 + R() * 5) * (.5 + v * .07); this.sparks.push({ x, y, z, vx: Math.cos(a) * s, vy: 1 + R() * 4, vz: Math.sin(a) * s, life: .25 + R() * .55, t: 0 }); } }
  mark(k, x, y, z, yaw, w, a) {
    const L = this.last[k]; if (a < .06) { this.last[k] = null; return; } const rx = Math.cos(yaw) * w, rz = -Math.sin(yaw) * w, now = { l: [x + rx, y, z + rz], r: [x - rx, y, z - rz], x, z, a }; if (!L) { this.last[k] = now; return; } const d = Math.hypot(x - L.x, z - L.z); if (d < .30) return; if (d > 3.5) { this.last[k] = now; return; }
    const i = this.sk++ % this.SK; this.sp.array.set([...L.l, ...L.r, ...now.r, ...now.l], i * 12); const t = U.uTime.value; this.sa.array.set([L.a, t, L.a, t, a, t, a, t], i * 8); this.sp.needsUpdate = this.sa.needsUpdate = true; this.last[k] = now;
  }
  // a lamp post or traffic light knocked over by the player
  fell(p, nx, nz, v) {
    const P = this.world.P, kind = p.ref.lamp === undefined ? 'signal' : 'lamp', i = p.ref[kind], row = P[kind].list[i]; for (const k of kind === 'lamp' ? ['lamp', 'cone', 'halo'] : ['signal']) { const q = P[k].list[i]; P[k].all.fill(0, q.slot * STRIDE + 4, q.slot * STRIDE + 12); P[k].all[q.slot * STRIDE + 1] = -50; } if (kind === 'lamp') this.world.unlight(p.ref.light); this.world.refresh();
    const pool = new Pool('fallen', PROPS[kind]().geo(), this.fellMat ||= propMat(), { layers: [0, 1] }); pool.add(0, 0, 0, row[3], row[4], row[5], row[6], 0, row[8], row[9], row[10], kind === 'lamp' ? 0 : row[11]); pool.seal(() => 0); pool.show([0], [0]); pool.mesh.position.set(row[0], row[1], row[2]); this.scene.add(pool.mesh); this.falling.push({ m: pool.mesh, ax: new THREE.Vector3(-nz, 0, nx).normalize(), a: .05, w: .6 + v * .05, t: 0, x: row[0], z: row[2], nx, nz });
  }
  update(dt, st) { // st: { cam, camV, drive, view, inside, people, t }
    const { drive: D, cam } = st, rain = U.uRain.value, u = this.rainU, wind = Math.sin(st.t * .13) * 1.2; if (dt > 0) { const fall = 10.5; u.uFall.value.x = (u.uFall.value.x + wind * dt) % 3400; u.uFall.value.y = (u.uFall.value.y - fall * dt) % 1700; u.uRV.value.set(wind - st.camV.x, -fall - st.camV.y, -st.camV.z); }
    const f = new THREE.Vector3(); cam.getWorldDirection(f); u.uMid.value.copy(cam.position).addScaledVector(f, 11); u.uIn.value = st.inside ? 1 : 0; this.rain.geometry.instanceCount = Math.round(this.rainN * clamp(rain * 1.05)); this.rain.visible = rain > .02 && U.uFx.value > .5;
    if (D && dt > 0 && D.air <= 0) {
      const sy = Math.sin(D.yaw), cy = Math.cos(D.yaw), wet = U.uWet.value, sp = D.speed, road = D.y + .022, hub = (z, x) => [D.x + sy * z + cy * x, D.z + cy * z - sy * x]; const h = this.world.city.height;
      [[-D.L / 2, D.hw - .16, D.skidR], [-D.L / 2, -D.hw + .16, D.skidR], [D.L / 2, D.hw - .16, D.skidF], [D.L / 2, -D.hw + .16, D.skidF]].forEach(([z, x, s], k) => {
        const [px, pz] = hub(z, x); this.mark(k, px, road + h(px, pz) * (D.y > .05 ? 0 : 1), pz, D.yaw, k < 2 ? .135 : .115, clamp(s * 1.1)); if (k > 1 && s < .5) return;
        if (s > .22 && R() < s * dt * (k < 2 ? 75 : 26)) this.smoke(px + (R() - .5) * .3, road + .16, pz + (R() - .5) * .3, D.vx * .16 + (R() - .5) * 1.6, .5 + R() * .9, D.vz * .16 + (R() - .5) * 1.6, .30 + R() * .2, 1.6 + .8 * R(), .75 + R() * .75, (.10 + .10 * s) * (k < 2 ? 1 : .6), [1, 1, 1]);
        if (k < 2 && wet > .4 && sp > 9 && R() < clamp((sp - 7) / 30) * wet * dt * 46) this.smoke(px + (R() - .5) * .4, road + .18 + R() * .15, pz + (R() - .5) * .4, D.vx * .34 + (R() - .5) * 1.4, .9 + R() * 1.3, D.vz * .34 + (R() - .5) * 1.4, .20 + R() * .2, 2.0, .40 + R() * .35, .065 + .055 * clamp(sp / 45), [.95, 1, 1.05]);
      });
    } else this.last.fill(null);
    for (let i = this.puffs.length - 1; i >= 0; i--) { const p = this.puffs[i]; p.t += dt; if (p.t > p.life) { this.puffs.splice(i, 1); continue; } const k = Math.exp(-1.6 * dt); p.vx = p.vx * k + wind * .25 * dt; p.vz *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt * (1 - p.t / p.life * .6); const a = p.alpha * Math.min(1, p.t * 14) * Math.pow(1 - p.t / p.life, 1.4); this.puff.put(p.x, p.y, p.z, p.size, p.rot + p.t * .4, a, p.seed, p.road, ...p.col, 0); } this.puff.send();
    for (let i = this.sparks.length - 1; i >= 0; i--) { const p = this.sparks[i]; p.t += dt; if (p.t > p.life) { this.sparks.splice(i, 1); continue; } p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .03) { p.y = .03; p.vy = Math.abs(p.vy) * .4; } const a = 1 - p.t / p.life; this.spark.put(p.x, p.y, p.z, .009, -p.vx * .03, -p.vy * .03, -p.vz * .03, 0, 1, .55 + .25 * a, .18, 9 * a); } this.spark.send();
    for (const q of this.falling) { if (q.a >= 1.5) continue; q.w += dt * 5.2 * Math.sin(q.a); q.a = Math.min(1.5, q.a + q.w * dt); if (q.a >= 1.5) { if (q.w > 1 && !q.hit) { q.hit = 1; q.w *= -.22; q.a = 1.49; this.burst(q.x - q.nx * 4, .3, q.z - q.nz * 4, -q.nx, -q.nz, 8, 14); this.onFell?.(q); } } q.m.quaternion.setFromAxisAngle(q.ax, q.a); q.m.updateMatrix(); q.m.updateMatrixWorld(true); }
    this.halo.send();
  }
}
