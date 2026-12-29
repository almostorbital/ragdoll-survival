// BLIZZARD: a freezing white-out. Snow pours down and piles up over the whole island, layer on layer, and
// everything (the ground, what you've built, the trees, you) goes white on top. Where anyone walks, and where
// things are dragged, it leaves tracks in the snow (slowly snowed over again). And it's cold: out in it your
// WARMTH runs down, and once it's gone the cold hurts. The way to keep warm: a fire. Set off some dynamite (or a
// bomb): where it goes off, it leaves a bonfire burning, and the snow melts round it. Huddle up close.
// (Anything else burning warms you too.)
'use strict';

const SNOW = { on: false, depth: 0, slow: 0, fog: 0, sheet: null, data: null, tex: null, W: 0, D: 0, x0: 0, z0: 0, sx: 0, sz: 0, dirty: false };
const BONFIRES = [];
ME.warm = 100;

// ---------------------------------------------------------------- the snow lying on the ground
// A white sheet over the whole island, raised off the ground by however deep the snow is. Its tracks: a map
// over the island (a texel every 12 cm), how trodden down the snow is there. Trodden snow sinks and goes blue.
const SNOW_TEXEL = 0.12;
function buildSnowSheet() {
  const lg = ISLE.lawnGeo; if (!lg) return;
  const I = ISLE, x0 = I.x0 - 1, z0 = I.z0 - 1, sx = (I.nx - 1) * I.cell + 2, sz = (I.nz - 1) * I.cell + 2;
  const W = Math.ceil(sx / SNOW_TEXEL), D = Math.ceil(sz / SNOW_TEXEL);
  Object.assign(SNOW, { W, D, x0, z0, sx, sz, data: new Uint8Array(W * D * 4) });
  SNOW.tex = new THREE.DataTexture(SNOW.data, W, D, THREE.RGBAFormat);
  SNOW.tex.magFilter = SNOW.tex.minFilter = THREE.LinearFilter; SNOW.tex.needsUpdate = true;
  // (the same web of triangles as the lawn, but up on the plateaus' tops too; steep bits (cliffs) left bare)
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
  const p = g.attributes.position;
  g.computeVertexNormals();
  const n = g.attributes.normal, fl = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) fl[i] = n.getY(i);
  g.setAttribute('sflat', new THREE.BufferAttribute(fl, 1));
  const U = { trail: { value: SNOW.tex }, sMin: { value: new THREE.Vector2(x0, z0) }, sSize: { value: new THREE.Vector2(sx, sz) }, depth: { value: 0 }, texel: { value: new THREE.Vector2(1 / W, 1 / D) } };
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: TOON_RAMP });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform sampler2D trail; uniform vec2 sMin, sSize; uniform float depth; attribute float sflat; varying vec2 vSuv; varying float vFlat;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vSuv = (position.xz - sMin) / sSize; vFlat = sflat;
        transformed.y += depth * (1.0 - 0.85 * texture2D(trail, vSuv).r) - 0.03;`);
    sh.fragmentShader = 'uniform sampler2D trail; uniform vec2 texel; varying vec2 vSuv; varying float vFlat;\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (vFlat < 0.6) discard;
        float tr = texture2D(trail, vSuv).r;
        float tx = texture2D(trail, vSuv + vec2(texel.x, 0.0)).r - texture2D(trail, vSuv - vec2(texel.x, 0.0)).r;
        float tz = texture2D(trail, vSuv + vec2(0.0, texel.y)).r - texture2D(trail, vSuv - vec2(0.0, texel.y)).r;
        vec3 c = mix(vec3(0.92, 0.95, 1.0), vec3(0.5, 0.62, 0.86), tr * 0.9);   // (trodden: packed down, blue in its shadow)
        c *= 1.0 + clamp(tx * 1.6 + tz * 1.1, -0.5, 0.5) * 0.5;                   // (a print's walls: one lit, one shaded)
        c = mix(c, vec3(1.0), clamp(length(vec2(tx, tz)) * 2.0 - tr, 0.0, 1.0) * 0.25);   // (the snow pushed up round it)
        c *= 0.96 + 0.04 * sin(vSuv.x * 900.0) * sin(vSuv.y * 700.0);   // (a little texture, so the white isn't flat)
        diffuseColor.rgb = c;`);
  };
  const sheet = new THREE.Mesh(g, m);
  sheet.receiveShadow = true; sheet.frustumCulled = false; sheet.visible = false; sheet.userData.U = U;
  scene.add(sheet); SNOW.sheet = sheet;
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
  if (SNOW.data) { SNOW.data.fill(0); SNOW.dirty = true; }
  if (SNOW.sheet) SNOW.sheet.visible = false;
  SNOW.depth = 0; SNOW.slow = 0; SNOW.fog = 0; SNOW_U.value = 0;
}

