// One frame, in order: shadow map, mirror for the wet road, reflections for the car, the city, glow, then the final picture.
import { THREE, U, Quad, material } from './gfx.js';
import { clamp } from './util.js';

const screenVS = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const pass = (fs, uniforms, o = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: screenVS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...o }); return m; };

export class View {
  constructor(canvas, Q) {
    this.Q = Q; this.canvas = canvas; this.scale = Q.scale;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!Q.keep });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setPixelRatio(1); r.setClearColor(0, 1);
    const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const pack = { ...half, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }; // 32 bits a pixel instead of 64: much less memory traffic
    this.half = half; this.pack = Q.wide ? half : pack; this.look = true; this.fx = new Quad(null); this.mirror = new THREE.PerspectiveCamera(); this.mirror.layers.set(1);
    this.cube = new THREE.WebGLCubeRenderTarget(Q.env || 16, { ...half, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cubeCam = new THREE.CubeCamera(.3, 1200, this.cube); this.cubeCam.layers.set(2);
    this.cubeCam.coordinateSystem = r.coordinateSystem; this.cubeCam.updateCoordinateSystem(); this.face = 0; U.uEnv.value = this.cube.texture;
    if (Q.shadow) { const d = new THREE.DepthTexture(Q.shadow, Q.shadow, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.sh = new THREE.WebGLRenderTarget(Q.shadow, Q.shadow, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.shCam = new THREE.OrthographicCamera(-34, 34, 34, -34, 1, 130); this.shCam.layers.set(3); U.uShadow.value = d; }
    U.uShadowOn.value = Q.shadow ? 1 : 0;
    const tx = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });
    this.down = pass(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
      vec3 s(vec2 o) { vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(60.)); return c; }
      void main() { vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2)), d = s(vec2(-2, 0)), e = s(vec2(0)), f = s(vec2(2, 0)), g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2)), j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
        vec3 o; if (first > .5) { vec3 q0 = (a + b + d + e) * .25, q1 = (b + c + e + f) * .25, q2 = (d + e + g + h) * .25, q3 = (e + f + h + i) * .25, q4 = (j + k + l + m) * .25; float w0 = 1. / (1. + max(q0.r, max(q0.g, q0.b))), w1 = 1. / (1. + max(q1.r, max(q1.g, q1.b))), w2 = 1. / (1. + max(q2.r, max(q2.g, q2.b))), w3 = 1. / (1. + max(q3.r, max(q3.g, q3.b))), w4 = 1. / (1. + max(q4.r, max(q4.g, q4.b))); o = (q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4 * 4.) / (w0 + w1 + w2 + w3 + w4 * 4.); float L = max(o.r, max(o.g, o.b)); o *= smoothstep(.25, 1.6, L) * .92 + .08; }
        else o = e * .125 + (a + c + g + i) * .03125 + (b + d + f + h) * .0625 + (j + k + l + m) * .125; gl_FragColor = vec4(o, 1.); }`, { t: tx(), px: v2(), first: { value: 0 } });
    this.up = pass(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float w; varying vec2 vUv; void main() { vec2 p = px; vec3 c = texture2D(t, vUv).rgb * 4.; c += (texture2D(t, vUv + vec2(p.x, 0.)).rgb + texture2D(t, vUv - vec2(p.x, 0.)).rgb + texture2D(t, vUv + vec2(0., p.y)).rgb + texture2D(t, vUv - vec2(0., p.y)).rgb) * 2.; c += texture2D(t, vUv + p).rgb + texture2D(t, vUv - p).rgb + texture2D(t, vUv + vec2(p.x, -p.y)).rgb + texture2D(t, vUv + vec2(-p.x, p.y)).rgb; gl_FragColor = vec4(c / 16. * w, 1.); }`, { t: tx(), px: v2(), w: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.final = pass(/* glsl */`
      uniform sampler2D tC, tD, tB; uniform vec4 car, carS; uniform mat4 inv, prev; uniform float time, blur, bloom, on, speed, drops, fade, flash; uniform vec2 px; varying vec2 vUv;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 tone(vec3 x) { x = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * x; vec3 a = x * (x + .0245786) - .000090537, b = x * (.983729 * x + .4329510) + .238081; x = a / b; x = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * x; return clamp(x, 0., 1.); }
      // 0 on the player's own car (it moves with the camera, so it stays sharp), 1 everywhere else
      float solid(vec3 p) { vec3 d = p - car.xyz; vec2 k = abs(vec2(d.x * carS.w - d.z * carS.z, d.x * carS.z + d.z * carS.w)) - carS.xy; return d.y > .03 && d.y < 1.9 && max(k.x, k.y) < .25 ? 0. : 1.; }
      void main() {
        vec2 uv = vUv, c = uv - .5; float r2 = dot(c, c);
        if (drops > .01) { vec2 q = uv * vec2(px.y / px.x, 1.) * 9.; for (int k = 0; k < 2; k++) { vec2 i = floor(q); float a = h(i + float(k) * 7.), life = fract(a * 9. + time * (.10 + .12 * a)); vec2 o = (vec2(h(i + 3.), h(i + 5.)) - .5) * .5, d = fract(q) - .5 - o; d.y += life * life * .35; float rr = .05 + .13 * h(i + 11.), m = smoothstep(rr, rr * .35, length(d)) * step(a, drops * .34) * (1. - life); uv -= d * m * .16; q = q * 1.9 + 4.; } }
        vec4 s = texture2D(tC, uv); vec3 col = s.rgb;
        if (on > .5 && blur > 0.) {
          float z = texture2D(tD, uv).r; vec4 w = inv * vec4(vec3(uv, z) * 2. - 1., 1.); w /= w.w; vec4 p = prev * w; vec2 vel = (uv - (p.xy / p.w * .5 + .5)) * blur; float l = length(vel), mx = .034; vel *= min(1., mx / max(l, 1e-5)); float keep = solid(w.xyz); vel *= keep;
          if (l > .0006 && keep > .02) { float j = h(gl_FragCoord.xy + fract(time) * 61.) - .5, ws = 1.; for (int i = 0; i < 7; i++) { float t = (float(i) + .5 + j) / 7. - .5; vec2 u = uv + vel * t; vec4 wq = inv * vec4(vec3(u, texture2D(tD, u).r) * 2. - 1., 1.); float ww = solid(wq.xyz / wq.w); col += texture2D(tC, u).rgb * ww; ws += ww; } col /= ws; }
        }
        if (on > .5) { vec2 o = c * r2 * (.006 + .020 * speed); vec3 b = vec3(texture2D(tB, uv + o).r, texture2D(tB, uv).g, texture2D(tB, uv - o).b); col = mix(col, vec3(texture2D(tC, uv + o * .6).r, col.g, texture2D(tC, uv - o * .6).b), .35) + b * bloom; col *= 1. - r2 * (.75 + .35 * speed); }
        col = tone(col * (on > .5 ? 1.22 : 1.5) * (1. + flash)); 
        if (on > .5) { float L = dot(col, vec3(.3, .59, .11)); col = mix(vec3(L), col, 1.14); col = mix(col, col * vec3(.93, 1.0, 1.10), (1. - smoothstep(0., .35, L)) * .7); }
        col = mix(col * 12.92, 1.055 * pow(max(col, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, col)); col += (h(gl_FragCoord.xy + fract(time * 7.) * 91.) - .5) * (on > .5 ? .022 : .004); gl_FragColor = vec4(col * fade, 1.);
      }`, { tC: tx(), tD: tx(), tB: tx(), car: U.uCar, carS: U.uCarS, inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, time: { value: 0 }, blur: { value: 1 }, bloom: { value: .5 }, on: { value: 1 }, speed: { value: 0 }, drops: { value: 0 }, fade: { value: 1 }, flash: { value: 0 }, px: v2() });
    this.vp = new THREE.Matrix4(); this.hasPrev = false; this.resize();
  }
  resize(w = innerWidth, h = innerHeight) {
    const Q = this.Q, dpr = Math.min(devicePixelRatio || 1, Q.dpr), cap = Math.min(1, Math.sqrt(Q.pixels / (w * h * dpr * dpr))); this.css = [w, h];
    const W = Math.max(2, Math.round(w * dpr * cap * this.scale)), H = Math.max(2, Math.round(h * dpr * cap * this.scale)); if (this.W === W && this.H === H) return; this.W = W; this.H = H; this.r.setSize(W, H, false);
    for (const t of [this.main, this.refl, ...(this.mips || [])]) if (t) { t.depthTexture?.dispose(); t.dispose(); }
    this.main = new THREE.WebGLRenderTarget(W, H, { ...this.pack, samples: Q.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    const k = Q.refl; this.refl = new THREE.WebGLRenderTarget(Math.max(2, Math.round(W * k)), Math.max(2, Math.round(H * k)), { ...this.pack, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.uRefl.value = this.refl.texture;
    this.mips = []; let a = W, b = H; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...this.pack, depthBuffer: false })); } U.uRes.value.set(W, H); this.hasPrev = false;
  }
  setQuality(Q) { this.Q = Q; U.uShadowOn.value = Q.shadow && this.sh ? 1 : 0; this.W = 0; this.resize(...this.css); }
  setScale(s) { this.scale = s; this.resize(...this.css); }
  aimMirror(cam, n, p0) { // same trick as a planar mirror: put a second camera under the road
    const m = this.mirror, v = new THREE.Vector3().subVectors(p0, cam.position); if (v.dot(n) > 0) return false; v.reflect(n).negate().add(p0); const rot = new THREE.Matrix4().extractRotation(cam.matrixWorld), t = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(cam.position); t.subVectors(p0, t).reflect(n).negate().add(p0);
    m.position.copy(v); m.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); m.lookAt(t); m.near = cam.near; m.far = cam.far; m.updateMatrixWorld(); m.projectionMatrix.copy(cam.projectionMatrix);
    U.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse); U.uReflP.value.set(n.x, n.y, n.z, -n.dot(p0));
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p0).applyMatrix4(m.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = m.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); return true;
  }
  // o: { focus, normal, speed, time, blur, drops, fade }
  frame(scene, cam, o) {
    const r = this.r, Q = this.Q, look = this.look, f = this.final.uniforms; r.info.reset(); r.setClearColor(0, 1); cam.updateMatrixWorld(); U.uFx.value = look ? 1 : 0;
    if (this.sh && Q.shadow && look) { const s = this.shCam, d = new THREE.Vector3(.36, 1, .22).normalize(), q = 68 / this.sh.width, x = Math.round((o.focus.x + (o.ahead?.x || 0)) / q) * q, z = Math.round((o.focus.z + (o.ahead?.z || 0)) / q) * q; s.position.set(x, o.focus.y, z).addScaledVector(d, 60); s.up.set(0, 0, 1); s.lookAt(x, o.focus.y, z); s.updateMatrixWorld(); U.uShadowM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(s.projectionMatrix).multiply(s.matrixWorldInverse); r.setRenderTarget(this.sh); r.render(scene, s); }
    U.uShadowOn.value = this.sh && Q.shadow && look ? 1 : 0; U.uReflOn.value = 0;
    if (look && Q.refl && this.aimMirror(cam, o.normal, o.focus)) { U.uCam.value.copy(this.mirror.position); r.setRenderTarget(this.refl); r.render(scene, this.mirror); U.uReflOn.value = 1; }
    if (Q.env && o.env !== false) { const C = this.cubeCam; C.position.set(o.focus.x, o.focus.y + 1.1, o.focus.z); C.updateMatrixWorld(); U.uCam.value.copy(C.position); const on = U.uReflOn.value; U.uReflOn.value = 0; for (let k = 0; k < (this.warm ? Q.faces : 6); k++) { this.cube.texture.generateMipmaps = this.face === 5; r.setRenderTarget(this.cube, this.face); r.render(scene, C.children[this.face]); this.face = (this.face + 1) % 6; } this.warm = true; U.uReflOn.value = on; }
    U.uCam.value.copy(cam.position); r.setRenderTarget(this.main); r.render(scene, cam); this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
    if (look) {
      let src = this.main.texture, w = this.W, h = this.H; const D = this.down.uniforms, P = this.up.uniforms;
      this.mips.forEach((m, i) => { D.t.value = src; D.px.value.set(1 / w, 1 / h); D.first.value = i === 0 ? 1 : 0; this.fx.draw(r, this.down, m); src = m.texture; w = m.width; h = m.height; });
      r.autoClear = false; for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; P.t.value = m.texture; P.px.value.set(1 / m.width, 1 / m.height); P.w.value = .92; this.fx.draw(r, this.up, this.mips[i - 1]); } r.autoClear = true;
    }
    const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); f.inv.value.copy(vp).invert(); f.prev.value.copy(this.hasPrev && !o.cut ? this.vp : vp); this.vp.copy(vp); this.hasPrev = true;
    f.tC.value = this.main.texture; f.tD.value = this.main.depthTexture; f.tB.value = this.mips[0].texture; f.time.value = (o.time || 0) % 1000; f.blur.value = Q.blur ? (o.blur ?? 1) : 0; f.bloom.value = Q.bloom; f.on.value = look ? 1 : 0; f.speed.value = clamp(o.speed || 0); f.drops.value = look ? o.drops || 0 : 0; f.fade.value = o.fade ?? 1; f.flash.value = look ? U.uFlash.value * .25 : 0; f.px.value.set(1 / this.W, 1 / this.H);
    this.fx.draw(r, this.final, null);
  }
}
