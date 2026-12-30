// The sea all round the island: how high the water is anywhere, swimming, floating, and being carried along.
// The island's edge is a cliff, and the sea's a long way down: fall in and you're done for (see rounds.js).
// But a tsunami floods the island itself: in that water you wade, or swim (you float with your head up,
// paddle along slowly, and Space kicks you up out of it, onto a rock or a roof). Stay under too long, though,
// and you drown. A ragdoll knocked limp in the water bobs about on the surface.
// The disasters move the water about (see disasters.js): a tsunami's wave rolls right over the island, a storm
// surge raises the sea. Wherever the water is moving, it carries everyone in it along. Get carried too far
// out to sea and you're lost.
'use strict';
const SEA = {
  base: -4,        // the sea's height when it's calm (well down the cliffs)
  level: -4,       // its height now (a surge raises it; the sea pulling back before a tsunami lowers it)
  top: 10,         // (nothing's ever wetter than this high: so most points can skip the water check)
  ts: null,        // a tsunami's wave: { dx, dz (which way it's rolling), front (how far along it is), h (how high), tail }
  flow: V3(),      // a steady current everywhere (the storm's)
  waves: 1,        // how rough the little waves are
  t: 0,
};
const SWIM_DEPTH = 1.15;   // (how far under the surface your feet are while you swim)
const SEABED = -14;        // (the sea floor, well down)
const LOST_AT_SEA = 22;    // (this far out from the island and you're lost at sea: see disasters.js)

// the little waves (the same sums in the water's shader, below)
const ripple = (x, z, t) => SEA.waves * (0.07 * Math.sin(0.55 * x + 1.1 * t) + 0.05 * Math.sin(0.7 * z - 0.9 * t + 1.3) + 0.03 * Math.sin(1.3 * (x + z) + 1.7 * t));
// a tsunami's wave at (x, z): s is how far ahead of its front you are (below 0: it's already gone past)
function tsunamiBump(x, z) {
  const T = SEA.ts;
  if (!T) return 0;
  const s = x * T.dx + z * T.dz - T.front;
  // (far out it sinks away to nothing: so it rises up out of the sea as it comes, and has no ends. Same as the shader)
  const r = Math.hypot(x, z - 2), fade = r < 95 ? 1 : r > 150 ? 0 : 1 - (t => t * t * (3 - 2 * t))((r - 95) / 55);
  if (s > 0) return fade * T.h * Math.exp(-(s * s) / 6);   // (the steep face in front)
  const f = T.flood * T.tail;
  return fade * (f + (T.h - f) * Math.exp(s / 6));   // (and a great flood of water behind it, slowly going down)
}
// how high the water's surface is at (x, z)
function waterH(x, z) { return SEA.level + ripple(x, z, SEA.t) + tsunamiBump(x, z); }

// which way the water's flowing at (x, z), and how fast (m/s), into out
function currentAt(x, z, out) {
  out.copy(SEA.flow);
  const T = SEA.ts;
  if (T) {
    const s = x * T.dx + z * T.dz - T.front;
    // (right at the wave's front it's a torrent; behind it, a strong flow, dying away; once it's going
    // back out, it drags everything back out to sea with it)
    const k = s > 3 ? 0 : s > -6 ? 15 : 15 * Math.exp((s + 6) / 12);
    out.x += T.dx * (k * T.push - T.back * 3); out.z += T.dz * (k * T.push - T.back * 3);
  }
  return out;
}