// ---------------------------------------------------------------- the snowflakes
let flakes = null;
function makeFlakes() {
  const n = 2200, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const cx = cv.getContext('2d'), gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
  flakes = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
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

// ---------------------------------------------------------------- bonfires (where dynamite went off, in the snow)
const BONFIRE_T = 34, BONFIRE_WARM = 5.5;
function makeBonfire(at) {
  const y = terrainH(at.x, at.z);
  if (y < SEA.level + 0.1) return;   // (out over the sea: it just fizzles)
  const g = new THREE.Group(); g.position.set(at.x, y, at.z);
  const logM = toonM({ color: col(0x6a3e22) }), charM = toonM({ color: col(0x2a1a14) });
  for (let i = 0; i < 6; i++) {   // (logs leant together)
    const a = i / 6 * Math.PI * 2 + Math.random() * 0.3, log = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.0, 7), i % 2 ? charM : logM), 0.025);
    log.position.set(Math.cos(a) * 0.28, 0.4, Math.sin(a) * 0.28); log.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55); log.castShadow = true; g.add(log);
  }
  for (let i = 0; i < 8; i++) {   // (a ring of stones blown bare)
    const a = i / 8 * Math.PI * 2, st = outline(new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), toonM({ color: col(0x7a7a80) })), 0.02);
    st.position.set(Math.cos(a) * 0.7, 0.05, Math.sin(a) * 0.7); g.add(st);
  }
  const light = new THREE.PointLight(0xff8a30, 0, 14, 1.4); light.position.y = 1; g.add(light);
  scene.add(g); litter(g);
  BONFIRES.push({ g, light, x: at.x, y, z: at.z, t: 0 });
  stampSnow(at.x, at.z, 3, 1);   // (the blast: blows the snow away)
}
function updateBonfires(dt) {
  const h = hip();
  for (let i = BONFIRES.length - 1; i >= 0; i--) {
    const B = BONFIRES[i]; B.t += dt;
    const left = 1 - smooth(BONFIRE_T - 6, BONFIRE_T, B.t);   // (dies down at the end)
    if (B.t > BONFIRE_T || !B.g.parent) { if (B.g.parent) scene.remove(B.g); BONFIRES.splice(i, 1); continue; }
    B.light.intensity = (2.6 + Math.sin(B.t * 17) * 0.3 + Math.sin(B.t * 7.3) * 0.3) * left;
    if (Math.random() < dt * 45 * left) fxPart('fire', V3(B.x + rand(-0.3, 0.3), B.y + rand(0.1, 0.5), B.z + rand(-0.3, 0.3)), { life: rand(0.4, 0.8), s0: rand(0.5, 0.9) * (0.5 + left * 0.5), s1: 0.1, fade: true, vel: V3(rand(-0.3, 0.3), rand(2, 3.2), rand(-0.3, 0.3)), color: Math.random() < 0.5 ? 0xff7a1a : 0xffc93a });
    if (Math.random() < dt * 3) fxPart('ember', V3(B.x, B.y + 0.6, B.z), { life: 1.2, vel: V3(rand(-1, 1), rand(2, 4), rand(-1, 1)), grav: -0.5, s0: 0.3, s1: 0.05, color: 0xffc040 });
    if ((B.meltT = (B.meltT || 0) - dt) < 0) { B.meltT = 0.5; stampSnow(B.x, B.z, 2.2 * left + 0.6, 1); }   // (the snow melts round it)
    if (ME.alive && Math.hypot(h.x - B.x, h.z - B.z) < 0.7 && h.y < B.y + 1.6) hurt(16 * dt, 'fire');   // (too close!)
  }
}
// how warm a fire near (x, y, z) keeps you (0: none near, 1: right by it)
function heatAt(x, y, z) {
  let best = 0;
  const near = (d, R) => { if (d < R) best = Math.max(best, 1 - d / R); };
  for (const B of BONFIRES) near(Math.hypot(x - B.x, z - B.z, Math.max(0, y - B.y - 2)), BONFIRE_WARM * (B.t < BONFIRE_T - 4 ? 1 : 0.5));
  for (const pr of props) if (pr.fire > 0 && !pr.gone) near(pr.c.distanceTo(V3(x, y, z)), 3.5);
  for (const T of TREES) if (T.fire > 0) near(Math.hypot(x - T.x, z - T.z), 4.5);
  return best;
}

