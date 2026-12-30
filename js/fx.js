// Cartoon effects: comic words where a hit lands (POW! WHAM!), a starry impact burst, little stars flying off,
// dust puffs when someone lands hard, dizzy stars (and X eyes) when someone's knocked flying, a tiny freeze on
// big hits (hit-stop) and screen shake.
'use strict';
const FX = { stop: 0, shake: 0, words: [], parts: [], dizzy: new Map(), pool: {} };

// a flat cartoon star, puffed out a little so it has a thickness and an outline
function starGeometry(points, r1, r2, depth) {
  const s = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const a = i / (points * 2) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? r2 : r1;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.6, bevelSize: depth * 0.6, bevelSegments: 2 });
  g.center(); g.computeVertexNormals();
  return g;
}
const FX_GEO = {
  star: starGeometry(5, 0.09, 0.04, 0.02),
  burst: starGeometry(9, 0.5, 0.22, 0.005),
  puff: new THREE.IcosahedronGeometry(0.16, 1),
  drop: new THREE.IcosahedronGeometry(0.12, 0),    // (a splash of water)
  ember: new THREE.IcosahedronGeometry(0.14, 0),   // (sparks and burning bits from a meteor)
  chunk: new THREE.DodecahedronGeometry(0.16, 0),  // (bits of rock and dirt thrown up)
  fire: new THREE.IcosahedronGeometry(0.5, 1),     // (a ball of flame: a meteor's blast. The first look: the user's call, after trying others)
  smoke: new THREE.IcosahedronGeometry(0.5, 1),    // (smoke billowing up after a blast)
  scorch: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),   // (the burnt mark a blast leaves on the ground)
  ring: new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2),   // (a blast's shockwave, along the ground)
};
const FX_MAT = {
  star: new THREE.MeshBasicMaterial({ color: 0xffd23a }),
  puff: toonM({ color: col(0xf2ead8), transparent: true }),
  drop: toonM({ color: col(0xe8fbff) }),
  ember: new THREE.MeshBasicMaterial({ color: 0xffc030 }),
  chunk: toonM({ color: col(0x8a6a50) }),
  fire: new THREE.MeshBasicMaterial({ color: 0xff8a1a, transparent: true, depthWrite: false }),
};