// ---------------------------------------------------------------- you, in the water
// (each frame, after you've moved) the water carries you along
const _cur = V3();
function waterCurrent(pos, dt) {
  const w = waterH(pos.x, pos.z), deep = w - pos.y;
  if (deep < 0.3) return;
  currentAt(pos.x, pos.z, _cur);
  const k = P.swim ? 1 : clamp((deep - 0.3) / 0.8, 0, 1) * 0.75;   // (wading: it pulls at your legs; swimming: it takes you)
  pos.x += _cur.x * k * dt; pos.z += _cur.z * k * dt;
}
// (each frame) deep enough to swim? float with your head up; feet back on the bottom? walk
function swimming(g, dt) {
  const w = waterH(P.pos.x, P.pos.z), deep = w - P.pos.y;
  P.wade = P.onGround && deep > 0.35;
  if (P.onGround) {
    if (deep > SWIM_DEPTH + 0.15) { P.swim = true; P.onGround = false; }   // (walked out of your depth)
    else return;
  }
  if (!P.swim) { if (deep > SWIM_DEPTH * 0.6 && P.vel.y <= 0) P.swim = true; else return; }   // (fell in: splash)
  if (deep < SWIM_DEPTH * 0.4 && P.vel.y > 0) { P.swim = false; return; }   // (kicked up out of it: falling again)
  if (g > P.pos.y - 0.05 && deep < SWIM_DEPTH + 0.15) { P.swim = false; P.onGround = true; P.pos.y = Math.max(P.pos.y, g); P.vel.y = 0; return; }   // (touched the bottom)
  // bob to the surface
  const want = w - SWIM_DEPTH;
  P.vel.y += ((want - P.pos.y) * 30 - P.vel.y * 8) * dt;
  P.vel.y = clamp(P.vel.y, -6, 4);
  if (!P.splashT || P.splashT < 0) { if (Math.hypot(P.vel.x, P.vel.z) > 1) { fxSplash(V3(P.pos.x, w, P.pos.z), 0.4); } P.splashT = 0.35; }
  P.splashT -= dt;
}
// treading water: arms sweeping out and round (breaststroke), legs kicking behind
const _swf = V3(), _swr = V3();
function swimPose(goal, dt) {
  if (!P.swim) return;
  const t = performance.now() / 1000, moving = Math.hypot(P.vel.x, P.vel.z) > 0.5, sp = moving ? 6 : 3.5;
  fwdOf(P.yaw, _swf); rightOf(P.yaw, _swr);
  // (lean forward into it as you swim along)
  if (moving) { goal[0].addScaledVector(_swf, 0.25 * S); goal[1].addScaledVector(_swf, 0.12 * S); goal[2].addScaledVector(_swf, 0.12 * S); }
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, ph = t * sp, sh = goal[1 + i];
    const out = (0.35 + 0.2 * Math.sin(ph)) * S, fwd = (0.3 + 0.25 * Math.cos(ph)) * S;
    goal[5 + i].copy(sh).addScaledVector(_swr, s * out).addScaledVector(_swf, fwd).y -= 0.12 * S;
    goal[3 + i].copy(sh).addScaledVector(_swr, s * out * 0.6).addScaledVector(_swf, fwd * 0.45).y -= 0.08 * S;
    const kick = Math.sin(t * sp * 1.6 + i * Math.PI) * 0.12 * S;
    goal[11 + i].addScaledVector(_swf, -0.25 * S + kick).y += 0.15 * S;
    goal[9 + i].addScaledVector(_swf, -0.1 * S + kick * 0.5).y += 0.05 * S;
  }
}

// ---------------------------------------------------------------- ragdolls and rocks, in the water
// The push of the water (and of whatever disaster's going on: see disasters.js) on one point of a body or a
// rock, as an acceleration, into out. v: how fast that point's going (m/s). float: how much it floats (0 for
// a ragdoll on its feet, whose muscles keep it up anyway; 1 for a limp one; a rock sinks)
const _wc = V3();
function envAccel(p, v, float, out) {
  out.set(0, 0, 0);
  if (p.y < SEA.top) {
    const w = waterH(p.x, p.z);
    if (p.y < w) {
      currentAt(p.x, p.z, _wc);
      const drag = 2.2;
      out.x += (_wc.x - v.x) * drag; out.y += -v.y * drag * 1.5; out.z += (_wc.z - v.z) * drag;
      out.y += G * 1.35 * float * clamp((w - p.y) / 0.35, 0, 1);   // (floats up to the surface)
    }
  }
  disasterAccel(p, v, float, out);   // (a tornado, the quake: see disasters.js)
  return out;
}

