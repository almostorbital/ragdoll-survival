// BLIZZARD: a freezing white-out, with icy gusts. Everything in it is there for a reason:
//   THE COLD     out in it, you freeze (frost creeps in round the screen, your breath shows) and then it hurts.
//                The only way to keep warm: a fire.
//   FIRE         there's none to start with: light wood yourself (a bomb going off by it, or anything already
//                burning). In the cold, wood burns fast, and one piece hardly warms you: it takes a pile, kept
//                fed, plank after plank. Drop wood on the fire (or on its embers, still glowing a while after)
//                to keep it going.
//   THE WIND     gusts blow loose things and you about, and blow out a small fire that's out in the open.
//                Build a wall upwind of your fire (or keep it big) and it stays lit.
//   THE SNOW     piles up deep, layer on layer, slowing you right down. It drifts: banked up against the
//                cliffs, trees and rocks, in long ridges across the wind. Shelter in the lee of a big drift and
//                the wind can't reach you. Everyone leaves tracks in it (snowed over again slowly).
//   THE ICE      the sea freezes over: you can walk out on it, and out there, frozen into it, is driftwood:
//                more fuel for the fire. When the blizzard ends it melts: don't be out on it then.
'use strict';

const SNOW = { on: false, depth: 0, slow: 0, fog: 0, ice: 0, frozen: false, iceY: -4, sheet: null, data: null, tex: null, W: 0, D: 0, x0: 0, z0: 0, sx: 0, sz: 0, dirty: false };
const EMBERS = [];
ME.warm = 100;
const SNOW_MAX = 0.55;   // (how deep it gets, on the flat: drifts are up to twice that)

