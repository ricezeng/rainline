// Materials for the city. All light in the world comes from the baked glow map, the sky, lightning and the headlamps.
import { THREE, U, GLSL, material, VS_INST } from './gfx.js';

const VARY = /* glsl */`
varying vec3 vW, vN, vT, vP; varying vec4 vF; flat varying vec4 vS; flat varying vec2 vM;
`;
const VS_CITY = VS_INST + VARY + /* glsl */`
void main() {
  float far = distance(uCam.xz, iA.xz);
  vec3 pl = position * iB.xyz + aOff * ((aMat > 16.5 && aMat < 17.5) ? max(1., far / 190.) : 1.);
  #ifdef CLIP
    if (aU.z > iB.y) pl = vec3(0.); // floors this building does not have
  #endif
  vP = pl; vW = turn(pl, iA.w) + iA.xyz; vN = turn(normal, iA.w);
  vec2 k = aU.yz * iB.xz; float w = length(k);
  vF = vec4(aU.x * max(w, .01), pl.y, w, iB.y); vT = turn(w > .001 ? vec3(k.x, 0., k.y) / w : vec3(1., 0., 0.), iA.w);
  vS = vec4(iB.w, iC.xyz); vM = vec2(aMat, iC.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;

const FS_WALL = /* glsl */`
vec3 wallPal(float h, float s) {
  int i = int(mod(h, 8.));
  vec3 c = i == 0 ? vec3(.34, .14, .10) : i == 1 ? vec3(.12, .22, .23) : i == 2 ? vec3(.36, .26, .14) : i == 3 ? vec3(.24, .24, .25) : i == 4 ? vec3(.36, .20, .20) : i == 5 ? vec3(.18, .22, .14) : i == 6 ? vec3(.12, .15, .25) : vec3(.38, .35, .30);
  return c * (.7 + .5 * s);
}
vec3 fakeEnv(vec3 p, vec3 r) {
  vec3 s = mix(uFogC * 2.5, uSky * 2.2, smoothstep(0., .6, r.y));
  return s + textureLod(uGlow, guv(p.xz + r.xz * 42.), 4.).rgb * exp(-max(p.y + r.y * 42. - 3., 0.) * .026) * .55;
}
// A fake room behind a window: follow the eye's ray to the back wall, sides, floor or ceiling.
vec3 room(vec2 f, vec2 cell, vec3 r, float h, float deep, float shop) {
  vec2 p = f * cell; vec3 inv = 1. / max(abs(r), vec3(1e-4));
  float tx = (r.x > 0. ? cell.x - p.x : p.x) * inv.x, ty = (r.y > 0. ? cell.y - p.y : p.y) * inv.y, tz = deep * inv.z, t = min(min(tx, ty), tz);
  vec3 q = vec3(p, 0.) + r * t, wall = mix(vec3(.80, .72, .60), vec3(.55, .62, .70), h11(h * 31.)), c;
  if (shop < -.5) { // lobby: slatted wall, one big picture, a lit desk
    if (t == tz) { c = mix(vec3(.23, .15, .09), vec3(.10, .13, .17), step(.5, h11(h * 17.))) * (.55 + .45 * step(.4, fract(q.x * 3.2))) * (.35 + 1.1 * smoothstep(0., cell.y, q.y)); c *= 1. - .85 * smoothstep(.02, -.02, length((q.xy - vec2(cell.x * (.2 + .6 * h11(h * 3.)), .95)) * vec2(1.9, .62)) - .5); vec2 a = (q.xy - vec2(cell.x * (.3 + .4 * h), cell.y * .58)) / vec2(cell.x * .24, cell.y * .20); vec3 art = neon(floor(h * 57.)) * (.35 + .65 * smoothstep(.1, -.1, length(a - vec2(.2, sin(h * 40.) * .3)) - .55)); c = mix(c, art * 1.25, step(max(abs(a.x), abs(a.y)), 1.)); c += vec3(1., .80, .52) * (.75 * smoothstep(.16, 0., abs(q.y - .2)) + .6 * smoothstep(.9, 0., cell.y - q.y)); float desk = step(q.y, 1.1) * step(abs(q.x - cell.x * .55), cell.x * .30); c = mix(c, vec3(.05) + vec3(1., .86, .62) * step(1.0, q.y), desk); }
    else if (t == ty) c = r.y > 0. ? vec3(.5) + vec3(1., .9, .75) * 1.1 * step(.80, fract(q.z * .75)) : vec3(.14, .13, .13) + vec3(.22, .18, .13) * smoothstep(2., deep, q.z); else c = vec3(.30, .26, .22) * (.7 + .3 * step(.5, fract(q.z * 1.6)));
    return c * (1. - .25 * q.z / deep);
  }
  if (shop > .5) {
    vec2 g = t == tx ? vec2(q.z, q.y) : q.xy; float row = floor(g.y / .42); vec2 cellId = vec2(floor(g.x / .20), row);
    vec3 goods = neon(floor(h21(cellId + h * 40.) * 8.)) * .5 + .28; goods *= .35 + .65 * step(.18, fract(g.x / .20)) * step(.22, fract(g.y / .42)) * step(h21(cellId * 1.7 + h), .82);
    c = t == ty ? (r.y > 0. ? vec3(1.15) * (.55 + .9 * step(.35, fract(q.z * .8))) : vec3(.30)) : goods;
  } else if (t == tz) {
    float s = step(.45, h21(floor(vec2(q.x * 1.3, q.y * 1.1) + h * 60.))); c = wall * (.42 + .58 * s);
    c *= 1. - .55 * smoothstep(.10, .0, abs(q.x - cell.x * (.25 + .5 * h11(h * 7.))) - .22) * step(q.y, cell.y * .62); // someone, or a wardrobe
  } else if (t == ty) c = r.y > 0. ? vec3(1.25) * (.55 + .6 * step(abs(q.x - cell.x * .5), .35)) : vec3(.16, .12, .10);
  else c = wall * .62;
  return c * (1. - .45 * q.z / deep);
}
`;

// ------------------------------------------------------------------ buildings
export const cityMat = (defines = {}) => material({
  vs: VS_CITY, defines, fs: VARY + FS_WALL + /* glsl */`