// (a soft, lumpy puff, drawn once: white in the middle, fading out to nothing at its ragged edge. Fire, smoke and
// scorch marks are all made of it)
const SOFT_TEX = (() => {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {   // (a few overlapping soft blobs, so it's lumpy, not a perfect circle)
    const a = Math.random() * 6.28, d = i ? Math.random() * N * 0.16 : 0, r = N * (i ? 0.18 + Math.random() * 0.14 : 0.34);
    const x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,' + (i ? 0.5 : 1) + ')'); gr.addColorStop(0.55, 'rgba(255,255,255,' + (i ? 0.3 : 0.75) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace || t.colorSpace; return t;
})();
// (volumetric, or as good as: each soft puff is shaded as if it were a ball of smoke, lit by the sun on one side
// and dark on the other, a little light showing through its thin edges. hot: fire, brighter in its middle)
const PUFF_SUN = { value: new THREE.Vector3(0.4, 0.8, 0.3) };
function puffShade(m, hot) {
  m.onBeforeCompile = sh => {
    sh.uniforms.sunV = PUFF_SUN;
    sh.vertexShader = 'varying vec2 vPuv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPuv = uv * 2.0 - 1.0;');
    sh.fragmentShader = 'uniform vec3 sunV; varying vec2 vPuv;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float r2 = dot(vPuv, vPuv);
        vec3 n = normalize(vec3(vPuv, sqrt(max(0.0, 1.0 - r2))));          // (the ball it would be)
        float lit = clamp(dot(n, normalize(sunV)), 0.0, 1.0);
        // (realistic shading, but sharper edges than a plain soft blur: the user's call)
        float ta = max(texelColor.a, 0.001), sharp = smoothstep(0.1, 0.32, ta);
        ${hot ? 'diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.7 + 0.2, vec3(1.0)), smoothstep(0.2, 0.95, ta) * 0.85);   // (white-hot in its middle, fading out smoothly to its edge)'
              : 'diffuseColor.rgb *= 0.5 + 0.7 * lit;   // (lit side, shaded side)'}
        diffuseColor.a = diffuseColor.a / ta * sharp;
      }`);
  };
  m.customProgramCacheKey = () => hot ? 'puffHot' : 'puffShade';
  return m;
}
const _psun = V3();
function puffSun() { _psun.copy(sun.position).sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse); PUFF_SUN.value.copy(_psun); }
// (meshes are reused rather than made fresh each time)
function fxMesh(kind) {
  const list = FX.pool[kind] || (FX.pool[kind] = []);
  let m = list.find(m => !m.visible);
  if (!m) {
    const own = kind === 'burst' || kind === 'fire' || kind === 'ring';   // (each its own colour, fading)
    m = new THREE.Mesh(FX_GEO[kind], kind === 'smoke' ? toonM({ color: col(0x555050), transparent: true, depthWrite: false })
      : kind === 'scorch' ? new THREE.MeshBasicMaterial({ map: SOFT_TEX, color: 0x555050, transparent: true, depthWrite: false })
      : own ? new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0xff8a1a, side: kind === 'ring' ? THREE.DoubleSide : THREE.FrontSide, fog: kind === 'ring' }) : FX_MAT[kind]);
    if (kind !== 'burst' && kind !== 'fire' && kind !== 'ember' && kind !== 'ring' && kind !== 'smoke' && kind !== 'scorch') outline(m, kind === 'star' ? 0.012 : 0.02);
    m.renderOrder = kind === 'burst' ? 6 : kind === 'fire' ? 5 : kind === 'smoke' ? 4 : kind === 'scorch' ? 1 : 0;   // (fire in front of its smoke)
    scene.add(m); list.push(m);
  }
  m.visible = true;
  return m;
}
function fxPart(kind, pos, o) {
  const m = fxMesh(kind);
  if (o.color) m.material.color.set(o.color);
  if (!!o.nofog === m.material.fog && (o.nofog || m.material !== FX_MAT[kind])) { m.material.fog = !o.nofog; m.material.needsUpdate = true; }   // (far off things: the volcano's smoke)
  m.position.copy(pos);
  m.scale.setScalar(o.delay ? 0.001 : o.s0 || 1);
  const p = Object.assign({ m, kind, t: 0, life: 0.5, vel: V3(), spin: rand(-12, 12), s0: 1, s1: 1, rot: rand(0, 6.28) }, o);   // (rot: each soft puff turned its own way, so they don't all look the same)
  if (o.c1 != null) { p.col0 = new THREE.Color(o.color); p.col1 = new THREE.Color(o.c1); }   // (changing colour as it goes: hot to cool)
  if (o.delay) p.t = -o.delay;
  FX.parts.push(p);
}

// ---------------------------------------------------------------- comic words
const WORDS = {
  small: ['POP!', 'BIP!', 'TAP!', 'BOP!'],
  mid: ['POW!', 'BAM!', 'WHACK!', 'SMACK!'],
  big: ['WHAM!', 'KA-POW!', 'THWACK!', 'BOOM!'],
  slam: ['BONK!', 'CRUNCH!', 'THUD!', 'KLONK!'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];
function fxWord(text, pos, cls, size) {
  const el = document.createElement('div');
  el.className = 'comic ' + (cls || '');
  el.innerHTML = `<span>${text}</span>`;
  el.style.setProperty('--s', size.toFixed(2));
  el.style.setProperty('--r', rand(-14, 14).toFixed(1) + 'deg');
  $('comics').appendChild(el);
  // (it drifts up a little from where the hit landed)
  FX.words.push({ el, pos: pos.clone().add(V3(rand(-0.3, 0.3), 0.35, rand(-0.3, 0.3))), t: 0, s: size });
  if (FX.words.length > 6) { FX.words[0].el.remove(); FX.words.shift(); }
}

// ---------------------------------------------------------------- the effects
// a hit landed on B at `pos`: how hard (its damage), whether it sent them flying, and whether it's you that got hit
function fxHit(B, pos, dmg, launched) {
  const you = B === playerBody;
  faceFlash(B, 'hurt', 0.45);
  const tier = launched || dmg >= 16 ? 'big' : dmg >= 8 ? 'mid' : 'small';
  const size = tier === 'big' ? 1.35 : tier === 'mid' ? 1 : 0.75;
  fxWord(pick(WORDS[tier]), pos, you ? 'ouch' : '', size);
  // the flash: a white star-shaped burst that pops out and fades
  fxPart('burst', pos, { life: 0.16, s0: 0.3 * size, s1: 1.3 * size, color: 0xffd23a, fade: true });
  // little stars flying off
  const n = tier === 'big' ? 7 : tier === 'mid' ? 4 : 2;
  for (let i = 0; i < n; i++) {
    fxPart('star', pos, { life: rand(0.4, 0.7), vel: V3(rand(-1, 1), rand(0.6, 1.6), rand(-1, 1)).normalize().multiplyScalar(rand(3, 6)), grav: 9, s0: rand(0.8, 1.3), s1: 0.2 });
  }
  // a freeze and a shake: bigger hits, bigger
  FX.stop = Math.max(FX.stop, tier === 'big' ? 0.09 : tier === 'mid' ? 0.045 : 0.02);
  FX.shake = Math.max(FX.shake, (tier === 'big' ? 0.22 : tier === 'mid' ? 0.1 : 0.04) * (you ? 1.3 : 1));
  if (launched) dizzy(B, 4);
  sfx('hit', tier, pos, launched);
}
// slammed into a tree or a boulder
function fxSlam(B, speed) {
  const pos = B.pos[7].clone().lerp(B.pos[0], 0.5);
  fxWord(pick(WORDS.slam), pos, B === playerBody ? 'ouch' : 'slam', 1.4);
  fxPart('burst', pos, { life: 0.18, s0: 0.4, s1: 1.6, color: 0xffd23a, fade: true });
  for (let i = 0; i < 6; i++) fxPart('star', pos, { life: rand(0.4, 0.7), vel: V3(rand(-1, 1), rand(0.5, 1.5), rand(-1, 1)).normalize().multiplyScalar(rand(3, 6)), grav: 9, s0: 1.2, s1: 0.2 });
  fxDust(pos, 1.2);
  FX.stop = Math.max(FX.stop, 0.1);
  FX.shake = Math.max(FX.shake, 0.25);
  dizzy(B, 5);
  sfx('slam', pos);
}
// a ring of dust puffs
function fxDust(pos, s = 1) {
  const n = Math.round(5 + 3 * s);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + rand(-0.3, 0.3);
    fxPart('puff', pos, { life: rand(0.45, 0.7), vel: V3(Math.cos(a), rand(0.15, 0.5), Math.sin(a)).multiplyScalar(rand(1.2, 2.2) * s), drag: 4, s0: rand(0.5, 0.9) * s, s1: 0.05, spin: 0 });
  }
}

// ---------------------------------------------------------------- dizzy: stars round the head, and X eyes
const rigOf = B => B === playerBody ? playerRig : (fighters.find(F => F.B === B) || {}).rig;
function dizzy(B, t) {
  let D = FX.dizzy.get(B);
  if (!D) {
    D = { t: 0, a: 0, stars: [0, 1, 2].map(() => { const m = fxMesh('star'); m.visible = false; m.userData.dizzy = true; return m; }) };
    FX.dizzy.set(B, D);
  }
  D.t = Math.max(D.t, t);
}
function updateDizzy(dt) {
  for (const [B, D] of FX.dizzy) {
    // (it wears off when they get up, or after a while)
    if (!B.limp) D.t = Math.min(D.t, 0);
    D.t -= dt; D.a += dt * 5;
    const on = D.t > 0;
    D.stars.forEach((m, i) => {
      m.visible = on;
      if (!on) return;
      const a = D.a + i * Math.PI * 2 / 3, head = B.pos[0];
      m.position.set(head.x + Math.cos(a) * 0.28, head.y + 0.22 + Math.sin(a * 2) * 0.04, head.z + Math.sin(a) * 0.28);
      m.quaternion.copy(camera.quaternion);
      m.scale.setScalar(0.9);
    });
  }
}

// ---------------------------------------------------------------- faces
// Everyone pulls faces:
// (eyes and eyebrows only: no mouth)
//   normal   · round eyes, brows level
//   angry    · brows slanted down: while throwing a punch or a kick, or charging at someone
//   happy    · ^ ^ and brows up: just landed a hit
//   hurt     · > < squeezed shut, worried brows: just got hit
//   shocked  · tiny pupils, brows right up: flying through the air, or falling off the island
//   dizzy    · X eyes (and stars round the head): knocked flying and still lying there
const FACES = {
  //         eyes       brow: angle (inner end down +), lift
  normal:  { eyes: 'open',   brow: [0, 0] },
  angry:   { eyes: 'open',   brow: [0.5, -0.012] },
  happy:   { eyes: 'happy',  brow: [-0.15, 0.02] },
  hurt:    { eyes: 'squint', brow: [-0.35, 0.01] },
  shocked: { eyes: 'tiny',   brow: [-0.2, 0.035] },
  dizzy:   { eyes: 'x',      brow: [0.25, 0.005] },
};
function setFace(rig, name) {
  if (!rig || !rig.eyes || rig.face === name) return;
  rig.face = name;
  const f = FACES[name];
  for (const e of rig.eyes) {
    e.eye.visible = f.eyes === 'open' || f.eyes === 'tiny' || f.eyes === 'x';
    e.pupil.visible = f.eyes !== 'x';
    e.pupil.scale.setScalar(f.eyes === 'tiny' ? 0.5 : 1);
    e.x.visible = f.eyes === 'x';
    // (> < : each points in toward the nose; ^ ^ : both point up)
    e.squint.visible = f.eyes === 'squint' || f.eyes === 'happy';
    e.squint.rotation.z = f.eyes === 'happy' ? Math.PI / 2 : e.s < 0 ? 0 : Math.PI;
    e.brow.visible = !!f.brow;
    if (f.brow) { e.brow.rotation.z = e.s * f.brow[0]; e.brow.position.y = f.brow[1] * S; }
  }
}
// a face for a moment (happy after landing a hit, hurt after taking one)
function faceFlash(B, name, t) { B.faceF = name; B.faceT = t; }
function updateFaces(dt) {
  const all = [[playerBody, playerRig, P.punch || P.kick], ...fighters.map(F => [F.B, F.rig, F.punch || F.mode === 'charge'])];
  for (const [B, rig, attacking] of all) {
    if (!rig) continue;
    B.faceT = (B.faceT || 0) - dt;
    const D = FX.dizzy.get(B), p = B.pos[7];
    const speed = p.distanceTo(B.prev[7]) / H, ground = terrainH(p.x, p.z);
    const flying = B.limp && (speed > 5 || p.y < ground - 0.8);   // (sent flying, or falling off the edge)
    const whoa = B === playerBody && P.slide > 0.6;   // (sliding about on butter shoes)
    setFace(rig, flying || whoa ? 'shocked' : D && D.t > 0 ? 'dizzy' : B.faceT > 0 && B.faceF ? B.faceF : attacking ? 'angry' : 'normal');
  }
}

// ---------------------------------------------------------------- hard landings kick up dust
function landings() {
  for (const B of [playerBody, ...fighters.map(F => F.B)]) {
    if (!B.pos[7]) continue;
    const vy = (B.pos[7].y - B.prev[7].y) / H;
    if ((B.fallVy || 0) < -7 && vy > B.fallVy * 0.5) {   // (falling fast, then suddenly stopped)
      const p = B.pos[7];
      if (p.y - terrainH(p.x, p.z) < 0.6) fxDust(V3(p.x, terrainH(p.x, p.z) + 0.05, p.z), Math.min(1.4, -B.fallVy / 9));
    }
    B.fallVy = vy;
  }
}

// ---------------------------------------------------------------- the fireball
// One ball, its surface like lava: glowing yellow cracks between orange, flowing over it. It swells out fast, then
// cools: dark crust spreads over it, and at the end it breaks up into holes and is gone.
const FIREBALLS = [];
const FIREBALL_GEO = new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2);   // (a half ball: a dome of fire on the ground)
const FIREBALL_VS = `
  uniform float age, seed; varying vec3 vP; varying vec3 vN; varying vec3 vV;
  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  void main() {
    vP = position;
    vec3 p = position * (1.0 + (n3(position * 3.0 + seed + vec3(0.0, -age * 4.0, 0.0)) - 0.5) * 0.4 * smoothstep(0.0, 0.3, position.y));   // (lumpy, boiling: but flat along the ground)
    vec4 w = modelMatrix * vec4(p, 1.0);
    vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FIREBALL_FS = `
  uniform float age, seed; varying vec3 vP; varying vec3 vN; varying vec3 vV;
  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float f = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { f += a * n3(p); p = p * 2.1 + 3.1; a *= 0.5; } return f; }
  void main() {
    // (an explosion: fire churning up over it, white-hot at its heart, yellow, orange, then dark red and sooty at
    // its edges; it darkens to smoke as it goes, and breaks up at the end)
    vec3 q = vP * 2.4 + vec3(seed, seed * 0.7, 0.0) + vec3(0.0, -age * 5.0, 0.0);
    float n = fbm(q + fbm(q * 0.8 + 9.0) * 1.5);
    float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    if (n3(vP * 4.0 + seed * 2.0) * 0.6 + n * 0.5 < smoothstep(0.55, 1.0, age) * 1.0 + rim * smoothstep(0.3, 1.0, age) * 0.35) discard;
    float heat = clamp(n * 1.6 + 0.3 - age * age * 1.3 - rim * 0.3 + (1.0 - smoothstep(0.0, 0.25, age)) * 0.5, 0.0, 1.0);
    vec3 c = mix(vec3(0.16, 0.1, 0.08), vec3(0.75, 0.12, 0.02), smoothstep(0.0, 0.25, heat));   // (soot to red)
    c = mix(c, vec3(1.0, 0.45, 0.03), smoothstep(0.2, 0.5, heat));                               // (orange)
    c = mix(c, vec3(1.0, 0.85, 0.2), smoothstep(0.45, 0.75, heat));                              // (yellow)
    c = mix(c, vec3(1.0, 0.98, 0.85), smoothstep(0.75, 1.0, heat));                              // (white-hot)
    gl_FragColor = vec4(c, 1.0);
  }`;
function fxFireball(at, s) {
  let F = FIREBALLS.find(F => F.t >= F.life);
  if (!F) {
    const mat = new THREE.ShaderMaterial({ uniforms: { age: { value: 0 }, seed: { value: 0 } }, vertexShader: FIREBALL_VS, fragmentShader: FIREBALL_FS });
    F = { m: new THREE.Mesh(FIREBALL_GEO, mat) }; F.m.renderOrder = 5; F.m.frustumCulled = false; scene.add(F.m); FIREBALLS.push(F);
  }
  F.t = 0; F.life = 1.1 + 0.25 * Math.sqrt(s); F.s = s; F.at = at.clone(); F.m.visible = true;
  F.m.material.uniforms.seed.value = rand(0, 50); F.m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
}
function updateFireballs(dt) {
  for (const F of FIREBALLS) {
    if (F.t >= F.life) { F.m.visible = false; continue; }
    F.t += dt;
    const k = Math.min(1, F.t / F.life), R = F.s * (0.6 + 3.2 * (1 - Math.pow(1 - Math.min(1, k * 4), 3)) + 0.7 * k);   // (out fast, then slowly)
    F.m.scale.setScalar(R);
    F.m.position.copy(F.at).y += -0.5 + k * F.s * 0.6;   // (sitting on the ground, lifting a little as it goes)
    F.m.material.uniforms.age.value = k;
  }
}

// ---------------------------------------------------------------- the explosion model
// The user's downloaded explosion ("Animated Explosion FX" by adarose, CC BY-NC-SA 4.0: credited on the title
// screen). One mesh, its shape animated: played once wherever something blows up.
const BOOM_MODEL = { geo: null, mat: null, clip: null, R: 1, pool: [] };
if (false) new THREE.GLTFLoader().load('models/explosion/scene.gltf', gltf => {   // (off: the user tried it and went back to the realistic one)
  let src = null; gltf.scene.traverse(o => { if (o.isMesh && !src) src = o; });
  if (!src) return;
  const geo = src.geometry;   // (already upright, its foot at 0: the nodes above it only turn it and turn it back)
  // (how far out it gets at its biggest: its last shape)
  const pos = geo.attributes.position, last = (geo.morphAttributes.position || []).slice(-1)[0];
  let R = 0;
  for (let i = 0; i < pos.count; i++) R = Math.max(R, Math.hypot(pos.getX(i) + (last ? last.getX(i) : 0), pos.getZ(i) + (last ? last.getZ(i) : 0)));
  BOOM_MODEL.R = R || 1;
  const sm = src.material;
  BOOM_MODEL.mat = new THREE.MeshBasicMaterial({ map: sm.emissiveMap || sm.map, color: new THREE.Color(1.6, 1.45, 1.25),   // (brighter than its texture: it's glowing)
    side: THREE.DoubleSide, morphTargets: true, fog: false });
  BOOM_MODEL.geo = geo; BOOM_MODEL.clip = gltf.animations[0] || null; BOOM_MODEL.srcName = src.name;
}, null, err => console.warn('explosion model', err));
function fxBoomModel(at, s) {
  if (!BOOM_MODEL.geo) return false;
  let B = BOOM_MODEL.pool.find(B => !B.m.visible);
  if (!B) {
    const m = new THREE.Mesh(BOOM_MODEL.geo, BOOM_MODEL.mat); m.name = BOOM_MODEL.srcName; m.frustumCulled = false; m.renderOrder = 5;
    const mix = new THREE.AnimationMixer(m), act = BOOM_MODEL.clip ? mix.clipAction(BOOM_MODEL.clip) : null;
    if (act) { act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true; }
    scene.add(m); B = { m, mix, act, t: 0 }; BOOM_MODEL.pool.push(B);
  }
  B.t = 0; B.life = BOOM_MODEL.clip ? BOOM_MODEL.clip.duration : 1.5;
  B.m.visible = true; B.m.position.copy(at); B.m.position.y -= 0.4;
  B.m.rotation.y = rand(0, 6.28); B.m.scale.setScalar(3.3 * s);   // (its fireball about 3 m across per size; its bits fly out much further)
  if (B.act) { B.act.reset(); B.act.play(); }
  return true;
}
function updateBoomModels(dt) {
  for (const B of BOOM_MODEL.pool) {
    if (!B.m.visible) continue;
    B.t += dt; B.mix.update(dt);
    if (B.t >= B.life) { B.m.visible = false; if (B.act) B.act.stop(); }
  }
}

// ---------------------------------------------------------------- a big explosion (a meteor, a bomb, a lava bomb)
// A white flash, then a fireball that boils up and cools from yellow through orange to dark red, a column of
// smoke rolling up after it, a shockwave racing out along the ground, rocks and sparks thrown everywhere, and a
// burst of orange light on everything round it. s: how big (1: a bomb)
const BLAST_LIGHTS = [];
function fxExplosion(at, s = 1) {
  const rs = Math.sqrt(s);
  // the flash: white, then yellow
  fxPart('burst', at, { life: 0.28, s0: 1.8 * s, s1: 13 * s, color: 0xffffff, fade: true });
  fxPart('burst', at, { life: 0.55, s0: 1.4 * s, s1: 10 * s, color: 0xffc81a, fade: true });
  fxPart('burst', at, { life: 0.8, s0: 1, s1: 7 * s, color: 0xff5a00, fade: true });
  // the fireball: balls of flame boiling out, white-hot to orange to dark red
  for (let i = 0; i < 26; i++) {
    const d = V3(rand(-1, 1), rand(0.1, 1.2), rand(-1, 1));
    fxPart('fire', at.clone().addScaledVector(d, 0.6 * s), { life: rand(0.9, 1.6), delay: i < 8 ? 0 : rand(0, 0.15), s0: rand(1.9, 3.3) * s, s1: rand(0.3, 0.8) * s, fade: true, vel: d.multiplyScalar(rand(4, 8) * rs).add(V3(0, 2.5 * s, 0)), drag: 3, spin: 0, color: 0xffe000, c1: i % 3 ? 0xff4000 : 0xe01800 });
  }
  // ...and a mushroom of it, rolling up into the sky
  for (let i = 0; i < 10; i++) fxPart('fire', at.clone().add(V3(rand(-0.4, 0.4) * s, rand(0.5, 1.5) * s, rand(-0.4, 0.4) * s)), { life: rand(1, 1.6), delay: rand(0.05, 0.25), s0: rand(1.6, 2.4) * s, s1: rand(0.6, 1.2) * s, fade: true, vel: V3(rand(-1.5, 1.5), rand(7, 11), rand(-1.5, 1.5)).multiplyScalar(rs), drag: 1.6, spin: 0, color: 0xffc000, c1: 0xe02000 });
  // smoke: black at first, billowing up and spreading, going grey, hanging about a while
  for (let i = 0; i < 20; i++) fxPart('smoke', at.clone().add(V3(rand(-1.2, 1.2) * s, rand(0.3, 2.5) * s, rand(-1.2, 1.2) * s)), { life: rand(2.6, 4.6), delay: rand(0.35, 0.9), s0: rand(1.6, 2.6) * s, s1: rand(4, 6.5) * s, vel: V3(rand(-1.6, 1.6), rand(2.4, 5.2), rand(-1.6, 1.6)).multiplyScalar(rs), drag: 0.8, spin: 0, color: 0x3a2a22, c1: 0xb0aaa2, fade: true });
  // the shockwave, racing out along the ground, and a ring of dust behind it
  const gy = typeof terrainH === 'function' ? Math.max(terrainH(at.x, at.z), at.y - 1.2) : at.y;
  fxPart('ring', V3(at.x, gy + 0.12, at.z), { life: 0.5, s0: 0.5 * s, s1: 13 * s, color: 0xfffbe8, fade: true });
  fxPart('ring', V3(at.x, gy + 0.1, at.z), { life: 0.8, delay: 0.06, s0: 0.4 * s, s1: 8 * s, color: 0xff8a1a, fade: true });
  fxDust(at, 3.2 * s);
  // rocks and burning bits thrown everywhere, some trailing fire and smoke
  for (let i = 0; i < 26 * rs; i++) fxPart(i % 3 ? 'ember' : 'chunk', at, { life: rand(0.8, 1.7), vel: V3(rand(-1, 1), rand(0.6, 2), rand(-1, 1)).normalize().multiplyScalar(rand(9, 20) * rs), grav: 16, s0: rand(0.9, 1.9), s1: 0.3, trail: i % 4 === 0 });
  // a few smaller pops going off round it, just after
  for (let i = 0; i < 4; i++) {
    const p = at.clone().add(V3(rand(-1.5, 1.5) * s, rand(0.3, 1.6) * s, rand(-1.5, 1.5) * s)), dl = rand(0.12, 0.45);
    fxPart('burst', p, { life: 0.2, delay: dl, s0: 0.5 * s, s1: 3 * s, color: 0xfff080, fade: true });
    for (let k = 0; k < 5; k++) fxPart('fire', p, { life: rand(0.4, 0.7), delay: dl, s0: rand(0.9, 1.4) * s, s1: 0.2, fade: true, vel: V3(rand(-3, 3), rand(1, 4), rand(-3, 3)), spin: 0, color: 0xffd800, c1: 0xff3000 });
  }
  boomLight(at, s);
}
// (the light: a few kept ready, so making one never stalls the game)
function boomLight(at, s) {
  let L = BLAST_LIGHTS.find(L => L.t <= 0) || BLAST_LIGHTS[0];
  L.t = 0.9; L.s = s; L.light.position.copy(at).y += 1.5;
  if (typeof hip === 'function' && hip().distanceTo(at) < 18 * s) FX.stop = Math.max(FX.stop, 0.05);   // (a tiny freeze, close up)
}
function fxLightsReady() {
  for (let i = 0; i < 3; i++) { const light = new THREE.PointLight(0xffa830, 0, 40, 1.4); scene.add(light); BLAST_LIGHTS.push({ light, t: 0, s: 1 }); }
}
fxLightsReady();
function updateBlastLights(dt) {
  for (const L of BLAST_LIGHTS) { L.t = Math.max(0, L.t - dt); const k = L.t / 0.9; L.light.intensity = 4.5 * L.s * k * k * (0.85 + 0.3 * Math.random()); L.light.distance = 12 + 12 * L.s; }
}

// a meteor shattering: real-looking chunks of it fly off, glowing hot, bounce about and settle, cooling to
// dark rock, and lie there a while. Big ones hitting you hurt
const SHARDS = [];
const SHARD_GEO = [];
function fxShards(at, s, from) {
  if (!SHARD_GEO.length) for (let i = 0; i < 4; i++) SHARD_GEO.push(rockGeometry(1, rand(0.6, 0.9), rand(0.7, 1)));
  const n = Math.round(6 + 6 * s);
  for (let i = 0; i < n; i++) {
    const z = rand(0.25, 0.6) * Math.sqrt(s);
    const m = outline(new THREE.Mesh(SHARD_GEO[i % SHARD_GEO.length], toonM({ color: col(0x4a3c36), emissive: col(0xff5a10), emissiveIntensity: 1 })), 0.04);
    m.scale.setScalar(z); m.castShadow = true;
    m.position.copy(at).add(V3(rand(-0.5, 0.5), rand(0.2, 0.8), rand(-0.5, 0.5)).multiplyScalar(s));
    scene.add(m);
    const v = V3(rand(-1, 1), rand(0.7, 1.6), rand(-1, 1)).normalize().multiplyScalar(rand(7, 15) * Math.sqrt(s));
    if (from) v.addScaledVector(from, -3);   // (thrown on, the way it was going)
    SHARDS.push({ m, v, z, t: 0, spin: V3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), rest: false, hit: false });
  }
  while (SHARDS.length > 90) { const S0 = SHARDS.shift(); scene.remove(S0.m); S0.m.material.dispose(); }
}
function updateShards(dt) {
  for (let i = SHARDS.length - 1; i >= 0; i--) {
    const S0 = SHARDS[i], m = S0.m;
    S0.t += dt;
    m.material.emissiveIntensity = Math.max(0, 1 - S0.t / 6);   // (cooling)
    if (S0.t > 6 && Math.random() < dt * 3 && S0.t < 9) fxPart('puff', m.position, { life: 0.8, vel: V3(0, 1, 0), s0: 0.4, s1: 0.1, color: 0x9a948c });
    if (S0.t > 20) { m.position.y -= dt * 0.3; if (S0.t > 23) { scene.remove(m); m.material.dispose(); SHARDS.splice(i, 1); continue; } }
    if (S0.rest) continue;
    S0.v.y -= 20 * dt;
    m.position.addScaledVector(S0.v, dt);
    m.rotation.x += S0.spin.x * dt; m.rotation.y += S0.spin.y * dt; m.rotation.z += S0.spin.z * dt;
    if (S0.t < 0.15) fxPart('fire', m.position, { life: 0.3, s0: S0.z * 2, s1: 0.1, fade: true, color: 0xff8a1a });
    else if (Math.random() < dt * 25) fxPart('smoke', m.position, { life: 0.7, s0: S0.z * 1.2, s1: S0.z * 2.5, vel: V3(0, 0.5, 0), spin: 0, color: 0x3a3430, c1: 0x8a847c, fade: true });
    // (the ground, and the water)
    const g = terrainH(m.position.x, m.position.z) + S0.z * 0.4;
    if (m.position.y < g) {
      m.position.y = g;
      if (S0.v.y < -2) { S0.v.y *= -0.35; S0.v.x *= 0.6; S0.v.z *= 0.6; S0.spin.multiplyScalar(0.6); }
      else { S0.rest = true; }
    }
    if (m.position.y < waterH(m.position.x, m.position.z) && m.position.y < g + 0.5 && islandD(m.position.x, m.position.z) > 0) { fxSplash(m.position.clone(), 0.6); scene.remove(m); m.material.dispose(); SHARDS.splice(i, 1); continue; }
    // (hitting you, flying)
    if (!S0.hit && ME.alive && S0.v.lengthSq() > 25 && m.position.distanceTo(hip()) < 0.5 + S0.z) {
      S0.hit = true; hurt(8 + 20 * S0.z, 'a bit of meteor');
      const v = S0.v.clone().setY(Math.max(3, S0.v.y)).multiplyScalar(0.6);
      if (S0.z > 0.4) fling(v, 10); else { P.vel.x += v.x * 0.5; P.vel.z += v.z * 0.5; }
    }
  }
}
function clearShards() { for (const S0 of SHARDS) { scene.remove(S0.m); S0.m.material.dispose(); } SHARDS.length = 0; }

// ---------------------------------------------------------------- every frame
const _fxv = V3();
function updateFX(dt) {
  landings();
  updateDizzy(dt);
  updateFaces(dt);
  updateBlastLights(dt); updateShards(dt); puffSun(); updateFireballs(dt); updateBoomModels(dt);
  for (let i = FX.parts.length - 1; i >= 0; i--) {
    const p = FX.parts[i];
    p.t += dt;
    if (p.t < 0) continue;   // (not yet)
    const k = p.t / p.life;
    if (k >= 1) { p.m.visible = false; FX.parts.splice(i, 1); continue; }
    if (p.col0) p.m.material.color.copy(p.col0).lerp(p.col1, Math.pow(k, 0.6));
    if (p.grav) p.vel.y -= p.grav * dt;
    if (p.drag) p.vel.multiplyScalar(Math.exp(-p.drag * dt));
    p.m.position.addScaledVector(p.vel, dt);
    if (p.trail && Math.random() < dt * 40) fxPart(Math.random() < 0.6 ? 'fire' : 'smoke', p.m.position, Math.random() < 0.6 ? { life: 0.3, s0: 0.7, s1: 0.1, fade: true, spin: 0, color: 0xffb040, c1: 0x802010 } : { life: 0.9, s0: 0.5, s1: 1.2, fade: true, spin: 0, color: 0x3a3430, c1: 0x9a948c });   // (a trail)
    if (p.kind === 'ring' || p.kind === 'scorch') { p.m.quaternion.identity(); if (p.kind === 'scorch') p.m.rotateY(p.rot); }   // (lying flat)
    else { p.m.quaternion.copy(camera.quaternion); if (p.spin) p.m.rotateZ(p.spin * p.t); }
    const puffy = p.kind === 'puff';
    const e = puffy ? Math.sin(Math.min(1, k * 3) * Math.PI / 2) * (1 - k) + 0.01 : 1 - (1 - k) * (1 - k);
    // (fire and smoke: they swell out, then shrink away to nothing at the end. Solid all the way)
    const solid = false, gone = 1;
    p.m.scale.setScalar((puffy ? p.s0 * 1.6 * e : p.s0 + (p.s1 - p.s0) * e) * gone + 0.001);
    if (p.fade && !solid) p.m.material.opacity = p.kind === 'scorch' ? Math.min(1, (1 - k) * 3) * 0.8 : p.kind === 'smoke' ? Math.min(1, (1 - k) * 1.6) * 0.85 : p.kind === 'fire' ? Math.min(1, (1 - k) * 2.5) : (1 - k) * (p.op || 1);   // (fire stays solid and bright, then goes)
  }
  // the comic words follow the spot they popped up at (and don't pile up on each other: a newer one that would
  // cover an older one sits just above it instead)
  const w = innerWidth / 2, h = innerHeight / 2;
  for (let i = FX.words.length - 1; i >= 0; i--) {
    const W = FX.words[i];
    W.t += dt;
    if (W.t > 0.9) { W.el.remove(); FX.words.splice(i, 1); continue; }
    _fxv.copy(W.pos); _fxv.y += W.t * 0.4;
    _fxv.project(camera);
    W.hide = _fxv.z > 1;
    W.x = _fxv.x * w + w; W.y = -_fxv.y * h + h;
  }
  // (what's in the way: the words already placed, and any big banner messages)
  const boxes = [...$('banners').children].map(b => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width * 0.8, h: r.height * 0.8 }; });
  const hits = (x, y, W) => boxes.some(B => Math.abs(x - B.x) < (W.bw + B.w) * 0.5 && Math.abs(y - B.y) < (W.bh + B.h) * 0.5);
  for (const W of FX.words) {
    if (!W.bw) { W.bw = W.el.firstChild.offsetWidth * W.s * 0.9; W.bh = W.el.firstChild.offsetHeight * W.s * 0.8; }   // (its size, once)
    if (W.hide) { W.el.style.display = 'none'; continue; }
    // try where it is; if that's covered, a bit to the right, the left, above, below (and further out)...
    // and stick with the way that worked, so it doesn't jump about
    const tries = [[0, 0], [1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [1, 1], [-1, 1], [0, 2], [2, -1], [-2, -1], [2, 1], [-2, 1], [0, -2], [3, 0], [-3, 0], [0, 3]];
    const order = W.side ? [W.side, ...tries] : tries;
    for (const t of order) {
      const x = W.x + t[0] * W.bw * 1.05, y = W.y + t[1] * W.bh * 1.1;
      if (!hits(x, y, W) && x > W.bw / 2 && x < innerWidth - W.bw / 2 && y > W.bh / 2) { W.x = x; W.y = y; W.side = t; break; }
    }
    boxes.push({ x: W.x, y: W.y, w: W.bw, h: W.bh });
    W.el.style.display = '';
    W.el.style.left = W.x.toFixed(1) + 'px';
    W.el.style.top = W.y.toFixed(1) + 'px';
  }
}
// shake the camera (after it's been placed for this frame)
function shakeCamera(dt) {
  if (FX.shake < 0.002) return;
  const s = FX.shake;
  camera.position.x += rand(-s, s); camera.position.y += rand(-s, s) * 0.7; camera.position.z += rand(-s, s);
  FX.shake *= Math.exp(-12 * dt);
}