// ---------------------------------------------------------------- the snow lying on the ground
// A white sheet over the whole island, raised off the ground by however deep the snow is. Its map over the
// island (a texel every 12 cm): red, how trodden down the snow is there; green, how deep it's drifted.
const SNOW_TEXEL = 0.12;
function buildSnowSheet() {
  const lg = ISLE.lawnGeo; if (!lg) return;
  const I = ISLE, x0 = I.x0 - 1, z0 = I.z0 - 1, sx = (I.nx - 1) * I.cell + 2, sz = (I.nz - 1) * I.cell + 2;
  const W = Math.ceil(sx / SNOW_TEXEL), D = Math.ceil(sz / SNOW_TEXEL);
  Object.assign(SNOW, { W, D, x0, z0, sx, sz, data: new Uint8Array(W * D * 4) });
  SNOW.tex = new THREE.DataTexture(SNOW.data, W, D, THREE.RGBAFormat);
  SNOW.tex.magFilter = SNOW.tex.minFilter = THREE.LinearFilter; SNOW.tex.needsUpdate = true;
  // (the same web of triangles as the lawn, each cut in four for finer prints, and up on the plateaus' tops
  // too; steep bits (cliffs) left bare)
  const src = lg.attributes.position, idx = lg.index.array, xs = [], ids = [], mid = new Map();
  for (let i = 0; i < src.count; i++) xs.push(src.getX(i), src.getZ(i));
  const half = (a, b) => { const key = a < b ? a * 1e6 + b : b * 1e6 + a; let m = mid.get(key); if (m === undefined) { m = xs.length / 2; xs.push((xs[a * 2] + xs[b * 2]) / 2, (xs[a * 2 + 1] + xs[b * 2 + 1]) / 2); mid.set(key, m); } return m; };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = half(a, b), bc = half(b, c), ca = half(c, a);
    ids.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const pos = new Float32Array(xs.length / 2 * 3);
  for (let i = 0; i < xs.length / 2; i++) { const x = xs[i * 2], z = xs[i * 2 + 1]; pos[i * 3] = x; pos[i * 3 + 1] = terrainH(x, z); pos[i * 3 + 2] = z; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ids);
  g.computeVertexNormals();
  const n = g.attributes.normal, fl = new Float32Array(n.count);
  for (let i = 0; i < n.count; i++) fl[i] = n.getY(i);
  g.setAttribute('sflat', new THREE.BufferAttribute(fl, 1));
  const U = { trail: { value: SNOW.tex }, sMin: { value: new THREE.Vector2(x0, z0) }, sSize: { value: new THREE.Vector2(sx, sz) }, depth: { value: 0 }, texel: { value: new THREE.Vector2(1 / W, 1 / D) } };
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: TOON_RAMP });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform sampler2D trail; uniform vec2 sMin, sSize; uniform float depth; attribute float sflat; varying vec2 vSuv; varying float vFlat;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vSuv = (position.xz - sMin) / sSize; vFlat = sflat;
        vec4 tt = texture2D(trail, vSuv);
        transformed.y += depth * (0.25 + 1.75 * tt.g) * (1.0 - 0.85 * tt.r) - 0.03;`);
    sh.fragmentShader = 'uniform sampler2D trail; uniform vec2 texel; varying vec2 vSuv; varying float vFlat;\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (vFlat < 0.6) discard;
        float tr = texture2D(trail, vSuv).r;
        float tx = texture2D(trail, vSuv + vec2(texel.x, 0.0)).r - texture2D(trail, vSuv - vec2(texel.x, 0.0)).r;
        float tz = texture2D(trail, vSuv + vec2(0.0, texel.y)).r - texture2D(trail, vSuv - vec2(0.0, texel.y)).r;
        float gx = texture2D(trail, vSuv + vec2(texel.x * 4.0, 0.0)).g - texture2D(trail, vSuv - vec2(texel.x * 4.0, 0.0)).g;
        float gz = texture2D(trail, vSuv + vec2(0.0, texel.y * 4.0)).g - texture2D(trail, vSuv - vec2(0.0, texel.y * 4.0)).g;
        vec3 c = mix(vec3(0.92, 0.95, 1.0), vec3(0.5, 0.62, 0.86), tr * 0.9);   // (trodden: packed down, blue in its shadow)
        c *= 1.0 + clamp(tx * 1.6 + tz * 1.1, -0.5, 0.5) * 0.5;                 // (a print's walls: one lit, one shaded)
        c = mix(c, vec3(1.0), clamp(length(vec2(tx, tz)) * 2.0 - tr, 0.0, 1.0) * 0.25);   // (the snow pushed up round it)
        c *= 1.0 + clamp((gx * 0.8 + gz * 0.6) * 3.0, -0.25, 0.12);             // (the drifts' slopes: shaded on one side)
        c *= 0.96 + 0.04 * sin(vSuv.x * 900.0) * sin(vSuv.y * 700.0);
        diffuseColor.rgb = c;`);
  };
  const sheet = new THREE.Mesh(g, m);
  sheet.receiveShadow = true; sheet.frustumCulled = false; sheet.visible = false; sheet.userData.U = U;
  scene.add(sheet); SNOW.sheet = sheet;
}
const snowK = (x, z) => { if (!SNOW.data) return -1; const i = Math.floor((x - SNOW.x0) / SNOW_TEXEL), j = Math.floor((z - SNOW.z0) / SNOW_TEXEL); return i < 0 || j < 0 || i >= SNOW.W || j >= SNOW.D ? -1 : (j * SNOW.W + i) * 4; };
// how deep the snow is at (x, z), drifts and tracks and all
function snowDepthAt(x, z) {
  const k = snowK(x, z); if (k < 0 || !SNOW.depth) return 0;
  return SNOW.depth * (0.25 + 1.75 * SNOW.data[k + 1] / 255) * (1 - 0.85 * SNOW.data[k] / 255);
}
// the drifts (the green), for this blizzard's wind: long ridges across it, and banks against what's in its way
function makeDrifts(wind, r) {
  const D = SNOW.data, W = SNOW.W, wx = wind.x, wz = wind.z, ph = r() * 10, ph2 = r() * 10;
  const bumps = [];   // (banked up against things: [x, z, radius, how much])
  for (const T of TREES) bumps.push([T.x + wx * 0.8, T.z + wz * 0.8, (T.r || 1.5) + 1.8, 0.45]);
  for (const s of solids) if (!s.noGrab && s.rad > 0.6) bumps.push([s.c.x + wx * s.rad * 0.6, s.c.z + wz * s.rad * 0.6, s.rad + 1.6, 0.4]);
  for (let j = 0; j < SNOW.D; j++) for (let i = 0; i < W; i++) {
    const x = SNOW.x0 + i * SNOW_TEXEL, z = SNOW.z0 + j * SNOW_TEXEL, along = x * wx + z * wz, across = -x * wz + z * wx;
    let g = 0.3 + 0.16 * Math.sin(along * 0.42 + 1.8 * Math.sin(across * 0.11 + ph) + ph2) + 0.06 * Math.sin(across * 0.37 + along * 0.13);
    for (const M of MESAS) {   // (banked up against the plateaus' cliffs)
      const d = Math.hypot(x - M.x, z - M.z) - M.r;
      if (d > 0 && d < 4.5) g += 0.55 * (1 - d / 4.5) * (1 - d / 4.5);
    }
    for (const [bx, bz, br, bk] of bumps) {
      if (Math.abs(x - bx) > br || Math.abs(z - bz) > br) continue;
      const d = Math.hypot(x - bx, z - bz) / br; if (d < 1) g += bk * (1 - d * d);
    }
    D[(j * W + i) * 4 + 1] = Math.round(clamp(g, 0, 1) * 255);
  }
  SNOW.dirty = true;
}
// trample the snow at (x, z): a round print, r across, amt how hard (0 to 1)
function stampSnow(x, z, r, amt = 1) {
  if (!SNOW.data) return;
  const D = SNOW.data, W = SNOW.W, fx = (x - SNOW.x0) / SNOW_TEXEL, fz = (z - SNOW.z0) / SNOW_TEXEL, R = r / SNOW_TEXEL;
  const i0 = Math.max(0, Math.floor(fx - R)), i1 = Math.min(W - 1, Math.ceil(fx + R)), j0 = Math.max(0, Math.floor(fz - R)), j1 = Math.min(SNOW.D - 1, Math.ceil(fz + R));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const d = Math.hypot(i - fx, j - fz) / R; if (d > 1) continue;
    const v = Math.round(255 * amt * Math.min(1, (1 - d) * 2.5)), k = (j * W + i) * 4;
    if (v > D[k]) { D[k] = v; SNOW.dirty = true; }
  }
}
// (more snow coming down: tracks slowly fill back in)
function snowOverTracks(by) {
  const D = SNOW.data; if (!D) return;
  for (let k = 0; k < D.length; k += 4) if (D[k]) D[k] = Math.max(0, D[k] - by);
  SNOW.dirty = true;
}
function clearSnow() {
  if (SNOW.data) { SNOW.data.fill(0); SNOW.dirty = true; SNOW.tex.needsUpdate = true; }
  if (SNOW.sheet) SNOW.sheet.visible = false;
  SNOW.depth = 0; SNOW.slow = 0; SNOW.fog = 0; SNOW.ice = 0; SNOW.frozen = false; SNOW_U.value = 0;
  OCEAN_U.ice.value = 0;
}