// ---------------------------------------------------------------- the disaster
DISASTERS.blizzard = {
  name: 'BLIZZARD', dur: 50,
  prep: 'A freezing blizzard. Keep warm by a fire: set off dynamite to start one, and stay close.',
  make(r) {
    if (!SNOW.sheet) buildSnowSheet();
    clearSnow(); SNOW.on = true; ME.warm = 100;
    const wind = V3(r() * 2 - 1, 0, r() * 2 - 1).normalize().multiplyScalar(3.5);
    let fillT = 0, stepT = 0, howlT = 0, coldT = 0, upT = 0;
    const melt = t => 1 - smooth(44, 50, t);   // (the end: it stops, and the snow melts away)
    return {
      update(t, dt) {
        const k = smooth(0, 4, t) * (1 - smooth(42, 46, t)), m = melt(t);
        // the snow: falling, and piling up (layer on layer: up to 32 cm deep)
        const gust = 1 + 0.6 * Math.max(0, Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1));
        drawFlakes(dt, k, V3().copy(wind).multiplyScalar(gust * 1.6), t);
        SNOW.depth = 0.32 * smooth(2, 32, t) * m;
        SNOW_U.value = smooth(1, 14, t) * m;
        SNOW.fog = k * (0.75 + 0.25 * (gust - 1) / 0.6);
        LIGHT.want = 0.25 * k;
        const S = SNOW.sheet;
        if (S) { S.visible = SNOW.depth > 0.04; S.userData.U.depth.value = SNOW.depth; }
        if ((fillT -= dt) < 0) { fillT = 0.5; if (k > 0.3) snowOverTracks(4); }   // (tracks snow over in half a minute)
        // tracks: everyone's feet, and anything knocked about or dragged over it
        if ((stepT -= dt) < 0) {
          stepT = 1 / 30;
          const feet = (B, top) => { for (const i of [11, 12]) { const f = B.pos[i]; if (f.y < terrainH(f.x, f.z) + SNOW.depth + 0.12) stampSnow(f.x, f.z, 0.15, 1); } };
          if (ME.alive) feet(body);
          for (const [, p] of NET.peers) if (p.F && p.F.rig.root.visible) feet(p.F.B);
          for (const pr of props) if (!pr.gone && !pr.sleep && !pr.nailed) {
            const bot = pr.c.y - (Math.abs(pr.ax.y) * pr.h.x + Math.abs(pr.ay.y) * pr.h.y + Math.abs(pr.az.y) * pr.h.z);
            if (bot < terrainH(pr.c.x, pr.c.z) + SNOW.depth + 0.05) stampSnow(pr.c.x, pr.c.z, Math.max(0.15, Math.min(pr.h.x, pr.h.z) * 0.9), 0.85);
          }
          // (and things lying in it sit in a hollow, so they're not lost under it: a bit at a time)
          for (let q = 0; q < 6; q++) {
            const pr = props[SNOW.pi = ((SNOW.pi || 0) + 1) % props.length];
            if (pr.gone || pr.nailed || pr.held) continue;
            const bot = pr.c.y - (Math.abs(pr.ax.y) * pr.h.x + Math.abs(pr.ay.y) * pr.h.y + Math.abs(pr.az.y) * pr.h.z);
            if (bot < terrainH(pr.c.x, pr.c.z) + SNOW.depth + 0.05) stampSnow(pr.c.x, pr.c.z, Math.max(0.55, Math.max(pr.h.x, pr.h.z) * 1.15), 0.9);
          }
          for (const pr of props) if (pr.fire > 0 && !pr.gone && pr.c.y < terrainH(pr.c.x, pr.c.z) + 1.5 && Math.random() < 0.1) stampSnow(pr.c.x, pr.c.z, 1.4, 1);
        }
        if (SNOW.dirty && (upT -= dt) < 0) { upT = 0.08; SNOW.tex.needsUpdate = true; SNOW.dirty = false; }
        // wading through it: deep snow slows you down (not up on what you've built)
        SNOW.slow = P.pos.y < terrainH(P.pos.x, P.pos.z) + 0.8 ? 0.4 * SNOW.depth / 0.32 : 0;
        // the wind howling
        if ((howlT -= dt) < 0) { howlT = rand(1.8, 3.2); if (k > 0.3) sfx('roar', hip().clone().addScaledVector(wind, 6), 0.35 * gust); }
        // the cold: out in it, your warmth runs down; by a fire, it comes back (fast)
        if (ME.alive && m > 0.5) {
          const h = hip(), heat = heatAt(h.x, h.y, h.z);
          const wet = P.swim || P.wade ? 3 : 1, roof = roofOver(body.pos[0]) ? 0.45 : 1;
          if (heat > 0) ME.warm = Math.min(100, ME.warm + (12 + 30 * heat) * dt);
          else ME.warm = Math.max(0, ME.warm - 3.3 * k * wet * roof * dt);
          if (ME.warm <= 0 && (coldT -= dt) < 0) { coldT = 0.5; hurt(3.5, 'the cold'); fxPart('puff', body.pos[0], { life: 0.6, vel: V3(0, 0.8, 0), s0: 0.3, s1: 0.6, color: 0xe8f0ff }); }
          if (ME.warm < 35 && Math.random() < dt * 2) fxPart('puff', body.pos[0].clone().addScaledVector(fwdOf(P.yaw || 0), 0.25), { life: 0.8, vel: V3(0, 0.5, 0), s0: 0.12, s1: 0.4, color: 0xffffff });   // (your breath, in the cold)
        }
        if (m < 0.5) ME.warm = Math.min(100, ME.warm + 40 * dt);
      },
      end() {
        SNOW.on = false; ME.warm = 100;
        clearSnow(); if (flakes) flakes.visible = false;
        for (const B of BONFIRES) scene.remove(B.g); BONFIRES.length = 0;
        LIGHT.want = 0;
      },
    };
  },
};

// ---------------------------------------------------------------- every frame (whatever the disaster: a bonfire lit just as it ends still burns out)
function updateBlizzard(dt) {
  updateBonfires(dt);
  const w = $('warmWrap');
  if (w) {
    w.classList.toggle('hidden', !SNOW.on);
    if (SNOW.on) {
      $('warmFill').style.width = ME.warm + '%';
      w.classList.toggle('freezing', ME.warm < 25);
    }
  }
  const fr = $('frost');
  if (fr) fr.style.opacity = SNOW.on ? (Math.pow(1 - ME.warm / 100, 1.5) * 0.9).toFixed(3) : 0;
}