void main() {
  int m = int(vM.x + .5); vec3 n = normalize(vN), q = vW - uCam; float dist = length(q); vec3 rd = q / dist;
  float seed = vS.x, style = vS.y, hue = vS.z, lit = vS.w; vec3 alb = vec3(.10), em = vec3(0.); float gloss = 0., grime = 1.;
  float face = floor(dot(n.xz, vec2(1.3, 2.7)) * 4. + 12.);
  if (m == 0) {
    vec2 cell, win; vec3 wall; float cool;
    if (style < .5) { cell = vec2(1.9, 3.9); win = vec2(.94, .90); wall = vec3(.030, .035, .045); cool = .72; gloss = 1.; }
    else if (style < 1.5) { cell = vec2(3.2, 3.7); win = vec2(1., .56); wall = vec3(.13, .135, .15); cool = .6; gloss = .55; }
    else if (style < 2.5) { cell = vec2(3., 3.6); win = vec2(.62, .60); wall = vec3(.17, .16, .155); cool = .35; gloss = .3; }
    else if (style < 3.5) { cell = vec2(1.5, 3.8); win = vec2(.58, 1.); wall = vec3(.06, .062, .07); cool = .8; gloss = .6; }
    else { cell = vec2(2.5, 3.15); win = vec2(.50, .56); wall = wallPal(hue, seed); cool = .12; gloss = .2; }
    vec2 size = vec2(vF.z, vF.w), cnt = max(vec2(1.), floor(size / cell + .5)); cell = size / cnt;
    vec2 g = vF.xy / cell, id = floor(g), f = g - id, fw = max(fwidth(g), vec2(1e-4)); float px = max(fw.x, fw.y), blur = smoothstep(.45, 1.2, px);
    vec2 a = .5 - win * .5, b = .5 + win * .5, e = smoothstep(a - fw, a + fw, f) * (1. - smoothstep(b - fw, b + fw, f)); if (win.x >= 1.) e.x = 1.; if (win.y >= 1.) e.y = 1.;
    float w = mix(e.x * e.y, win.x * win.y, blur);
    float hs = h21(id + vec2(seed * 61. + face * 7., seed * 17.)), fl = h21(vec2(id.y + 3., seed * 91. + face)), wing = h21(floor(id / vec2(6., 1.)) + seed * 31. + face);
    float p = lit * (style < 3.5 ? mix(.30, 1.9, step(.64, fl)) * mix(.45, 1.4, wing) : 1.); float turnOver = floor(uTime * .016 + hs * 10.); hs = fract(hs + turnOver * .6180);
    float on = mix(step(hs, p), clamp(p, 0., 1.), smoothstep(.8, 2.4, px));
    vec3 tint = mix(vec3(1., .66, .34), vec3(.66, .84, 1.), step(h11(seed * 13. + floor(hs * 7.)), cool)); tint = mix(tint, vec3(1., .93, .82), .30); if (style > 3.5 && h11(hs * 53.) < .10) tint = neon(hue + floor(hs * 8.));
    vec3 lc = tint * (.35 + .95 * h11(hs * 91.7));
    if (blur < .98 && dist < 95.) {
      vec3 r = normalize(vec3(dot(rd, vT), rd.y, -dot(rd, n)) + 1e-5); vec2 ff = (f - a) / win;
      vec3 rm = room(clamp(ff, 0., 1.), cell * win, r, hs + seed, style > 3.5 ? 3. : 5., 0.) * tint * 1.05;
      float cur = step(h11(hs * 17.3), style > 3.5 ? .55 : .12), side = abs(ff.x - .5) * 2.; rm = mix(rm, tint * (.50 + .12 * sin(ff.x * 46.)), cur * smoothstep(.30, .36, side) * .85);
      lc = mix(rm, lc, smoothstep(45., 95., dist));
    }
    float bar = 0.; if (style > 3.5) { vec2 k = min(f - a, b - f) * cell; bar = max(smoothstep(.075 + fw.x * cell.x, .065, min(k.x, k.y)), smoothstep(.035 + fw.x * cell.x * .7, .025, abs(f.x - .5) * cell.x)); bar = max(bar, smoothstep(.03 + fw.y * cell.y * .7, .02, abs(f.y - .58) * cell.y)) * w * (1. - smoothstep(.10, .35, px)); }
    vec3 off = vec3(.010, .012, .020) + fakeEnv(vW, reflect(rd, n)) * (style > 3.5 ? .13 : .06) * (.6 + .4 * hs); em = mix(off, lc * (style > 3.5 ? 1.15 : .85), on) * w * (1. - bar); alb = mix(wall, vec3(.012, .014, .018), w); alb = mix(alb, vec3(.20, .19, .18) * (.5 + .8 * h11(seed * 37.)), bar);
    if (style > 3.5) { // sills, floor lines and streaks on the old terraces
      float sill = smoothstep(a.y - .07 - fw.y, a.y - .07, f.y) * (1. - smoothstep(a.y, a.y + fw.y, f.y)) * e.x; alb = mix(alb, wall * 1.6 + .05, sill * (1. - blur)); alb *= 1. - .35 * (1. - blur) * smoothstep(.06, .0, f.y);
    } else if (style > 2.5) em += neon(hue) * .55 * smoothstep(.06 + fw.x, .05, abs(f.x - .03)) * vM.y * (1. - blur * .7) * step(.5, h11(id.x * 3.7 + seed));
    else alb *= .7 + .3 * step(.06, f.y);
    gloss *= w; grime = 1. - w * .8;
  } else if (m == 1) { alb = vec3(.085, .088, .095) * (.8 + .4 * vn(vW.xz * .7)); gloss = n.y > .5 ? .35 * uWet : 0.; }
  else if (m == 2) { alb = vec3(.030, .032, .037); gloss = .22; }
  else if (m == 3 || m == 17) {
    float on = m == 17 ? step(.5, vM.y) : 1.; float run = m == 17 ? .62 + .38 * sin(vW.y * .13 - uTime * 1.4 + seed * 20.) : 1.;
    alb = vec3(.03); em = neon(hue) * (m == 17 ? 2.6 : 3.2) * on * run;
  } else if (m == 4) {
    float nf = max(1., floor(vF.z / (style < .5 && vF.z > 20. ? 3.4 : 2.7) + .5)), cw = vF.z / nf, gx = vF.x / cw, id = floor(gx), f = gx - id, fw = max(fwidth(gx), 1e-4), top = 2.95, h = vF.y < 3.2 ? top : 5.2; if (vF.z > 20.) h = 5.2;
    float frame = smoothstep(.035 + fw, .030, min(f, 1. - f)) + smoothstep(.06, .04, abs(vF.y - h * .78)); frame = min(frame, 1.); float big = step(20., vF.z);
    vec3 r = normalize(vec3(dot(rd, vT), rd.y, -dot(rd, n)) + 1e-5); float y = clamp((vF.y - .3 * (1. - big)) / (h - .3 * (1. - big)), 0., 1.);
    vec3 tint = mix(mix(vec3(1., .74, .46), neon(hue) * .5 + .5, .30), vec3(.74, .88, 1.), big * .75);
    vec3 rm = dist < 120. ? room(vec2(f, y), vec2(cw, h), r, seed + (big > .5 ? floor(id * .34) : 0.), big > .5 ? 7. : 4.2, big > .5 && h11(floor(id * .34) * 5.3 + seed * 9.) > .42 ? -1. : 1.) : vec3(.5); em = rm * tint * (big > .5 ? .85 : 1.35) * (1. - frame);
    if (lit < .5 && big < .5) { em *= 0.; alb = wallPal(hue + 3., seed) * .6 * (.72 + .28 * sin(vF.y * 40.)); } else { alb = vec3(.02); gloss = .8 * (1. - frame); }
  } else if (m == 5) { float s = step(.5, fract(vF.x * 1.15)); vec3 c = neon(style); alb = mix(c * .42 + .04, vec3(.62, .58, .52), s); em = alb * .10 * max(0., -n.y) ; gloss = .1; em += alb * .07; }
  else if (m == 6) {
    float rib = sin((abs(n.x) > .5 ? vW.z : vW.x) * 21.), fd = smoothstep(90., 20., dist); alb = wallPal(hue, seed) * .55 * (1. + rib * .22 * fd) + .02;
    float gx = vF.x / 13., f = abs(fract(gx) - .5) * 13., door = step(f, 3.1) * step(vF.y, 4.9); alb = mix(alb, mix(vec3(.34, .22, .05), vec3(.20, .21, .23), step(.5, h11(floor(gx) + seed * 7.))) * (.75 + .25 * step(.5, fract(vF.y * 2.2))), door);
    if (door > .5 && h11(floor(gx) * 3.1 + seed) < .30) { vec3 r = normalize(vec3(dot(rd, vT), rd.y, -dot(rd, n)) + 1e-5); em = room(vec2((fract(gx) - .5) * 13. / 6.2 + .5, vF.y / 4.9), vec2(6.2, 4.9), r, seed, 14., 0.) * vec3(1., .70, .36) * .75; }
    em += vec3(1., .55, .18) * .5 * step(abs(vF.y - vF.w * .86), .35) * step(.35, h11(floor(vF.x / 2.4) + seed * 3.)) * step(.12, fract(vF.x / 2.4)) * step(.2, n.y + 1.);
  } else if (m == 7) {
    int i = int(hue + style + .5); vec3 c = i == 0 ? vec3(.46, .10, .06) : i == 1 ? vec3(.06, .18, .36) : i == 2 ? vec3(.08, .28, .20) : i == 3 ? vec3(.50, .32, .07) : i == 4 ? vec3(.30, .31, .33) : i == 5 ? vec3(.44, .44, .46) : i == 6 ? vec3(.34, .08, .18) : vec3(.04, .24, .32);
    float u = abs(n.x) > .5 ? vW.z : vW.x, fd = smoothstep(70., 15., dist), rib = sin(u * 24.); alb = c * (.8 + .3 * seed) * (1. + rib * .25 * fd * step(abs(n.y), .5)); float edge = min(vF.y, vF.w - vF.y); alb *= .55 + .45 * smoothstep(.05, .12, edge); gloss = .12;
  } else if (m == 8) { alb = vec3(.50, .20, .04) * (.8 + .3 * vn(vW.yz * .5)); gloss = .1; }
  else if (m == 9) { alb = vec3(.1); em = vec3(1., .62, .28) * 5.; }
  else if (m == 18) { alb = vec3(.05); em = vec3(1., .05, .03) * 9. * smoothstep(.2, .9, sin(uTime * 2.2 + seed * 6.28)); }
  else if (m == 10) { alb = vec3(.30, .31, .32); gloss = .1; }
  else {
    alb = wallPal(hue, seed) * .92;
    if (vF.w > 3.85 && vF.w < 3.95 && vF.z > 6.) { // the blank side of a shop: brick, posters, a shutter, a drain pipe
      alb = mix(alb, vec3(.17, .11, .09), .45); vec2 bk = vec2(vF.x / .46, vF.y / .15); bk.x += .5 * mod(floor(bk.y), 2.); vec2 bf = fract(bk), bw = fwidth(bk); float nearB = smoothstep(34., 12., dist); alb *= 1. + nearB * (.28 * (h21(floor(bk)) - .5) - .42 * max(smoothstep(.07 + bw.x, .05, min(bf.x, 1. - bf.x)), smoothstep(.14 + bw.y, .10, min(bf.y, 1. - bf.y))));
      float sx = vF.z * (.18 + .5 * h11(seed * 19.)), dx = vF.x - sx; if (abs(dx) < 1.5 && vF.y < 2.75) { alb = vec3(.15, .155, .165) * (.70 + .30 * sin(vF.y * 36.)); if (abs(dx) > 1.42 || vF.y > 2.67) alb = vec3(.05); else { float tag = smoothstep(.06, .03, abs(sin(dx * 3.1 + seed * 30.) * .45 + 1.2 - vF.y) ) ; alb = mix(alb, neon(floor(seed * 37.)) * .5, tag * .8); } }
      else { float px_ = vF.x / 1.32, id = floor(px_), hp = h21(vec2(id, seed * 77.)); vec2 pf = vec2((fract(px_) - .5) * 1.32, vF.y - 1.72 - .18 * h11(hp * 9.)); vec2 ps = vec2(.50, .72);
        if (hp < .52 && abs(pf.x) < ps.x && abs(pf.y) < ps.y) { vec2 u = pf / ps; vec3 a = neon(floor(hp * 97.)), b = neon(floor(hp * 41.) + 3.); float sh = hp < .17 ? step(length(u * vec2(.8, 1.) - vec2(0., .15)), .48) : hp < .34 ? step(.5, fract((u.x + u.y) * 1.6)) : step(abs(u.x) * 1.3 + abs(u.y - .1) * .8, .62); vec3 c = mix(a * .55 + .06, b * .8 + .15, sh); c = mix(c, vec3(.75), step(.90, max(abs(u.x), abs(u.y)))); c = mix(c, vec3(.06), step(u.y, -.55) * step(abs(u.x), .7) * step(.4, fract(u.y * 9.)));
          if (h11(hp * 13.) < .30) em = c * 1.15; else alb = c * .62; }
        else if (abs(vF.x - vF.z * (.62 + .3 * h11(seed * 5.))) < .07) alb = vec3(.06, .062, .07) * (1. + 1.4 * smoothstep(.07, .0, abs(vF.x - vF.z * (.62 + .3 * h11(seed * 5.)) + .02))); }
    }
  }
  if (grime > .05 && dist < 160.) { vec2 s = vec2(abs(n.x) > .5 ? vW.z : vW.x, vW.y); alb *= 1. - grime * .42 * smoothstep(.42, .78, vn(s * vec2(1.6, .16)) * .6 + vn(s * .55) * .4); }
  vec3 col = alb * lightAt(vW, n) * 1.25 + em;
  if (gloss > .01) { vec3 r = reflect(rd, n); float fr = .05 + .95 * pow(1. - max(dot(-rd, n), 0.), 5.); col += fakeEnv(vW, r) * fr * gloss; }
  gl_FragColor = vec4(fog(col, vW), 1.);
}` });

// ------------------------------------------------------------------ props, trees, people, lamps
const VS_PROP = VS_INST + VARY + /* glsl */`
void main() {
  vec3 pl = position * iB.xyz + aOff, n = normal; float seed = iB.w;
  #ifdef TREE
    pl = aOff * vec3(iB.x, iB.y, iB.x); float sway = sin(uTime * (1.3 + seed) + seed * 40. + aOff.x * 2.) * (.02 + .05 * uRain); pl.xz += sway * smoothstep(1.5, 4.5, aOff.y) * vec2(1., .6); if (aMat > 13.5 && aMat < 14.5) pl += .03 * sin(uTime * 5. + aU.z * 60.) * uRain;
  #endif
  #ifdef HANG
    float sw = sin(uTime * 1.4 + iA.x * .3 + iA.z * .2) * .05 * (1. + uRain); pl.x += sw * (pl.y - .4);
  #endif
  #ifdef WALK
    // iC = walk phase, stride, jump height, coat colour
    float id = aU.x, ph = iC.x, st = iC.y;
    if (id > .5 && id < 2.5) { float a = sin(ph + (id < 1.5 ? 0. : 3.14159)) * .55 * st; float y = pl.y - .84; pl.yz = vec2(.84 + y * cos(a), pl.z - y * sin(a)); }
    if (id > 2.5 && id < 3.5) { float a = sin(ph + 3.14159) * .5 * st; float y = pl.y - 1.38; pl.yz = vec2(1.38 + y * cos(a), pl.z - y * sin(a)); }
    if (id > 3.5 && iC.w < 2.) pl = vec3(0., 1.2, 0.);
    pl *= iB.x; pl.y += abs(cos(ph)) * .035 * st + iC.z;
  #endif
  vP = pl; vW = (modelMatrix * vec4(turn(pl, iA.w) + iA.xyz, 1.)).xyz; vN = mat3(modelMatrix) * turn(n, iA.w); vT = turn(vec3(1., 0., 0.), iA.w); vec2 k = aU.yz * iB.xz;
  vF = vec4(aU, aOff.y); vS = iC;
  #ifdef FACE
    vF = vec4(aU.x, position.y + .5, iB.x / iB.y, 0.);
  #endif
  vM = vec2(aMat, seed); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;
export const propMat = (defines = {}, side) => material({
  vs: VS_PROP, defines, side, fs: VARY + /* glsl */`
void main() {
  int m = int(vM.x + .5); vec3 n = normalize(vN), q = vW - uCam; float dist = length(q); vec3 rd = q / dist; float seed = vM.y; vec3 alb = vec3(.1), em = vec3(0.); float gloss = 0.;
  if (m == 2) { alb = vec3(.030, .031, .035); gloss = .35; }
  else if (m == 10) { alb = vec3(.32); gloss = .2; }
  else if (m == 12) { // vending machine front: rows of lit cans
    vec2 p = vec2(vF.x, vP.y / 1.86); vec3 c = neon(vS.x); em = c * .55; if (p.y > .34 && p.y < .93 && p.x > .07 && p.x < .93) { vec2 g = vec2((p.x - .07) / .86 * 7., (p.y - .34) / .59 * 4.), id = floor(g), f = fract(g); em = vec3(.85, .93, 1.) * .9; if (abs(f.x - .5) < .30 && f.y > .12 && f.y < .80) em = neon(floor(h21(id + seed * 9.) * 8.)) * .8 + .12; } else if (p.y < .28 && p.y > .10 && abs(p.x - .42) < .3) em = vec3(.02); em *= 1.5;
  } else if (m == 13) { vec3 c = vS.x > 2.5 ? vec3(1., .10, .035) : vec3(1., .44, .09); float rib = .78 + .22 * cos(vP.y * 58.), core = pow(max(dot(n, -rd), 0.), 1.4); em = c * (.55 + 2.2 * core) * rib * 1.35; alb = c * .2; }
  else if (m == 14) {
    float r = length(vF.xy), a = atan(vF.y, vF.x); if (r > .62 + .34 * sin(a * 5. + vF.z * 40.) * sin(a * 3. + vF.z * 17.)) discard; n = normalize(mix(n, -rd, .25));
    vec3 c = vS.x < .5 ? vec3(.055, .120, .040) : vS.x < 1.5 ? mix(vec3(.46, .13, .17), vec3(.50, .24, .28), vF.z) : vec3(.050, .115, .085); alb = c * (.7 + .8 * vF.z) * smoothstep(-.3, 1.2, length(vP.xz) * .35 + (vP.y - 2.6) * .4); gloss = .10; alb *= 1.5;
  } else if (m == 15) { alb = vec3(.085, .065, .050); if (vS.x > 1.5 && vP.y < 2.4) em = vec3(1., .74, .42) * 1.6 * step(.965, sin(vP.y * 34. + atan(vP.z, vP.x) * 3.)); }
  else if (m == 16) { em = vS.rgb * 15. * vS.w; }
  else if (m >= 20 && m <= 22) { // iC.x = which road (0 east-west, 1 north-south), iC.y = offset
    float t = mod(uTime + vS.y * 3., 24.) + (vS.x > .5 ? 12. : 0.); t = mod(t, 24.); float st = t < 9.5 ? 20. : t < 11.6 ? 21. : 22.; vec2 f = vF.xy; float on = abs(st - float(m)) < .5 ? 1. : .004;
    float d = length(vec2(vF.x - .5, fract((vF.w - .08) / .37) * .37 / .26 - .5)); em = (m == 20 ? vec3(.05, 1., .42) : m == 21 ? vec3(1., .50, .04) : vec3(1., .02, .07)) * 11. * on * smoothstep(.52, .40, d); alb = vec3(.02);
  } else if (m == 30) { int i = int(floor(seed * 7.99)); alb = i == 0 ? vec3(.20, .03, .03) : i == 1 ? vec3(.03, .05, .12) : i == 2 ? vec3(.30, .24, .10) : i == 3 ? vec3(.06, .06, .065) : i == 4 ? vec3(.05, .13, .11) : i == 5 ? vec3(.28, .28, .29) : i == 6 ? vec3(.16, .05, .16) : vec3(.12, .08, .05); gloss = .15; }
  else if (m == 31) alb = mix(vec3(.50, .32, .23), vec3(.12, .07, .05), fract(seed * 5.7));
  else if (m == 32) alb = mix(vec3(.03, .035, .05), vec3(.12, .11, .10), step(.6, fract(seed * 11.3)));
  else if (m == 34) alb = vec3(.02, .016, .014);
  else if (m == 33) { vec3 c = neon(floor(fract(seed * 23.7) * 8.)); float see = step(.6, fract(seed * 3.3)); alb = mix(c * .30 + .02, vec3(.35), see * .6); n = n.y < 0. && dot(n, rd) > 0. ? -n : n; em = cityLight(vW, vec3(0., 1., 0.), 2.) * alb * .6; gloss = .5; }
  vec3 col = alb * lightAt(vW, n) * 1.25 + em;
  if (gloss > 0.) { float fr = pow(1. - max(dot(-rd, n), 0.), 3.); col += (cityLight(vW + reflect(rd, n) * 8., vec3(0.), 3.) * .35 + uSky * 1.2) * fr * gloss; }
  gl_FragColor = vec4(fog(col, vW), 1.);
}` });

// ------------------------------------------------------------------ neon signs and big screens
export const signMat = atlas => material({
  vs: VS_PROP, defines: { FACE: 1 }, uniforms: { uSigns: { value: atlas } }, fs: VARY + /* glsl */`
uniform sampler2D uSigns;
void main() {
  // iC = picture number, colour, kind (0 wide, 1 tall), strength
  int m = int(vM.x + .5); vec3 n = normalize(vN); float seed = vM.y, idx = floor(vS.x + .5); vec3 col;
  if (m == 40) {
    vec2 uv = vec2(vF.x, 1. - vF.y); vec2 at, sz; float tall = step(.5, vS.z);
    at = tall > .5 ? vec2(mod(idx, 16.) * .0625, .375 + floor(idx / 16.) * .25) : vec2(mod(idx, 4.) * .25, floor(idx / 4.) * .0625); sz = tall > .5 ? vec2(.0625, .25) : vec2(.25, .0625);
    vec2 d1 = dFdx(uv) * sz, d2 = dFdy(uv) * sz; vec3 t = textureGrad(uSigns, at + clamp(uv, .004, .996) * sz, d1, d2).rgb; vec3 c = neon(vS.y);
    float fl = 1.; if (seed < .10) fl = mix(.12, 1., step(.35, h11(floor(uTime * 11. + seed * 300.)) + step(.4, sin(uTime * .7 + seed * 50.)))); else if (seed > .94) fl = step(.5, fract(uTime * .6 + seed * 9.)) * .85 + .15;
    col = (c * t.g * 4.4 + (c * .35 + .65) * t.r * 4.2) * fl + c * t.b * 1.15 + vec3(.006); col *= vS.w;
  } else { col = vec3(.025) * lightAt(vW, n) + neon(vS.y) * .05; }
  gl_FragColor = vec4(fog(col, vW), 1.);
}` });

export const screenMat = atlas => material({
  vs: VS_PROP, defines: { FACE: 1 }, uniforms: { uSigns: { value: atlas } }, fs: VARY + /* glsl */`
uniform sampler2D uSigns;
void main() {
  int m = int(vM.x + .5); vec3 n = normalize(vN), q = vW - uCam; float dist = length(q), seed = vM.y, t = uTime * .5 + seed * 40.; vec3 col;
  if (m == 41) {
    vec2 uv = vF.xy; float asp = vF.z; vec2 p = (uv - .5) * vec2(asp, 1.); vec3 a = neon(vS.y), b = neon(vS.y + 1. + floor(seed * 5.)); int k = int(vS.x + .5);
    if (k == 0) { float s = sin(p.x * 3. + t * 1.6) * .16 + sin(p.x * 7. - t * 2.1) * .07; col = mix(a, b, uv.y) * (.12 + 1.4 * smoothstep(.05, .0, abs(p.y - s)) + .6 * smoothstep(.04, .0, abs(p.y - s * .5 + .14)) + .5 * smoothstep(.03, 0., abs(p.y + s * .7 - .16))); }
    else if (k == 1) { float x = floor(uv.x * 22.), h = .18 + .70 * abs(sin(t * (1.3 + h11(x) * 2.5) + x * 1.7)) * (.5 + .5 * h11(x * 3.1)); float on = step(uv.y, h) * step(.16, fract(uv.x * 22.)) * step(.22, fract(uv.y * 16.)); col = mix(a, b, uv.y * 1.2) * on * 1.5 + a * .05; }
    else if (k == 2) { float r = length(p - vec2(0., .02)), sun = smoothstep(.36, .35, r) * step(.0, sin((p.y - t * .04) * 62.) + .25 + p.y * 3.); col = mix(b, a, smoothstep(-.3, .3, p.y)) * sun * 1.7 + a * .10 * (1. - uv.y) + b * .5 * smoothstep(.02, 0., abs(fract(r * 4. - t * .35) - .5) - .02) * step(.38, r); }
    else if (k == 3) { float i = floor(mod(t * .16, 8.)), f = fract(t * .16); vec2 z = (p * (1.15 + .06 * sin(t))) + .5; vec3 s = z.x > 0. && z.x < 1. && z.y > 0. && z.y < 1. ? textureLod(uSigns, vec2((i + clamp(z.x, .01, .99)) * .125, .875 + (1. - clamp(z.y, .01, .99)) * .125), 1.5).rgb : vec3(0.); col = (a * s.g * 1.9 + s.r * 1.4) * smoothstep(0., .08, f) * smoothstep(1., .92, f) + mix(b * .22, a * .05, uv.y); }
    else { float s = fract((p.x + abs(p.y) * .9) * 1.6 - t * .5); col = mix(a * 1.3, b * .16, smoothstep(.45, .5, s) * smoothstep(1., .95, s)); col *= .5 + .5 * smoothstep(.5, .35, abs(p.y)); }
    float px = smoothstep(28., 8., dist); vec2 g = abs(fract(uv * vec2(asp, 1.) * 90.) - .5); col *= 1.5 * mix(1., 1.7 * smoothstep(.48, .25, max(g.x, g.y)), px);
  } else col = vec3(.022) * lightAt(vW, n);
  gl_FragColor = vec4(fog(col, vW), 1.);
}` });

// ------------------------------------------------------------------ light you can see in wet air: lamp cones and halos (added on top)
export const coneMat = () => material({
  add: true, transparent: true, vs: VS_INST + /* glsl */`
varying vec4 vC; varying vec2 vY;
void main() { float h = iB.y; vec3 pl = vec3(aOff.x * h * .62, aOff.y * h, aOff.z * h * .62 + iB.z), w = turn(pl, iA.w) + iA.xyz, q = w - uCam; float d = length(q);
  vC = vec4(iC.rgb * iC.w * (.07 + .11 * uRain) * uFx * smoothstep(115., 45., d) * smoothstep(1.5, 5., d), dot(turn(vec3(normal.x, 0., normal.z), iA.w), -normalize(vec3(q.x, 0., q.z)))); vY = vec2(aOff.y, atan(normal.z, normal.x) * 5.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (d > 118.) gl_Position = vec4(2., 2., 2., 1.); }`,
  fs: /* glsl */`
varying vec4 vC; varying vec2 vY;
void main() { float f = clamp(vC.w, 0., 1.), y = clamp(vY.x, 0., 1.); gl_FragColor = vec4(vC.rgb * f * f * y * y * (.82 + .18 * sin(vY.y * 3. + sin(vY.y * 1.7) * 2.)) * 1.9, 0.); }` });
export const haloMat = () => material({
  add: true, transparent: true, vs: VS_INST + /* glsl */`
varying vec2 vU; varying vec3 vC;
void main() { // iA = place, size; iB.x = 1 for a lamp on an arm; iC = colour, strength
  vec3 c = iA.xyz; float sz = iA.w; if (iB.x > .5) { c = turn(vec3(0., iB.y, iB.z), iA.w) + iA.xyz; sz = 1.5; }
  vec4 v = viewMatrix * vec4(c, 1.); float d = -v.z; vU = aOff.xy; float s = sz * (1. + min(d, 220.) * .010); v.xyz = (v.xyz + vec3(aOff.xy * s, 0.)) * (1. - min(1.2, d * .2) / max(d, .01)); gl_Position = projectionMatrix * v; // pulled towards the eye, so it stays on the lamp
  float T = exp(-d * uFog.x * 1.15); vC = iC.rgb * iC.w * T * smoothstep(1., 6., d) * uFx; if (d < 1.) gl_Position = vec4(2., 2., 2., 1.); }`,
  fs: /* glsl */`
varying vec2 vU; varying vec3 vC;
void main() { float r = length(vU); if (r > 1.) discard; float g = exp(-r * r * 5.5) * .16 + pow(max(0., 1. - r), 6.) * .55; gl_FragColor = vec4(vC * g * (1. - r), 0.); }` });

// ------------------------------------------------------------------ the ground: road, pavement, kerbs, puddles and the mirror
export const groundMat = opt => material({
  offset: opt.offset || 0, side: THREE.DoubleSide, uniforms: { uRefl: U.uRefl, uReflM: U.uReflM, uShadow: U.uShadow, uShadowM: U.uShadowM }, vs: /* glsl */`
attribute vec4 aRoad; attribute vec4 aKind; varying vec3 vW, vN; varying vec4 vR; flat varying vec4 vK;
void main() { vW = position; vN = normal; vR = aRoad; vK = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
  fs: /* glsl */`
uniform sampler2D uRefl; uniform highp sampler2DShadow uShadow; uniform mat4 uReflM, uShadowM;
varying vec3 vW, vN; varying vec4 vR; flat varying vec4 vK; // vR: across, along, half width, length   vK: kind, lanes, lane width, ends
float aa(float x, float w) { float f = fwidth(x) + 1e-5; return 1. - smoothstep(w - f, w + f, abs(x)); }
vec2 ripples(vec2 p, float t) {
  vec2 s = vec2(0.);
  for (int k = 0; k < 3; k++) {
    float sc = k == 0 ? 2.6 : k == 1 ? 4.3 : 6.1; vec2 q = p * sc + float(k) * 7.3, i = floor(q), f = q - i; float h = h21(i + float(k) * 13.), T = t * (1.1 + .8 * h) + h * 7., a = fract(T), k0 = floor(T);
    vec2 d = f - .5 - (h22(i + k0 * 3.1) - .5) * .5; float r = length(d), w = a * .38, x = (r - w) * 34.; s += d / max(r, .03) * sin(clamp(x, -3.1416, 3.1416)) * (1. - a) * (1. - a) * step(h21(i + k0 + 5.), .12 + .70 * uRain);
  } return s;
}
float shadow(vec3 p) {
  if (uShadowOn < .5) return 1.; vec4 s = uShadowM * vec4(p, 1.); if (s.x < .01 || s.x > .99 || s.y < .01 || s.y > .99) return 1.; float a = ign(gl_FragCoord.xy) * 6.283, o = 0.; vec2 c = vec2(cos(a), sin(a));
  for (int i = 0; i < 6; i++) { float k = float(i) + .5, r = sqrt(k / 6.) * .0042, g = k * 2.4; vec2 d = vec2(cos(g), sin(g)) * r; d = vec2(d.x * c.x - d.y * c.y, d.x * c.y + d.y * c.x); o += texture(uShadow, vec3(s.xy + d, s.z - .0012)); }
  float e = max(abs(s.x - .5), abs(s.y - .5)); return mix(o / 6., 1., smoothstep(.42, .49, e));
}
void main() {
  vec3 n = normalize(vN), q = vW - uCam; float dist = length(q); vec3 rd = q / dist; if (!gl_FrontFacing && n.y < .5) n = -n; int kind = int(vK.x + .5); vec2 p = vW.xz;
  float n1 = vn(p * .23), n2 = vn(p * 1.9), near = smoothstep(60., 12., dist), grit = near > 0. ? vn(p * 34.) * near + .5 * (1. - near) : .5; vec3 alb; float rough, pud, spec = 1.;
  if (kind <= 1) { // asphalt
    alb = vec3(.050, .052, .058) * (.62 + .5 * n1 + .35 * grit); float patch_ = smoothstep(.62, .64, vn(p * .11 + 40.)); alb *= 1. - .28 * patch_; float ax = vR.x;
    rough = .42 + .25 * grit; pud = fbm(p * .085 + 3.) * .9 + .12 * n2;
    if (kind == 1) {
      float hw = vR.z, al = vR.y, len = vR.w, lw = vK.z, lanes = vK.y, x = abs(ax), paint = 0., ca = floor(vK.w / 2.), cb = mod(vK.w, 2.), da = ca > .5 ? al : 1e3, db = cb > .5 ? len - al : 1e3, end = min(da, db);
      pud += .20 * smoothstep(hw - 1.5, hw, x) + .08 * sin(x * 6.283 / lw * 2.) ; alb *= 1. - .10 * smoothstep(.35, 0., abs(abs(mod(x, lw) - lw * .5) - .72));
      float open = step(6.6, end); paint += (lanes > 1.5 ? aa(x - .14, .055) : aa(ax, .06) * step(.45, fract(al / 8.))) * open; for (float i = 1.; i < lanes; i++) paint += aa(x - .14 - lw * i, .06) * step(.62, fract(al / 9.)) * open; if (lanes > 1.5) paint += aa(x - .14 - lw * lanes, .05) * open * .8;
      float zeb = step(1.2, end) * step(end, 4.4); paint += zeb * smoothstep(.5 + fwidth(ax), .5 - fwidth(ax), abs(fract(ax / 1.15) - .5) * 2.) * step(x, hw - .7);
      float arrive = da < db ? -ax : ax; paint += aa(end - 5.6, .20) * step(.2, -arrive) * step(x, hw - .5); // stop line on the arriving (left) side
      paint *= .55 + .45 * smoothstep(.28, .5, vn(p * 3.1) * .6 + grit * .4); alb = mix(alb, vec3(.42, .43, .42), clamp(paint, 0., 1.)); rough = mix(rough, .30, clamp(paint, 0., 1.));
    }
  } else if (kind == 2) { // paving: vK.y = district
    float big = vK.y < .5 ? .62 : vK.y < 1.5 ? 1.1 : 3.6; vec2 g = p / big; g.x += vK.y < .5 ? .5 * mod(floor(g.y), 2.) : 0.; vec2 i = floor(g), f = fract(g), w = fwidth(g) + .02; float seam = max(smoothstep(w.x * 1.5, 0., min(f.x, 1. - f.x)), smoothstep(w.y * 1.5, 0., min(f.y, 1. - f.y))) * smoothstep(90., 25., dist);
    alb = (vK.y < .5 ? vec3(.105, .092, .085) : vK.y < 1.5 ? vec3(.085, .090, .100) : vec3(.072, .070, .066)) * (.72 + .45 * h21(i) + .25 * n1); alb *= 1. - .55 * seam; rough = .50 + .2 * h21(i + 4.); pud = fbm(p * .13 + 30.) * .86; spec = .8;
  } else { alb = vec3(.13, .132, .135) * (.8 + .3 * n2); rough = .6; pud = 0.; spec = .4; } // kerb stones
  float wet = uWet, pool = smoothstep(.76 - .15 * wet, .86 - .15 * wet, pud) * wet * step(.5, n.y); rough = mix(mix(rough + .25, rough, wet), .02, pool); alb *= mix(1., .62, wet); alb *= 1. - .35 * pool;
  // small bumps, rain rings
  vec2 bump = (vec2(vn(p * 11.), vn(p * 11. + 50.)) - .5) * .030 * (1. - pool) * near; if (uRain > .01 && dist < 45. && n.y > .5) bump += ripples(p, uTime * 1.5) * (.030 + .075 * pool) * smoothstep(38., 6., dist) * uFx;
  if (pool > 0.) bump += (vec2(vn(p * 1.1 + uTime * .5), vn(p * 1.1 - uTime * .4 + 9.)) - .5) * .012 * pool;
  vec3 N = normalize(n + vec3(bump.x, 0., bump.y)); float sh = shadow(vW + n * .02);
  // contact shade under the player's car
  vec2 cd = p - uCar.xz; cd = vec2(cd.x * uCarS.w - cd.y * uCarS.z, cd.x * uCarS.z + cd.y * uCarS.w); vec2 bd = abs(cd) - uCarS.xy; float ao = 1. - .88 * smoothstep(.42, -.22, length(max(bd, 0.)) + min(max(bd.x, bd.y), 0.)) * step(abs(vW.y - uCar.y), 1.);
  vec3 L = lightAt(vW, n); vec3 col = alb * L * mix(.45, 1., sh) * ao * 1.5;
  // tail lamps on the road behind the car
  float tz = -cd.y - uCarS.y; col += alb * uTail.rgb * 9. * exp(-cd.x * cd.x * .55) * smoothstep(-.3, .5, tz) * exp(-max(tz, 0.) * .55);
  // the mirror: the glowing city drawn upside down, read back smeared by the rough road
  float c = max(dot(-rd, N), 0.), F = mix(.045, 1., pow(1. - c, 4.2)); vec3 R = reflect(rd, N); vec3 ref = vec3(0.);
  vec3 dull = cityLight(vW + vec3(R.x, 0., R.z) * 5., vec3(0.), 3.) * .42 + uSky * .9;
  if (uReflOn > .5 && uFx > .5) {
    vec4 rp = uReflM * vec4(vW, 1.); vec2 ruv = rp.xy / rp.w + vec2(bump.x, bump.y * 1.6) * vec2(.55, .9) * (1. - .5 * smoothstep(10., 80., dist)); float off = abs(dot(uReflP.xyz, vW) + uReflP.w), ok = exp(-off * 1.5) * step(.5, n.y);
    float spread = rough * .16, j = ign(gl_FragCoord.xy + 3.), lod = rough * 4.2;
    if (pool > .95) ref = textureLod(uRefl, ruv, .0).rgb; else { float ws = 0.; for (int i = 0; i < 6; i++) { float t = (float(i) + j) / 6., w = 1. - .62 * t; ref += textureLod(uRefl, ruv + vec2((h11(float(i) + j * 9.) - .5) * rough * .012, -(t - .28) * spread), lod).rgb * w; ws += w; } ref /= ws; }
    ref = mix(dull, ref, ok);
  } else ref = dull;
  col += ref * F * spec * mix(mix(.10, .78, wet), 1., pool) * mix(.8, 1., sh) * mix(1., ao, .75);
  gl_FragColor = vec4(fog(col, vW), 1.);
}` });

// ------------------------------------------------------------------ river
export const waterMat = () => material({
  uniforms: { uRefl: U.uRefl, uReflM: U.uReflM }, vs: /* glsl */`varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fs: /* glsl */`
uniform sampler2D uRefl; uniform mat4 uReflM; varying vec3 vW;
void main() {
  vec3 q = vW - uCam; float d = length(q); vec3 rd = q / d; vec2 p = vW.xz, flow = vec2(0., uTime * 1.1); float fade = smoothstep(420., 40., d), falls = smoothstep(-560., -735., vW.z) * step(abs(vW.x - 250.), 90.);
  vec2 a = vec2(vn(p * .35 - flow * .35), vn(p * .35 + 40. - flow * .4)) - .5, b = vec2(vn(p * 1.5 - flow * 1.6), vn(p * 1.5 + 9. - flow * 1.4)) - .5; vec3 n = normalize(vec3((a.x * .55 + b.x * .45) * (.20 + .5 * falls), 1., (a.y * .55 + b.y * .45) * (.20 + .5 * falls)) * vec3(fade, 1., fade));
  float F = .03 + .97 * pow(1. - max(dot(-rd, n), 0.), 4.); vec3 R = reflect(rd, n); vec4 rp = uReflM * vec4(vW, 1.); vec2 ruv = rp.xy / rp.w + n.xz * vec2(.10, .30); vec3 r = cityLight(vW + vec3(R.x, 0., R.z) * 26., vec3(0.), 4.) * .55 + uSky * 1.4;
  if (uReflOn > .5 && uFx > .5 && rp.w > 0.) { vec3 s = vec3(0.); for (int i = 0; i < 4; i++) s += textureLod(uRefl, ruv + vec2(0., -(float(i) - 1.) * .030), 2.).rgb; r = mix(r, s * .25, .8); }
  vec3 col = vec3(.004, .010, .013) + cityLight(vW, vec3(0.), 4.) * .020 + r * F; float foam = falls * smoothstep(.42, .80, vn(p * .5 - flow * 1.5) * .6 + vn(p * 1.7 - flow * 2.) * .4 + falls * .22); col += foam * vec3(.30, .55, .75) * (.2 + cityLight(vW, vec3(0.), 3.));
  gl_FragColor = vec4(fog(col, vW), 1.);
}` });

// ------------------------------------------------------------------ cliff and waterfall
export const rockMat = () => material({
  side: THREE.DoubleSide, vs: /* glsl */`varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fs: /* glsl */`
varying vec3 vW, vN;
void main() { vec3 n = normalize(vN); float u = vW.x + vW.z, a = vn(vec2(u * .10, vW.y * .34)), b = vn(vec2(u * .5, vW.y * 1.1)); n = normalize(n + vec3(a - .5, b - .5, a - b) * .9); vec3 alb = mix(vec3(.060, .064, .072), vec3(.11, .105, .10), a) * (.6 + .7 * b); alb = mix(alb, vec3(.030, .055, .026), smoothstep(.45, .8, n.y + a * .3));
  vec3 L = textureLod(uGlow, guv(vW.xz + vec2(0., 14.)), 3.).rgb * exp(-max(vW.y - 4., 0.) * .019) * 4.2 + uSky * 1.6 * (.6 + .4 * n.y) + uFlash * vec3(.5, .6, 1.) * .8; gl_FragColor = vec4(fog(alb * L * 1.5 + alb * .12 * uSky, vW), 1.); }` });
export const fallMat = () => material({
  transparent: true, premul: true, side: THREE.DoubleSide, vs: /* glsl */`varying vec3 vW; varying vec2 vU; void main() { vW = position; vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fs: /* glsl */`
varying vec3 vW; varying vec2 vU;
void main() { float t = uTime, x = vU.x * 60., y = vU.y; float drop = y * 5. + t * 1.15 + y * y * 2.; float s = vn(vec2(x * 1.1, drop * 2.2)) * .5 + vn(vec2(x * 3.3, drop * 5.)) * .32 + vn(vec2(x * 8., drop * 9.)) * .18; float edge = smoothstep(0., .07, vU.x) * smoothstep(1., .93, vU.x); float w = smoothstep(.26, .72, s + .12 * (1. - y)) * edge;
  vec3 blue = mix(vec3(.10, .42, .95), vec3(.45, .80, 1.), s); vec3 c = blue * (.55 + 1.5 * s * s) * (.35 + .9 * exp(-y * 2.2) + .35 * exp(-(1. - y) * 5.)) * 1.25; float a = clamp(w * 1.1 + .25 * edge, 0., 1.); gl_FragColor = vec4(fog(c, vW) * a, a); }` });

// ------------------------------------------------------------------ sky: moving clouds lit from below by the city, a moon, and slow change through the night
export const skyMat = () => material({
  side: THREE.BackSide, depthWrite: false, uniforms: { uCloud: { value: .75 }, uMoon: { value: new THREE.Vector3(-.5, .45, -.74).normalize() } }, vs: /* glsl */`varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 1000., 1.); gl_Position = p.xyww; }`, fs: /* glsl */`
uniform float uCloud; uniform vec3 uMoon; varying vec3 vD;
void main() {
  vec3 d = normalize(vD); float e = max(d.y, 0.); vec3 dusk = mix(vec3(.20, .055, .13), vec3(.030, .035, .10), smoothstep(0., .35, e)), night = mix(vec3(.030, .036, .062), vec3(.006, .009, .022), smoothstep(0., .5, e)), dawn = mix(vec3(.06, .13, .17), vec3(.012, .030, .060), smoothstep(0., .45, e));
  vec3 c = uDusk < 1. ? mix(dusk, night, smoothstep(0., 1., uDusk)) : mix(night, dawn, smoothstep(1., 2., uDusk)); float m = max(dot(d, uMoon), 0.); vec2 p = d.xz / (d.y + .16) * 1.35; float t = uTime * .02; float a = fbm(p * 1.1 + t), b = fbm(p * 2.3 - t * 1.7 + a * 1.4); float cl = smoothstep(.62 - uCloud * .42, .95 - uCloud * .25, a * .6 + b * .55);
  c += vec3(.75, .82, 1.) * (smoothstep(.99962, .99975, m) * 3. + pow(m, 900.) * .35 + pow(m, 40.) * .035) * (1. - cl * .92); if (cl < .9) { vec2 s = floor(d.xz / (d.y + .3) * 190.); c += step(.9972, h21(s)) * (1. - cl) * .5 * smoothstep(.1, .5, e) * h21(s + 3.); }
  vec3 under = mix(vec3(.085, .040, .075), vec3(.018, .022, .040), smoothstep(.02, .55, e)); under *= 1. + .5 * sin(atan(d.z, d.x) * 2. + 1.); c = mix(c, under * (.45 + 1.1 * b), cl * .90); c += uFlash * (cl * b * 1.6 + .15) * vec3(.50, .58, 1.);
  vec3 far = uCam + d * 1500.; vec4 f = fogAt(far); float hz = uFx > .5 ? mix(1., 1. - smoothstep(0., .16, d.y), 1.) : 0.; c = mix(c, f.rgb, hz * .92); gl_FragColor = vec4(c, 1.);
}` });

// ------------------------------------------------------------------ baking the glow map: one soft splash per light, added together
export const splashMat = () => material({
  add: true, transparent: true, depthTest: false, vs: VS_INST + /* glsl */`varying vec2 vU; varying vec3 vC;
void main() { // iA = x, z, turn, strength   iB = half size along, out   iC = colour
  vec2 k = aOff.xy * iB.xy * 2.6; float c = cos(iA.z), s = sin(iA.z); vec2 w = vec2(c * k.x + s * k.y, -s * k.x + c * k.y) + iA.xy; vU = aOff.xy * 2.6; vC = iC.rgb * iA.w; gl_Position = vec4(guv(w) * 2. - 1., 0., 1.); }`,
  fs: /* glsl */`varying vec2 vU; varying vec3 vC; void main() { float r = dot(vU, vU); float f = pow(1. + r * 1.15, -1.6) - .052; gl_FragColor = vec4(vC * max(f, 0.), 0.); }` });