// ---------------------------------------------------------------- the snowflakes
let flakes = null;
function makeFlakes() {
  const n = 4000, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const cx = cv.getContext('2d'), gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
  flakes = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.24, map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  flakes.frustumCulled = false; flakes.visible = false;
  flakes.userData.d = Array.from({ length: n }, () => [rand(-24, 24), rand(-2, 22), rand(-24, 24), rand(0, 6.28), rand(0.7, 1.3)]);
  scene.add(flakes);
}
function drawFlakes(dt, k, wind, t) {
  if (!flakes) makeFlakes();
  flakes.visible = k > 0.02; if (!flakes.visible) return;
  const p = flakes.geometry.attributes.position.array, c = cam.target, n = Math.floor(flakes.userData.d.length * k);
  flakes.userData.d.forEach((d, i) => {
    const j = i * 3;
    if (i >= n) { p[j] = p[j + 1] = p[j + 2] = -999; return; }
    d[1] -= dt * 2.6 * d[4];
    d[0] += (wind.x + Math.sin(t * 1.3 + d[3]) * 1.2) * dt; d[2] += (wind.z + Math.cos(t * 1.1 + d[3]) * 1.2) * dt;   // (swirling, and blown along)
    if (d[1] < -2) { d[1] += 24; d[0] = rand(-24, 24); d[2] = rand(-24, 24); }
    if (d[0] > 24) d[0] -= 48; else if (d[0] < -24) d[0] += 48;
    if (d[2] > 24) d[2] -= 48; else if (d[2] < -24) d[2] += 48;
    p[j] = c.x + d[0]; p[j + 1] = c.y + d[1]; p[j + 2] = c.z + d[2];
  });
  flakes.geometry.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- the fire: burning wood, and its embers
// (a piece of wood that burns away in the snow leaves embers glowing a while: drop more wood on, it catches)
const EMBER_T = 12;
function leaveEmbers(at) {
  if (!SNOW.on) return;
  const y = Math.max(onIsland(at.x, at.z) ? terrainH(at.x, at.z) : -99, SNOW.frozen ? SNOW.iceY : -99);
  if (at.y - y > 1.5) return;   // (up on something: they just fall away)
  const old = EMBERS.find(E => Math.hypot(E.x - at.x, E.z - at.z) < 0.8);
  if (old) { old.t = 0; return; }
  const light = new THREE.PointLight(0xff5a1a, 0, 6, 1.6); light.position.set(at.x, y + 0.4, at.z); scene.add(light);
  EMBERS.push({ x: at.x, y, z: at.z, t: 0, light });
}
function updateEmbers(dt) {
  for (let i = EMBERS.length - 1; i >= 0; i--) {
    const E = EMBERS[i]; E.t += dt;
    const k = 1 - E.t / EMBER_T;
    if (k <= 0) { scene.remove(E.light); EMBERS.splice(i, 1); continue; }
    E.light.intensity = (1 + 0.3 * Math.sin(E.t * 9)) * k;
    if (Math.random() < dt * 10 * k) fxPart('ember', V3(E.x + rand(-0.4, 0.4), E.y + 0.1, E.z + rand(-0.4, 0.4)), { life: 0.8, vel: V3(rand(-0.3, 0.3), rand(0.6, 1.5), rand(-0.3, 0.3)), grav: -0.3, s0: 0.3, s1: 0.05, color: Math.random() < 0.5 ? 0xff5a1a : 0xffb030 });
    if ((E.catchT = (E.catchT || 0) - dt) < 0) {   // (wood dropped on: it catches)
      E.catchT = 0.3;
      for (const o of props) if (woody(o) && !(o.fire > 0) && Math.hypot(o.c.x - E.x, o.c.z - E.z) < 0.6 + o.rad * 0.5 && o.c.y < E.y + 1.2) ignite(o);
      stampSnow(E.x, E.z, 1.1, 1);
    }
  }
}
// how warm the fires near (x, y, z) keep you: every burning piece adds a little (it takes a pile to keep warm)
function heatAt(x, y, z) {
  let heat = 0;
  for (const pr of props) if (pr.fire > 0 && !pr.gone) { const d = Math.hypot(pr.c.x - x, pr.c.z - z, Math.max(0, Math.abs(pr.c.y - y) - 1)); if (d < 4) heat += 0.35 * (1 - d / 4); }
  for (const T of TREES) if (T.fire > 0) { const d = Math.hypot(x - T.x, z - T.z); if (d < 5) heat += 0.9 * (1 - d / 5); }
  for (const E of EMBERS) { const d = Math.hypot(x - E.x, z - E.z); if (d < 2.5) heat += 0.12 * (1 - d / 2.5) * (1 - E.t / EMBER_T); }
  return heat;
}
// is this fire out in the open, for a gust to blow out? (a wall, a big rock, a drift or a hill just upwind of it
// shelters it; and a big fire, lots of wood burning together, won't go out)
const _bzp = V3();
function fireExposed(pr) {
  let pile = 0;
  for (const o of props) if (o.fire > 0 && !o.gone && o.c.distanceTo(pr.c) < 1.6) pile++;
  if (pile >= 4) return false;
  const y = pr.c.y + 0.2;
  for (let d = 0.6; d <= 3; d += 0.4) {
    const x = pr.c.x - WIND.dir.x * d, z = pr.c.z - WIND.dir.z * d;
    if ((onIsland(x, z) ? terrainH(x, z) + snowDepthAt(x, z) : -99) > y) return false;
    _bzp.set(x, y, z);
    for (const s of solids) if (!s.noGrab && Math.abs(s.c.x - x) < s.rad + 0.5 && Math.abs(s.c.z - z) < s.rad + 0.5 && obbContact(s, _bzp, 0.3) > 0) return false;
    for (const o of props) if (o !== pr && (o.nailed || o.group || o.mass >= 5) && Math.abs(o.c.x - x) < 1.6 && Math.abs(o.c.z - z) < 1.6 && obbContact(o, _bzp, 0.3) > 0) return false;
  }
  return true;
}
// a fire going out (blown out by the wind): a puff of smoke
function fireOut(pr) { pr.fire = 0; fxPart('puff', pr.c, { life: 0.8, s0: 0.6, s1: 1.4, vel: V3(WIND.dir.x * 3, 1.5, WIND.dir.z * 3), color: 0xbbbbbb }); }

// ---------------------------------------------------------------- driftwood, frozen into the ice
const DRIFTWOOD = { name: 'driftwood', w: 1.7, h: 0.26, d: 0.3, mass: 1.4, color: 0x8a6a4a, hp: 120 };
const driftwood = [];
function freezeInDriftwood(r) {
  const edge = ISLE.edge; if (!edge || !edge.length) return;
  const out = V3(), q = new THREE.Quaternion();
  for (let n = 0, tries = 0; n < 10 && tries < 80; tries++) {
    const [ex, ez] = edge[Math.floor(r() * edge.length)];
    islandOut(ex, ez, out); out.y = 0; if (out.lengthSq() < 1e-4) continue; out.normalize();
    const far = 3 + r() * 9, x = ex + out.x * far, z = ez + out.z * far, a = r() * Math.PI * 2;
    if (islandD(x, z) < 2) continue;
    const y = SNOW.iceY + DRIFTWOOD.h / 2 + 0.03;
    const pr = addCrate(x, y, z, DRIFTWOOD.w, DRIFTWOOD.h, DRIFTWOOD.d, DRIFTWOOD.color, DRIFTWOOD.mass, 'driftwood');
    pr.scrap = DRIFTWOOD; pr.fric = 0.75; pr.bounce = 0.05;
    q.setFromAxisAngle(UP, a); placeBox(pr, V3(x, y, z), q);
    pr.home = pr.c.clone(); pr.homePts = pr.pts.map(v => v.clone()); pr.sleep = true;
    driftwood.push(pr); n++;
  }
}
function thawDriftwood() {
  // (the same on every computer: they were added last, so they come off the end of the list)
  for (const pr of driftwood) {
    if (CARRY.pr === pr) dropCarry();
    for (const h of hands) if (h.pr === pr) h.pr = null;
    if (pr.group) leaveGroup(pr, true);
    if (pr.nailed) detach(pr);
    scene.remove(pr.mesh);
    const i = props.indexOf(pr); if (i >= 0) props.splice(i, 1);
  }
  driftwood.length = 0;
}

// ---------------------------------------------------------------- the disaster
DISASTERS.blizzard = {
  name: 'BLIZZARD', dur: 50,
  prep: 'A freezing blizzard is coming. Get wood ready for a fire: it takes lots of it, and the wind blows out a small one in the open.',
  make(r) {
    if (!SNOW.sheet) buildSnowSheet();
    clearSnow(); SNOW.on = true; SNOW.iceY = SEA.base + 0.05; ME.warm = 100;
    const a0 = r() * Math.PI * 2, wind = V3(Math.cos(a0), 0, Math.sin(a0));
    makeDrifts(wind, r);
    // the gusts, in advance (the same for everyone)
    const gusts = [];
    for (let t = 6; t < 44; ) { const g = 2.5 + r() * 3; gusts.push([t, t + g]); t += g + 4 + r() * 5; }
    let fillT = 0, stepT = 0, howlT = 0, coldT = 0, upT = 0, was = false, wood = false;
    const melt = t => 1 - smooth(44, 50, t);   // (the end: it stops, and the snow melts away)
    return {
      update(t, dt) {
        const k = smooth(0, 4, t) * (1 - smooth(42, 46, t)), m = melt(t);
        const g = !!gusts.find(G => t >= G[0] && t < G[1]);
        // the wind: always blowing, and gusting hard now and then
        WIND.state = g ? 'gust' : 'warn'; WIND.t = Infinity; WIND.dir.copy(wind); WIND.boost = (g ? 1.9 : 2.5) * k;
        if (g && !was) {
          wakeLightProps(); sfx('roar', hip().clone().addScaledVector(wind, -8), 0.8); FX.shake = Math.max(FX.shake, 0.15);
          // (it blows out a small fire out in the open)
          if (isHost()) for (const pr of props) if (pr.fire > 0 && !pr.gone && fireExposed(pr)) { netSend({ t: 'putout', i: props.indexOf(pr) }); fireOut(pr); }
        }
        was = g;
        // the snow: falling (blown along sideways in a gust), and piling up
        drawFlakes(dt, k, V3().copy(wind).multiplyScalar(g ? 9 : 2.5), t);
        SNOW.depth = SNOW_MAX * smooth(2, 30, t) * m;
        SNOW_U.value = smooth(1, 14, t) * m;
        SNOW.fog = k * (g ? 1 : 0.8);
        LIGHT.want = 0.25 * k;
        // the sea, freezing over (and the driftwood frozen into it); at the end, thawing
        SNOW.ice = smooth(3, 13, t) * (1 - smooth(46, 49, t));
        OCEAN_U.ice.value = SNOW.ice;
        SEA.waves = 1 - SNOW.ice;
        SNOW.frozen = SNOW.ice > 0.85;
        if (SNOW.frozen && !wood) { wood = true; freezeInDriftwood(r); }
        const S = SNOW.sheet;
        if (S) { S.visible = SNOW.depth > 0.04; S.userData.U.depth.value = SNOW.depth; }
        if ((fillT -= dt) < 0) { fillT = 0.5; if (k > 0.3) snowOverTracks(4); }   // (tracks snow over in half a minute)
        // tracks: everyone's feet, and anything knocked about or dragged over it
        if ((stepT -= dt) < 0) {
          stepT = 1 / 30;
          const feet = B => { for (const i of [11, 12]) { const f = B.pos[i]; if (onIsland(f.x, f.z) && f.y < terrainH(f.x, f.z) + snowDepthAt(f.x, f.z) + 0.12) stampSnow(f.x, f.z, 0.15, 1); } };
          if (ME.alive) feet(body);
          for (const [, p] of NET.peers) if (p.F && p.F.rig.root.visible) feet(p.F.B);
          const bottom = pr => pr.c.y - (Math.abs(pr.ax.y) * pr.h.x + Math.abs(pr.ay.y) * pr.h.y + Math.abs(pr.az.y) * pr.h.z);
          for (const pr of props) if (!pr.gone && !pr.sleep && !pr.nailed && bottom(pr) < terrainH(pr.c.x, pr.c.z) + SNOW.depth * 2 + 0.05) stampSnow(pr.c.x, pr.c.z, Math.max(0.15, Math.min(pr.h.x, pr.h.z) * 0.9), 0.85);
          // (and things lying in it sit in a hollow, so they're not lost under it: a bit at a time)
          for (let q = 0; q < 6; q++) {
            const pr = props[SNOW.pi = ((SNOW.pi || 0) + 1) % props.length];
            if (pr.gone || pr.nailed || pr.held) continue;
            if (bottom(pr) < terrainH(pr.c.x, pr.c.z) + SNOW.depth * 2 + 0.05) stampSnow(pr.c.x, pr.c.z, Math.max(0.55, Math.max(pr.h.x, pr.h.z) * 1.15), 0.9);
          }
          for (const pr of props) if (pr.fire > 0 && !pr.gone && pr.c.y < terrainH(pr.c.x, pr.c.z) + 1.5 && Math.random() < 0.1) stampSnow(pr.c.x, pr.c.z, 1.6, 1);   // (a fire melts it)
        }
        if (SNOW.dirty && (upT -= dt) < 0) { upT = 0.08; SNOW.tex.needsUpdate = true; SNOW.dirty = false; }
        // wading through it: deep snow slows you right down (not up on what you've built)
        const sd = onIsland(P.pos.x, P.pos.z) ? snowDepthAt(P.pos.x, P.pos.z) : 0;
        SNOW.slow = sd && P.pos.y < terrainH(P.pos.x, P.pos.z) + 0.3 + sd ? clamp(sd / SNOW_MAX * 0.4, 0, 0.6) : 0;
        // the wind howling
        if ((howlT -= dt) < 0) { howlT = rand(1.8, 3.2); if (k > 0.3) sfx('roar', hip().clone().addScaledVector(wind, -6), g ? 0.6 : 0.3); }
        // the cold: out in it, you freeze; by a big enough fire you warm up again
        if (ME.alive && m > 0.5) {
          const h = hip(), heat = heatAt(h.x, h.y, h.z);
          const roof = roofOver(body.pos[0]) ? 0.5 : 1, lee = 1 - 0.5 * (playerBody.shelter || 0);
          ME.warm = clamp(ME.warm + (30 * heat - 5 * k * roof * lee * (g ? 1.4 : 1)) * dt, 0, 100);
          if (ME.warm <= 0 && (coldT -= dt) < 0) { coldT = 0.5; hurt(4, 'the cold'); }
          if (ME.warm < 40 && Math.random() < dt * 2) fxPart('puff', body.pos[0].clone().addScaledVector(fwdOf(P.yaw || 0), 0.25), { life: 0.8, vel: V3(0, 0.5, 0), s0: 0.12, s1: 0.4, color: 0xffffff });   // (your breath, in the cold)
        }
        if (m < 0.5) ME.warm = Math.min(100, ME.warm + 40 * dt);
      },
      end() {
        SNOW.on = false; ME.warm = 100;
        clearSnow(); if (flakes) flakes.visible = false;
        for (const E of EMBERS) scene.remove(E.light); EMBERS.length = 0;
        thawDriftwood();
        WIND.state = 'calm'; WIND.boost = 1; WIND.t = Infinity; SEA.waves = 1;
        LIGHT.want = 0;
      },
    };
  },
};

// ---------------------------------------------------------------- every frame
function updateBlizzard(dt) {
  updateEmbers(dt);
  const fr = $('frost');
  if (fr) fr.style.opacity = SNOW.on ? (Math.pow(1 - ME.warm / 100, 1.3) * 0.95).toFixed(3) : 0;
}