// ---------------------------------------------------------------- the water you see
// A big sheet of water round the island, rippling, rising and falling with the disasters (the same sums as
// waterH, in the shader), and far out, a flat one to the horizon. It's clear turquoise over the sand, and goes
// a deep blue where it's deep, with white foam where it laps at the beach: for that it looks up how high the
// ground is under it, from a picture of the island's heights (made once, below).
let oceanNear = null, oceanFar = null, heightTex = null;
const OCEAN_U = {
  time: { value: 0 }, level: { value: SEA.base }, waves: { value: 1 },
  tsOn: { value: 0 }, noShore: { value: 0 }, tsDir: { value: new THREE.Vector2(1, 0) }, tsFront: { value: 0 }, tsH: { value: 0 }, tsTail: { value: 0 }, tsFlood: { value: 0 },
  hTex: { value: null }, hMin: { value: new THREE.Vector2() }, hSize: { value: new THREE.Vector2(1, 1) },
  shallow: { value: col(0x5ff2dc) }, mid: { value: col(0x29a8ea) }, deep: { value: col(0x1877d6) }, foam: { value: col(0xffffff) }, dark: { value: 0 },
  sky: { value: col(0xbfe9ff) }, sunDir: { value: SUN_DIR.clone().normalize() },
  fogColor: { value: HORIZON }, fogNear: { value: 60 }, fogFar: { value: 220 },
};
const OCEAN_VS = `
  uniform float time, level, waves, tsOn, tsFront, tsH, tsTail, tsFlood; uniform vec2 tsDir;
  varying vec3 vW; varying float vFog;
  float bump(vec2 p) {
    if (tsOn < 0.5) return 0.0;
    float s = dot(p, tsDir) - tsFront;
    float f = tsFlood * tsTail;
    float fade = 1.0 - smoothstep(95.0, 150.0, length(p - vec2(0.0, 2.0)));   // (it rises up out of the sea far off, and its ends sink away: no broken edges)
    return fade * (s > 0.0 ? tsH * exp(-(s * s) / 6.0) : f + (tsH - f) * exp(s / 6.0));
  }
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    w.y = level + waves * (0.07 * sin(0.55 * w.x + 1.1 * time) + 0.05 * sin(0.7 * w.z - 0.9 * time + 1.3) + 0.03 * sin(1.3 * (w.x + w.z) + 1.7 * time)) + bump(w.xz);
    vW = w.xyz;
    vec4 mv = viewMatrix * w;
    vFog = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const OCEAN_FS = `
  uniform float noShore;
  uniform float time, level, waves, dark, fogNear, fogFar, tsOn, tsFront, tsH, tsTail, tsFlood; uniform vec2 tsDir;
  uniform sampler2D hTex; uniform vec2 hMin, hSize;
  uniform vec3 shallow, mid, deep, foam, fogColor, sky, sunDir;
  varying vec3 vW; varying float vFog;
  float bump(vec2 p) {
    if (tsOn < 0.5) return 0.0;
    float s = dot(p, tsDir) - tsFront;
    float f = tsFlood * tsTail;
    float fade = 1.0 - smoothstep(95.0, 150.0, length(p - vec2(0.0, 2.0)));   // (it rises up out of the sea far off, and its ends sink away: no broken edges)
    return fade * (s > 0.0 ? tsH * exp(-(s * s) / 6.0) : f + (tsH - f) * exp(s / 6.0));
  }
  // the surface's height: the same waves as the physics, plus smaller ones you only see (for the light on it)
  float surf(vec2 p) {
    float big = waves * (0.07 * sin(0.55 * p.x + 1.1 * time) + 0.05 * sin(0.7 * p.y - 0.9 * time + 1.3) + 0.03 * sin(1.3 * (p.x + p.y) + 1.7 * time));
    float small = (0.5 + 0.5 * waves) * (0.03 * sin(1.9 * p.x - 0.6 * p.y + 2.3 * time) + 0.022 * sin(-1.2 * p.x + 2.4 * p.y + 2.9 * time) + 0.012 * sin(3.7 * p.x + 3.1 * p.y - 3.4 * time) + 0.008 * sin(-4.6 * p.x + 2.2 * p.y + 4.1 * time));
    return big + small + bump(p);
  }
  void main() {
    vec2 uv = (vW.xz - hMin) / hSize;
    float ground = -8.0, offEdge = 6.0;
    if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) { vec4 h = texture2D(hTex, uv); ground = h.r * 16.0 - 8.0; offEdge = h.b * 6.0; }
    float d = vW.y - ground;   // how deep it is here
    // cartoon water: flat bands of colour, not shading. Turquoise by the shore, then blue, then a deep blue out
    // from the cliffs (each band's edge wobbling a little)
    float wob = 0.07 * sin(vW.x * 2.3 + time * 1.7) * sin(vW.z * 2.1 - time * 1.3);
    float far = offEdge + 0.4 * sin(vW.x * 0.3 + time * 0.5) * sin(vW.z * 0.27 - time * 0.4);
    vec3 c = d < 1.2 + wob ? shallow : mid;
    c = mix(c, deep, step(3.0, far) * step(2.0, d));
    // (under a tsunami's wave and its flood: just even sea, no shore bands or shore foam showing through it)
    float tsK = smoothstep(0.6, 1.6, bump(vW.xz));
    c = mix(c, mid, tsK);
    // (the swell's tops, a slightly lighter band)
    float h0 = surf(vW.xz);
    c = mix(c, mix(c, shallow, 0.35), step(0.1, h0 - level) * step(1.5, d));
    // white cartoon wave lines drifting along: short curved dashes
    vec2 q = vW.xz * vec2(0.16, 0.32) + vec2(time * 0.15, 0.0);
    float row = floor(q.y), fy = fract(q.y + 0.15 * sin(q.x * 3.0 + row * 1.7 + time * 0.8)) - 0.5;
    float seg = fract(q.x + row * 0.37 + 0.1 * sin(row * 3.1));
    float dash = step(abs(fy), 0.035) * step(seg, 0.3) * step(0.6, fract(sin(row * 12.9898 + floor(q.x + row * 0.37) * 78.233) * 43758.5453));
    c = mix(c, foam, dash * 0.85 * step(1.0, d) * (1.0 - smoothstep(25.0, 55.0, vFog)));   // (only near: far off they'd just be speckle)
    // foam where it laps at the shore, and a second line just out from it
    // (during a tsunami, none of this white at the land's edge: the user's call)
    float shoreK = 1.0 - noShore;
    c = mix(c, foam, step(d, 0.16 + wob) * shoreK);
    float ring = 0.5 + 0.12 * sin(time * 1.2) + wob;
    c = mix(c, foam, step(abs(d - ring), 0.05) * shoreK);
    // (and white water breaking at the foot of the cliffs, two lines of it: even in a tsunami, the user's call)
    float br = 0.55 + 0.35 * sin(vW.x * 1.3 + time * 2.0) * sin(vW.z * 1.1 - time * 1.6);
    c = mix(c, foam, step(offEdge, br) * step(0.001, offEdge));
    c = mix(c, foam, step(abs(offEdge - br - 0.5), 0.07) * step(0.001, offEdge));
    // (a tsunami: white caps breaking all along its crest, ragged, churning, and foam streaking down its back.
    // The user's call)
    if (tsOn > 0.5) {
      float s = dot(vW.xz, tsDir) - tsFront, along = dot(vW.xz, vec2(-tsDir.y, tsDir.x));
      float lump = 0.55 * sin(along * 0.9 + time * 3.1) + 0.35 * sin(along * 2.3 - time * 4.7) + 0.25 * sin(along * 5.1 + s * 2.0 + time * 6.0);
      // (the cap: a lumpy band over the top, curling a little down its face, with blobs of foam just behind it)
      float cap = step(s, 0.45 + 0.3 * lump) * step(-0.9 + 0.3 * lump, s);   // (a thin white cap: smaller, the user's call)
      float blob = sin(along * 2.6 + s * 1.9 - time * 2.0) * sin(along * 1.3 - s * 2.7 + time * 1.4);
      float trail = step(0.75, blob) * step(-3.0 + lump, s) * step(s, -1.2);
      float hi = smoothstep(0.6, 1.5, tsH) * (1.0 - smoothstep(95.0, 140.0, length(vW.xz - vec2(0.0, 2.0))));
      c = mix(c, foam, max(cap, trail * 0.9) * hi);
    }
    c *= 1.0 - dark * 0.55;   // (under a storm)
    float a = mix(0.7, 1.0, smoothstep(0.0, 2.5, d));
    gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogNear, fogFar, vFog)), a);
  }`;
function buildOcean() {
  // the picture of the island's heights (the ground's height at each spot, -8 to 8 m, in the red)
  const I = ISLE, cell = 0.5, x0 = I.x0, z0 = I.z0, w = Math.ceil((I.nx - 1) * I.cell / cell), h = Math.ceil((I.nz - 1) * I.cell / cell);
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
    const D = islandD(x, z), g = D < 0 ? terrainH(x, z) : SEABED;   // (past the edge: it drops away)
    data[(j * w + i) * 4] = clamp(Math.round((g + 8) / 16 * 255), 0, 255);
    data[(j * w + i) * 4 + 2] = clamp(Math.round(Math.max(0, D) / 6 * 255), 0, 255);   // (how far out from the cliffs: for the foam at their feet)
    data[(j * w + i) * 4 + 3] = 255;
  }
  heightTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter; heightTex.needsUpdate = true;
  OCEAN_U.hTex.value = heightTex; OCEAN_U.hMin.value.set(x0, z0); OCEAN_U.hSize.value.set(w * cell, h * cell);

  const m = new THREE.ShaderMaterial({ uniforms: OCEAN_U, vertexShader: OCEAN_VS, fragmentShader: OCEAN_FS, transparent: true, depthWrite: false });
  const NS = PHONE ? 200 : 340, near = new THREE.PlaneGeometry(320, 320, NS, NS); near.rotateX(-Math.PI / 2);
  oceanNear = new THREE.Mesh(near, m); oceanNear.position.set(0, 0, 2); oceanNear.renderOrder = 1; oceanNear.frustumCulled = false;
  scene.add(oceanNear);
  // (far out: a ring round the near sheet, out to the horizon)
  const far = new THREE.RingGeometry(158, 1200, 64, 1); far.rotateX(-Math.PI / 2);
  oceanFar = new THREE.Mesh(far, m);   // (the same water: so there's no line where they meet)
  oceanFar.position.set(0, 0, 2); oceanFar.frustumCulled = false;
  scene.add(oceanFar);
  // the sea floor, far below (sandy), so looking down into the deep isn't looking at nothing
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(440, 440).rotateX(-Math.PI / 2), toonM({ color: col(0xc9b27a) }));
  bed.position.set(0, SEABED, 2); scene.add(bed);
}
function updateOcean(dt) {
  SEA.t += dt;
  const U = OCEAN_U, T = SEA.ts;
  U.time.value = SEA.t; U.level.value = SEA.level; U.waves.value = SEA.waves;
  U.tsOn.value = T ? 1 : 0; U.noShore.value = SEA.noShore ? 1 : 0;
  if (T) { U.tsDir.value.set(T.dx, T.dz); U.tsFront.value = T.front; U.tsH.value = T.h; U.tsTail.value = T.tail; U.tsFlood.value = T.flood; }
}

// a splash: white drops thrown up from the surface (s: how big)
function fxSplash(pos, s = 1) {
  for (let i = 0; i < Math.round(5 * s + 2); i++) {
    fxPart('drop', pos, { life: rand(0.35, 0.6), vel: V3(rand(-1, 1) * 2 * s, rand(2, 4.5) * Math.sqrt(s), rand(-1, 1) * 2 * s), grav: 12, s0: rand(0.6, 1) * Math.min(1.6, 0.6 + s * 0.4), s1: 0.2 });
  }
}
