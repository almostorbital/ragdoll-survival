// Building shelters out of scrap.
// Scrap lies all over the island: planks, boards, metal sheets, beams and crates. Grab a piece (hold right
// click) and you hold it up in front of you, wherever you aim: Q spins it, T tips it over, the mouse wheel
// moves it nearer or further. E welds it there, if it's touching something (the ground, a boulder, another
// welded piece). Let go and it drops. Welded pieces stay put: stand on them, hide behind them, climb them
// (grab one to hang on). E with empty hands pries one off.
// Disasters tear pieces loose (meteors, the tornado, the hurricane, the tsunami). Nothing burns. A piece
// that's taking damage glows red, so you can see which part of your shelter is about to go.
// A nailed piece is a prop that's asleep and never wakes (see wake in props.js), so everything that bumps
// into it treats it like the ground. Online, nailing and prying are sent to everyone ('nail', 'unnail').
'use strict';
// (hp: how much battering it takes, welded, before it's torn loose: metal's much tougher. See batter)
const SCRAP_KINDS = [
  // (n: how many on the island: not many, the user wants them hard to find)
  // (model: its model in models/props.glb, from "game props for disasters". Sizes are the models' own, in metres)
  { name: 'plank', model: 'wooden plank', w: 2.18, h: 0.09, d: 0.29, mass: 1.2, color: 0xb98150, n: 14, hp: 150 },
  { name: 'long plank', model: 'wooden plank longer', w: 6.07, h: 0.09, d: 0.29, mass: 3.2, color: 0xa8743f, n: 7, hp: 180 },
  { name: 'wide plank', model: 'wooden plank thicker', w: 2.24, h: 0.09, d: 0.49, mass: 1.6, color: 0xb98150, n: 8, hp: 160 },
  { name: 'board', model: 'wooden sheet', w: 2.35, h: 0.09, d: 1.49, mass: 2.6, color: 0xd2a262, n: 9, hp: 150 },
  { name: 'metal sheet', model: 'metal sheet', w: 2.35, h: 0.09, d: 1.49, mass: 3.4, color: 0xa4b4c0, n: 7, metal: true, hp: 380 },
  { name: 'beam', model: 'wooden beam', w: 2.6, h: 0.24, d: 0.22, mass: 2, color: 0x8a5a32, n: 6, hp: 220 },
  { name: 'long beam', model: 'wooden beam', w: 6.39, h: 0.24, d: 0.22, mass: 4.6, color: 0x7a4e2c, n: 4, hp: 260 },
  { name: 'pallet', model: 'wooden pallet', w: 2.05, h: 0.25, d: 1.97, mass: 2.8, color: 0xc27a3a, n: 4, hp: 220 },
  // bases: concrete slabs set into the ground, to build on. They can't be moved or knocked loose
  // (the user's pillar, from "pillar": at 0.37 of its size, keeping its shape. n 0: placed by placeBase below, four
  // in a square)
  { name: 'slab', w: 5.2, h: 0.5, d: 5.2, mass: 80, color: 0xb4b0a6, n: 0, metal: true, fixed: true, hp: 3000 },   // (under the pillars)
  { name: 'pillar', model: 'Cube', turn: 0, scale: 0.37, w: 0.8, h: 3.67, d: 0.77, mass: 30, color: 0xb4b0a6, n: 0, metal: true, fixed: true, hp: 1500 },
  // (the user's traffic cone, from "cone prop": 0.3 of the model's size (its whole size, with its modifiers: 2.2 m wide, 2.8 m tall). Plastic: acid doesn't eat it)
  { name: 'cone', model: 'Cylinder', turn: 0, scale: 0.3, w: 0.67, h: 0.84, d: 0.67, mass: 0.8, color: 0xff7a1a, n: 6, metal: true, hp: 120 },
  // gadgets (see gadgets.js)
  { name: 'lighter', model: 'lighter', turn: 0, scale: 0.14, w: 1.2, h: 1.62, d: 0.3, mass: 3, color: 0x9a9ca2, n: 5, metal: true, gadget: 'lighter', hp: 200 },   // (a big lighter: pull its lid open, then light it, and its flame sets wood alight. The model: "Zippo Lighter - 60s Style" by Kingy, CC BY-NC 4.0, credited in index.html)
  { name: 'pulley', model: 'pulley', turn: 0, scale: 0.35, w: 0.7, h: 0.7, d: 0.44, mass: 1.5, color: 0x525a66, n: 3, metal: true, gadget: 'pulley', hp: 300 },   // (the user's wheel: weld it up high; a rope over it, a hook each end. See pulley.js)
  { name: 'weight', model: 'weight', turn: 0, scale: 0.45, w: 0.9, h: 0.9, d: 0.9, mass: 25, color: 0x101114, n: 1, metal: true, hp: 600 },   // (the user's weight: the heaviest thing there is, for the pulleys)
  { name: 'bomb', model: 'bomb', w: 0.79, h: 0.46, d: 0.46, mass: 1.5, color: 0x2a2a34, n: 5, metal: true, gadget: 'bomb', hp: 100 },
  { name: 'thruster', model: 'thruster', w: 0.6, h: 0.46, d: 0.6, mass: 2, color: 0xd04a3a, n: 4, metal: true, gadget: 'thruster', hp: 300 },
  // (the user's chair and bench, from "game props chair for disasters": turned round so you sit facing out of
  // them, at half the model's size. seatY, seatZ: where you sit, from the middle of the box)
  { name: 'chair', model: 'wooden chair', turn: -Math.PI / 2, scale: 0.5, w: 0.75, h: 0.99, d: 0.71, seatY: 0.045, seatZ: 0.08, mass: 3, color: 0x8a5a32, n: 3, gadget: 'seat', hp: 200 },
  { name: 'bench', model: 'wooden bench', turn: -Math.PI / 2, scale: 0.5, w: 1.74, h: 0.99, d: 0.71, seatY: 0.045, seatZ: 0.08, mass: 5, color: 0x8a5a32, n: 2, gadget: 'seat', hp: 260 },
  { name: 'fan', model: 'desk fan', turn: 0, scale: 0.0935, w: 0.68, h: 0.9, d: 0.61, mass: 1.2, color: 0x2a64b8, n: 5, metal: true, gadget: 'fan', hp: 200 },   // (blows out of its front, its az: see gadgets.js. The model: "Desk Fan" by Zoinks360, CC BY 4.0, credited in index.html)
  { name: 'button', model: 'button', w: 0.61, h: 0.36, d: 0.61, mass: 0.6, color: 0xe03030, n: 4, metal: true, gadget: 'button', hp: 200 },
];
const BURN_T = 14, TREE_BURN_T = 16;

// a texture for a piece: wood grain, or ridged metal
function scrapMaterial(K) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), base = new THREE.Color(K.color);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, 64, 64);
  if (K.metal) {
    for (let x = 0; x < 64; x += 8) { g.fillStyle = '#' + base.clone().multiplyScalar(1.15).getHexString(); g.fillRect(x, 0, 3, 64); g.fillStyle = '#' + base.clone().multiplyScalar(0.8).getHexString(); g.fillRect(x + 5, 0, 2, 64); }
    g.fillStyle = '#7a5a46'; for (let i = 0; i < 5; i++) { g.globalAlpha = 0.35; g.beginPath(); g.arc(rand(0, 64), rand(0, 64), rand(2, 6), 0, 7); g.fill(); }   // (rust)
  } else {
    g.strokeStyle = '#' + base.clone().multiplyScalar(0.72).getHexString(); g.lineWidth = 1.5;
    for (let y = 4; y < 64; y += rand(5, 9)) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(20, y + rand(-3, 3), 44, y + rand(-3, 3), 64, y); g.stroke(); }
    if (K.name === 'crate') { g.lineWidth = 6; g.strokeRect(3, 3, 58, 58); }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  return toonM({ map: t });
}

// the base to build on: a concrete slab, and four big concrete pillars in a square 3.5 m across on it, standing
// 3 m up out of the ground.
// Put a floor across them. They can't be moved, pried off or knocked down
function placeBase() {
  const K = SCRAP_KINDS.find(K => K.name === 'pillar'), mat = baseMaterial(K), q = new THREE.Quaternion();
  for (let tries = 0; tries < 1500; tries++) {
    // (fussy at first; less so the longer it looks, so there's always a base, even on a small island)
    const k = tries / 1500, p = islandSpot(-4.5 + k); if (!p) continue; const [x, z] = p;
    if (Math.hypot(x, z - 5) < 7 - 3 * k || MESAS.some(M => Math.hypot(M.x - x, M.z - z) < M.r * 1.25 + 4 - 2 * k)) continue;
    if (solids.some(s => !s.noGrab && Math.hypot(s.c.x - x, s.c.z - z) < s.rad + 3.8 - 1.5 * k)) continue;
    // (a slab of concrete under them, its top a little up out of the grass)
    const SK = SCRAP_KINDS.find(K => K.name === 'slab'), sl = addCrate(x, 0, z, SK.w, SK.h, SK.d, SK.color, SK.mass, SK.name);
    sl.mesh.material = baseMaterial(SK); sl.scrap = SK; sl.fric = 0.9; sl.bounce = 0.05;
    placeBox(sl, V3(x, terrainH(x, z) + SK.h / 2 - 0.35, z), q);
    sl.nailed = true; sl.grounded = true; sl.links = new Set(); sl.hp = SK.hp;
    sl.homePts = sl.pts.map(v => v.clone()); sl.home = sl.c.clone(); sl.sleep = true;
    for (const [dx, dz] of [[-1.75, -1.75], [1.75, -1.75], [-1.75, 1.75], [1.75, 1.75]]) {
      const px = x + dx, pz = z + dz, pr = addCrate(px, 0, pz, K.w, K.h, K.d, K.color, K.mass, K.name);
      pr.mesh.material = mat; pr.scrap = K; pr.fric = 0.9; pr.bounce = 0.05;
      placeBox(pr, V3(px, terrainH(px, pz) + K.h / 2 - 0.65, pz), q);
      pr.nailed = true; pr.grounded = true; pr.links = new Set(); pr.hp = K.hp;
      pr.homePts = pr.pts.map(v => v.clone()); pr.home = pr.c.clone(); pr.sleep = true;
    }
    return;
  }
}
// a few concrete pillars sticking straight out of the side of each cliff, at different heights: something to
// start building off (weld to them, like the base's pillars: they never come loose)
function cliffPillars() {
  // (a path of them up each plateau's cliff: a staircase winding round it, each a step higher than the last and
  // just along from it, from the ground below right up to its top, so you can hop up from one to the next. The
  // user's call)
  const K = SCRAP_KINDS.find(K => K.name === 'pillar'), mat = baseMaterial(K), RISE = 0.75, GAP = 1.15;
  for (const M of MESAS) {
    const top = M.top != null ? M.top : terrainH(M.x, M.z);
    // (a start round it where every step's over open ground, lower than the step: not the sea, not a higher plateau)
    let best = null;
    for (let t = 0; t < 24 && !best; t++) {
      const a0 = rand(0, 6.28), dir = rand(0, 1) < 0.5 ? 1 : -1, steps = [];
      let a = a0, y = null, ok = true;
      for (let i = 0; i < 40; i++) {
        const edge = mesaEdge(M, a), gx = M.x + Math.cos(a) * (edge + 1.6), gz = M.z + Math.sin(a) * (edge + 1.6);
        if (islandD(gx, gz) > -1) { ok = false; break; }
        const ground = terrainH(gx, gz);
        if (y == null) y = ground + 0.65;
        if (ground > y - 0.5 || ground > top - 1.2) { ok = false; break; }
        steps.push({ a, y, edge });
        y += RISE;
        if (y > top - 0.55) break;
        a += dir * GAP / edge;
      }
      if (ok && steps.length && steps[steps.length - 1].y > top - 0.55 - RISE) best = steps;
    }
    if (!best) continue;
    for (const st of best) {
      const dir = V3(Math.cos(st.a), 0, Math.sin(st.a)), out = st.edge + 0.3 + K.h / 2 - 1.3;   // (1.3 m of it buried in the rock)
      const c = V3(M.x + dir.x * out, st.y - K.w / 2, M.z + dir.z * out);   // (its top: the step)
      const pr = addCrate(c.x, 0, c.z, K.w, K.h, K.d, K.color, K.mass, K.name);
      pr.mesh.material = mat; pr.scrap = K; pr.fric = 0.9; pr.bounce = 0.05;
      placeBox(pr, c, new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir));
      pr.nailed = true; pr.grounded = true; pr.links = new Set(); pr.hp = K.hp;
      pr.homePts = pr.pts.map(v => v.clone()); pr.home = pr.c.clone(); pr.sleep = true;
    }
  }
}
// concrete, a bit speckled, with a darker edge
function baseMaterial(K) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), base = new THREE.Color(K.color);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 140; i++) { g.fillStyle = '#' + base.clone().multiplyScalar(rand(0.82, 1.1)).getHexString(); g.fillRect(rand(0, 64), rand(0, 64), 2, 2); }
  g.strokeStyle = '#' + base.clone().multiplyScalar(0.72).getHexString(); g.lineWidth = 4; g.strokeRect(2, 2, 60, 60);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  return toonM({ map: t });
}
// somewhere tucked away, for the mischief: up on a plateau (you'll have to build up to it), behind a
// boulder, or at the foot of a plateau's cliff
function hideSpot() {
  const r = Math.random(), boulders = solids.filter(s => !s.noGrab && s.rad > 0.7);
  if (r < 0.4 && MESAS.length) {
    const M = MESAS[Math.floor(Math.random() * MESAS.length)], a = rand(0, 6.28), d = M.volcano ? rand(0.4, 0.72) * M.r : Math.sqrt(Math.random()) * M.r * 0.7;   // (not down in the crater)
    return [M.x + Math.cos(a) * d, M.z + Math.sin(a) * d];
  }
  if (r < 0.8 && boulders.length) {
    const s = boulders[Math.floor(Math.random() * boulders.length)];
    const ox = s.c.x - ISLE_MID.x, oz = s.c.z - ISLE_MID.z, l = Math.hypot(ox, oz) || 1, a = Math.atan2(oz, ox) + rand(-0.5, 0.5), d = s.rad * 0.8 + 0.45;
    const x = s.c.x + Math.cos(a) * d, z = s.c.z + Math.sin(a) * d;
    return islandD(x, z) < -1.5 ? [x, z] : null;
  }
  if (MESAS.length) {
    const M = MESAS[Math.floor(Math.random() * MESAS.length)], a = rand(0, 6.28), R = mesaEdge(M, a) + 0.8;
    const x = M.x + Math.cos(a) * (R + 0.6), z = M.z + Math.sin(a) * (R + 0.6);   // (tucked in at the foot of the cliff, not in it)
    return islandD(x, z) < -1.5 ? [x, z] : null;
  }
  return null;
}
// put a box prop exactly here, turned like this
function placeBox(pr, c, q) {
  for (let i = 0; i < 8; i++) { pr.pts[i].copy(pr.local[i]).applyQuaternion(q).add(c); pr.prev[i].copy(pr.pts[i]); }
  boxFrame(pr);
}
// scrap all over the island (built with the island: online, the same scrap in the same places for everyone)
function buildScrap() {
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const T of TREES) T.leafColor = T.mats[1].color.clone();   // (for when they grow back after a fire)
  for (const K of SCRAP_KINDS) {
    const mat = K.gadget ? null : K.fixed ? baseMaterial(K) : scrapMaterial(K);
    for (let k = 0, tries = 0, N = K.n ? Math.max(1, Math.round(K.n * 0.65)) : 0; k < N && tries < 600; tries++) {   // (fewer: the island's smaller)
      // (the mischief: mostly hidden away. Bases: on flat open ground, well apart)
      const p = K.gadget && Math.random() < 0.75 ? hideSpot() : islandSpot(K.fixed ? -5 : -2); if (!p) continue; const [x, z] = p;
      if (K.fixed && (MESAS.some(M => Math.hypot(M.x - x, M.z - z) < M.r * 1.35 + 4) || props.some(o => o.scrap && o.scrap.fixed && o.c.distanceTo(V3(x, o.c.y, z)) < 9))) continue;
      if (Math.hypot(x, z - 5) < (K.fixed ? 6 : 2.5) || (K.gadget ? solids.some(s => !s.noGrab && obbContact(s, V3(x, terrainH(x, z) + 0.3, z), 0.45) > 0) : solids.some(s => !s.noGrab && Math.hypot(s.c.x - x, s.c.z - z) < s.rad + 1.2 + (K.fixed ? 2.5 : 0)))) continue;
      if (byCliff(x, z, Math.hypot(K.w, K.d) / 2 + 0.2)) continue;   // (not half in a cliff)
      const pr = addCrate(x, 0, z, K.w, K.h, K.d, K.color, K.mass, K.name);
      if (mat) pr.mesh.material = mat;
      else { scene.remove(pr.mesh); pr.mesh = gadgetMesh(K); pr.gadget = K.gadget; }
      pr.scrap = K; pr.fric = 0.75; pr.bounce = 0.05;
      e.set(0, rand(0, Math.PI * 2), 0); q.setFromEuler(e);
      placeBox(pr, V3(x, terrainH(x, z) + K.h / 2 + (K.fixed ? -0.08 : 0.02), z), q);
      if (K.fixed) { pr.nailed = true; pr.grounded = true; pr.links = new Set(); pr.hp = K.hp; pr.fric = 0.9; }   // (set in the ground)
      pr.homePts = pr.pts.map(v => v.clone());
      pr.home = pr.c.clone(); pr.sleep = true;
      k++;
    }
  }
  placeBase(); cliffPillars(); fillBoxes(); makeHooks();
}
// (each balloon box starts with three balloons in it, flat; and gets them back at the start of every round)
function fillBoxes() {
  const free = props.filter(p => p.gadget === 'balloon' && !p.inBox);
  for (const b of props) if (b.gadget === 'box') { b.homeBalloons = free.splice(0, 3); refillBox(b); }
}
function refillBox(b) {
  b.open = false; b.shutT = 0; b.lidK = 0;
  for (const bal of b.homeBalloons || []) {
    if (bal.inBox === b) continue;
    bal.gone = false; bal.inflated = false; bal.blow = null; if (bal.mesh.userData.ball) balloonShape(bal.mesh, 0);
    storeBalloon(bal, b, false, true);
  }
}

// ---------------------------------------------------------------- the props' own models (models/props.glb)
// To the physics, every piece is still a box. Its model is turned (its longest side along the box's longest)
// and stretched to fit that box exactly. The island's built before the models arrive, so the pieces start as
// plain boxes and get dressed once they're in (before anyone can play).
const PROP_MODELS = {};
const _pmKey = n => n.replace(/[\s_]+/g, '').toLowerCase();
function propParts(K) {
  if (K.parts) return K.parts;
  const src = PROP_MODELS[_pmKey(K.model)]; if (!src) return null;
  src.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(src), size = bb.getSize(V3()), mid = bb.getCenter(V3());
  if (K.turn != null) {
    // (turned round and scaled evenly, keeping its shape: sitting on the ground, in the middle of its box)
    const M = new THREE.Matrix4().makeScale(K.scale, K.scale, K.scale).multiply(new THREE.Matrix4().makeRotationY(K.turn)).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z));
    K.parts = [];
    src.traverse(o => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(M);
      faceOut(geo); geo.computeBoundingSphere();
      K.parts.push({ geo, mat: toonM({ color: o.material.name ? o.material.color.clone() : col(K.color), map: o.material.map || null }), name: o.material.name || '', obj: o.name });
    });
    return K.parts;
  }
  const have = [size.x, size.y, size.z], want = [K.w, K.h, K.d], at = [mid.x, mid.y, mid.z];
  const rank = a => [0, 1, 2].sort((i, j) => a[j] - a[i] || i - j);
  const rh = rank(have), rw = rank(want), from = [];
  for (let k = 0; k < 3; k++) from[rw[k]] = rh[k];
  const sc = [0, 1, 2].map(i => want[i] / Math.max(1e-4, have[from[i]]));
  // (swapping two axes would turn it inside out, like a mirror: flip it back along its thinnest side)
  const odd = (from[0] > from[1]) + (from[0] > from[2]) + (from[1] > from[2]);
  if (odd % 2) sc[rw[2]] *= -1;
  const r = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (let i = 0; i < 3; i++) { r[i][from[i]] = sc[i]; r[i][3] = -sc[i] * at[from[i]]; }
  const M = new THREE.Matrix4().set(...r[0], ...r[1], ...r[2], 0, 0, 0, 1);
  K.parts = [];
  src.traverse(o => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(M);
    faceOut(geo);
    geo.computeBoundingSphere();
    K.parts.push({ geo, mat: toonM({ color: o.material.color.clone() }), name: o.material.name || '' });
  });
  return K.parts;
}
// (a model scaled by a minus number in Blender comes out inside out: you'd see its inside, all covered by its
// black outline. Its volume, counted from how its faces wind, comes out negative: turn them all round. Then
// work its normals out afresh from its faces, so they point out too)
function faceOut(geo) {
  const P = geo.attributes.position;
  if (!geo.index) geo.setIndex([...Array(P.count).keys()]);
  const I = geo.index.array, a = V3(), b = V3(), c = V3();
  let vol = 0;
  for (let t = 0; t < I.length; t += 3) { a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]); c.fromBufferAttribute(P, I[t + 2]); vol += a.dot(b.cross(c)); }
  if (vol < 0) for (let t = 0; t < I.length; t += 3) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; }
  geo.index.needsUpdate = true;
  geo.computeVertexNormals();
  return vol < 0;
}
function propModel(K) {
  const parts = propParts(K); if (!parts || !parts.length) return null;
  const one = p => { const m = outline(new THREE.Mesh(p.geo, p.mat), 0.018); m.castShadow = m.receiveShadow = true; return m; };
  let mesh;
  if (parts.length === 1) mesh = one(parts[0]);
  else {
    mesh = new THREE.Group();
    for (const p of parts) {
      const m = one(p); mesh.add(m);
      if (K.gadget === 'button' && p.name === 'button') { mesh.userData.cap = m; m.userData.y0 = 0; }
      if (K.gadget === 'fan' && /blade/.test(p.obj || '')) {
        // (the fan's blades: turning round their own middle, about the way it blows)
        if (!p.mid) { p.geo.computeBoundingBox(); p.mid = p.geo.boundingBox.getCenter(V3()); p.geo = p.geo.clone().translate(-p.mid.x, -p.mid.y, -p.mid.z); m.geometry = p.geo; m.children.forEach(c => c.geometry = p.geo); }
        m.position.copy(p.mid); mesh.userData.blades = m; m.userData.ax = 'z';
      }
      if (K.gadget === 'lighter' && /lid/.test(p.obj || '')) {
        // (the lighter's lid: hinged at its bottom corner, on the -x side, so it flips open sideways)
        if (!p.hinge) { p.geo.computeBoundingBox(); const bb = p.geo.boundingBox; p.hinge = V3(bb.min.x, bb.min.y, 0); p.geo = p.geo.clone().translate(-p.hinge.x, -p.hinge.y, 0); }
        m.geometry = p.geo; m.children.forEach(c => c.geometry = p.geo);
        if (!p.tip) { p.geo.computeBoundingBox(); p.tip = V3(p.geo.boundingBox.max.x, p.geo.boundingBox.max.y, 0); }
        m.position.copy(p.hinge); mesh.userData.lid = m; mesh.userData.hinge = p.hinge; mesh.userData.tip = p.tip;
      }
      if (K.gadget === 'box' && /door/.test(p.obj || '')) {
        // (a lid flap: hinged along its outside edge, so it swings up and open)
        if (!p.hinge) { p.geo.computeBoundingBox(); const bb = p.geo.boundingBox, out = bb.max.x + bb.min.x < 0 ? -1 : 1; p.hinge = V3(out < 0 ? bb.min.x : bb.max.x, bb.min.y, 0); p.side = out; p.geo = p.geo.clone().translate(-p.hinge.x, -p.hinge.y, 0); }
        m.geometry = p.geo; m.children.forEach(c => c.geometry = p.geo);
        m.position.copy(p.hinge); m.userData.side = p.side; (mesh.userData.flaps = mesh.userData.flaps || []).push(m);
      }
    }
  }
  if (K.gadget === 'bomb') addFuse(mesh, K);
  scene.add(mesh);
  return mesh;
}
// (a bomb's fuse: a little cord curling up out of the end of the bundle. Lit, it burns down shorter and shorter
// with the sparks at its tip. The user's call)
const FUSE_SEGS = 14, FUSE_RAD = 6;
function addFuse(mesh, K) {
  const x0 = K.w / 2 - 0.03;
  const path = new THREE.CatmullRomCurve3([V3(x0, 0.02, 0), V3(x0 + 0.1, 0.05, 0.01), V3(x0 + 0.16, 0.14, -0.02), V3(x0 + 0.15, 0.25, 0.02)]);
  const geo = new THREE.TubeGeometry(path, FUSE_SEGS, 0.017, FUSE_RAD, false);
  const f = outline(new THREE.Mesh(geo, toonM({ color: col(0xd8c08a) })), 0.008);
  f.castShadow = true; mesh.add(f);
  mesh.userData.fuse = f; mesh.userData.fusePath = path;
}
const _fzt = V3();
function fuseTip(pr, out) {   // (where the end of its fuse is, burning down as it goes: in the world)
  const M = pr.mesh.userData, k = pr.fuse > 0 ? clamp(pr.fuse / (pr.fuse0 || FUSE_T), 0.05, 1) : 1;
  if (!M.fusePath) return out.copy(pr.c).addScaledVector(pr.ay, pr.h.y + 0.08);
  M.fusePath.getPoint(k, out);
  return pr.mesh.localToWorld(out);
}
function updateFuseLook(pr) {
  const M = pr.mesh.userData; if (!M.fuse) return;
  const k = pr.fuse > 0 ? clamp(pr.fuse / (pr.fuse0 || FUSE_T), 0.05, 1) : 1;
  M.fuse.geometry.setDrawRange(0, Math.ceil(FUSE_SEGS * k) * FUSE_RAD * 6);
}
// (the models are in: swap every piece's plain box for its model)
function keepModels(gltf) { gltf.scene.traverse(o => { if (o.parent === gltf.scene) PROP_MODELS[_pmKey(o.name)] = o; }); gltf.scene.updateMatrixWorld(true); }
function dressScrap() {
  for (const pr of props) {
    const K = pr.scrap; if (!K || !K.model) continue;
    const m = propModel(K); if (!m) continue;
    m.position.copy(pr.mesh.position); m.quaternion.copy(pr.mesh.quaternion); m.visible = pr.mesh.visible;
    scene.remove(pr.mesh); pr.mesh = m;
    pr.burnMat = pr.glowMats = pr.baseCol = null;
  }
}

// ---------------------------------------------------------------- boxes and lines
// does the line from a to b go through box s (a prop or a solid: c, ax/ay/az, h)? How far along (0 to 1), or -1
const _bsA = V3(), _bsD = V3();
function segBox(s, a, b) {
  _bsA.subVectors(a, s.c); _bsD.subVectors(b, a);
  let t0 = 0, t1 = 1;
  for (const [A, half] of [[s.ax, s.h.x], [s.ay, s.h.y], [s.az, s.h.z]]) {
    const po = _bsA.dot(A), pd = _bsD.dot(A);
    if (Math.abs(pd) < 1e-9) { if (Math.abs(po) > half) return -1; continue; }
    let ta = (-half - po) / pd, tb = (half - po) / pd;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return -1;
  }
  return t0;
}
// the first nailed piece (or boulder, or tree trunk) on the line from a to b: [thing, how far along], or null
function firstInWay(a, b, boulders = true) {
  let best = null, bt = 2;
  const check = s => { const t = segBox(s, a, b); if (t >= 0 && t < bt) { bt = t; best = s; } };
  for (const pr of props) if (pr.nailed || pr.group) check(pr);
  if (boulders) for (const s of solids) if (!s.noGrab) check(s);
  return best ? [best, bt] : null;
}
// is something nailed up over p (a roof)? The piece, or null
const _bcv = V3();
function roofOver(p, up = 14) {
  _bcv.set(p.x, p.y + up, p.z);
  let best = null, bt = 2;
  for (const pr of props) {
    if (!(pr.nailed || pr.group) || Math.abs(pr.c.x - p.x) > pr.rad || Math.abs(pr.c.z - p.z) > pr.rad || pr.c.y < p.y) continue;
    const t = segBox(pr, p, _bcv); if (t >= 0 && t < bt) { bt = t; best = pr; }
  }
  return best;
}

// ---------------------------------------------------------------- welding, prying, breaking loose
// A piece only welds on if it's touching something: the ground, a boulder, or another welded piece. Each
// welded piece remembers what it's welded to. Knock one loose (or burn it) and anything no longer joined to
// the ground, through other pieces, comes loose too and falls.
const _bwq = V3();
// points all over a box: its corners, the middles of its edges and faces, and its middle
// (points over its surface, no more than about 0.35 m apart: so a big piece, like the base's pillars and slab,
// counts as touching wherever you put something against it, not just at its corners and middles)
function boxSamples(pr) {
  const out = [], n = v => Math.min(14, Math.max(1, Math.ceil(v * 2 / 0.35))), nx = n(pr.h.x), ny = n(pr.h.y), nz = n(pr.h.z);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) for (let k = 0; k <= nz; k++) {
    if (i > 0 && i < nx && j > 0 && j < ny && k > 0 && k < nz) continue;   // (just its surface)
    out.push(pr.c.clone().addScaledVector(pr.ax, (i / nx * 2 - 1) * pr.h.x).addScaledVector(pr.ay, (j / ny * 2 - 1) * pr.h.y).addScaledVector(pr.az, (k / nz * 2 - 1) * pr.h.z));
  }
  return out;
}
// what a piece is touching: the ground (or a boulder), and which welded pieces
function touching(pr) {
  const S = boxSamples(pr), res = { ground: false, pieces: new Set(), groups: new Set() };
  for (const p of S) {
    if (islandD(p.x, p.z) < 0.3 && p.y < terrainH(p.x, p.z) + 0.15) { res.ground = true; break; }
    if (solids.some(s => !s.noGrab && s.c.distanceTo(p) < s.rad + 0.3 && obbContact(s, p, 0.12) > 0)) { res.ground = true; break; }
  }
  for (const o of props) {
    if (o === pr || !(o.nailed || (o.group && o.group !== pr.group)) || o.gone || o.c.distanceTo(pr.c) > o.rad + pr.rad + 0.3) continue;
    if (S.some(p => obbContact(o, p, 0.12) > 0) || boxSamples(o).some(p => obbContact(pr, p, 0.12) > 0)) (o.group ? res.groups.add(o.group) : res.pieces.add(o));
  }
  return res;
}
// weld it where it is. Returns false (and does nothing) if it isn't touching anything. (force: a friend
// welded it, online: weld it whatever)
function nail(pr, mine, force) {
  if (pr.gone) return false;
  boxFrame(pr);
  const T = touching(pr);
  // (against something that's flying: it's part of that now, see gadgets.js)
  if (T.groups.size) { joinGroup(pr, [...T.groups][0], mine); return true; }
  if (!T.ground && !T.pieces.size && !force) return false;
  if (CARRY.pr === pr) CARRY.pr = null;
  for (const h of hands) if (h.pr === pr) h.pr = null;
  pr.held = false; pr.heldBy = null; pr.netT = 0; pr.mineT = 0; pr.debris = 0;
  pr.nailed = true; pr.sleep = true; pr.hp = pieceHP(pr);
  pr.grounded = T.ground || (force && !T.pieces.size);
  pr.links = T.pieces;
  for (const o of T.pieces) (o.links || (o.links = new Set())).add(pr);
  for (let i = 0; i < 8; i++) pr.prev[i].copy(pr.pts[i]);
  sfx('weld', pr.c);
  balloonsLift(pr);   // (enough balloons on it, and the whole thing floats off: see gadgets.js)
  for (let i = 0; i < 6; i++) fxPart('ember', pr.c, { life: 0.3, vel: V3(rand(-1, 1), rand(0.5, 1.5), rand(-1, 1)).normalize().multiplyScalar(4), grav: 14, s0: 0.5, s1: 0.1, color: 0xfff0a0 });   // (sparks)
  if (mine && NET.on) netSend({ t: 'nail', i: props.indexOf(pr), p: pr.pts.flatMap(q => [r3(q.x), r3(q.y), r3(q.z)]) });
  return true;
}
function detach(pr) {
  pr.nailed = false; pr.grounded = false;
  if (pr.links) for (const o of pr.links) o.links && o.links.delete(pr);
  pr.links = new Set();
}
// anything welded that's no longer joined to the ground falls
function collapse() {
  const held = new Set(), todo = props.filter(pr => pr.nailed && pr.grounded);
  for (const pr of todo) held.add(pr);
  while (todo.length) { const pr = todo.pop(); for (const o of pr.links || []) if (o.nailed && !held.has(o)) { held.add(o); todo.push(o); } }
  for (const pr of props) if (pr.nailed && !held.has(pr)) { detach(pr); wake(pr); }
}
// it comes loose (v: flung this fast, this way). mine: tell everyone
function unnail(pr, mine, v) {
  if (pr.group) {   // (off something flying)
    leaveGroup(pr); wake(pr);
    if (v) flingProp(pr, v);
    if (mine && NET.on) netSend({ t: 'unnail', i: props.indexOf(pr), v: v ? [r3(v.x), r3(v.y), r3(v.z)] : undefined });
    return;
  }
  if (!pr.nailed) return;
  detach(pr); wake(pr);
  if (v) flingProp(pr, v);
  if (mine && NET.on) netSend({ t: 'unnail', i: props.indexOf(pr), v: v ? [r3(v.x), r3(v.y), r3(v.z)] : undefined });
  collapse();
}
// Battered by a disaster (a meteor, a bomb, the tornado, the wind, the wave): a welded piece takes a beating
// and, once it's had enough (its hp: metal lasts much longer than wood), it's torn loose. So a well-built
// shelter lasts a while, and wears down. (Online, the host keeps count, and says when one comes loose)
const pieceHP = pr => (pr.scrap && pr.scrap.hp) || 150;
const DENT = col(0x6a6a6a);
function batter(pr, dmg, v) {
  if (!(pr.nailed || pr.group) || pr.gone) return;
  pr.glow = Math.min(1, (pr.glow || 0) + 0.4 + dmg / 50);   // (it glows red while it's taking a beating)
  if (Math.random() < 0.5) fxPart('chunk', pr.c, { life: 0.5, vel: V3(rand(-1, 1), rand(1, 2), rand(-1, 1)).multiplyScalar(3), grav: 14, s0: 0.5, s1: 0.2, color: pr.scrap ? pr.scrap.color : 0x888888 });
  if (NET.on && !isHost()) return;
  if (pr.gadget === 'bomb') { lightFuse(pr, 0.3 + Math.random() * 0.3, true); return; }   // (a bomb: it goes off)
  if (pr.gadget === 'balloon') { popBalloon(pr, true); return; }
  if (pr.hp == null) pr.hp = pieceHP(pr);
  pr.hp -= dmg;
  const m = ownMat(pr); if (m && !(pr.fire > 0)) m.color.copy(pr.baseCol).lerp(DENT, 0.65 * clamp(1 - pr.hp / pieceHP(pr), 0, 1));   // (darker, more battered)
  if (pr.scrap && pr.scrap.fixed) pr.hp = Math.max(pr.hp, 1);   // (a base: chipped, never knocked loose)
  if (pr.hp <= 0) unnail(pr, true, v);
}
// (a piece's own copy of its material, to darken it: burnt, battered)
const ownMat = pr => {
  if (!pr.mesh.material) return null;
  if (!pr.burnMat) { pr.burnMat = pr.mesh.material = pr.mesh.material.clone(); pr.baseCol = pr.burnMat.color.clone(); }
  return pr.burnMat;
};
// (a piece being damaged glows red, fading once it stops)
function glowMats(pr) {
  if (pr.glowMats) return pr.glowMats;
  const out = [];
  if (pr.mesh.material) { const m = ownMat(pr); if (m && m.emissive) out.push(m); }
  else pr.mesh.traverse(o => { if (o.material && o.material.emissive) { o.material = o.material.clone(); out.push(o.material); } });
  return (pr.glowMats = out);
}
function updateGlow(dt) {
  const w = 0.8 + 0.2 * Math.sin(performance.now() * 0.025);
  for (const pr of props) {
    if (!(pr.glow > 0)) continue;
    pr.glow = Math.max(0, pr.glow - dt * 1.8);
    const k = pr.gone ? 0 : Math.min(1, pr.glow) * w;
    for (const m of glowMats(pr)) m.emissive.setRGB(0.9 * k, 0.06 * k, 0.03 * k);
  }
}
// (from a friend online)
function netNail(m) {
  const pr = props[m.i]; if (!pr || pr.type !== 'box') return;
  for (let k = 0; k < 8; k++) pr.pts[k].set(m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2]);
  boxFrame(pr); nail(pr, false, true);
}
function netUnnail(m) { const pr = props[m.i]; if (pr) unnail(pr, false, m.v ? V3(...m.v) : null); }

// ---------------------------------------------------------------- holding a piece, and welding it
// Grab a piece of scrap (hold right click) and it floats in front of you, wherever you aim. Q spins it, T
// tips it over, the mouse wheel moves it nearer or further. E welds it there. Let go and it drops.
const BUILD = { ghost: null, canWeld: false, checkT: 0, failT: 0, pry: null, pryT: 0 };
const CARRY = { pr: null, dist: 2, q: new THREE.Quaternion() };
const _ccax = V3(), _byq = new THREE.Quaternion(), _btq = new THREE.Quaternion(), _bcq = new THREE.Quaternion(), _bcc = V3(), _bcdir = V3(), _bcpt = V3(), _bup = V3(0, 1, 0), _brt = V3(1, 0, 0);
const yawQ = (yaw, out) => out.setFromAxisAngle(_bup, yaw);
function startCarry(pr) {
  if (CARRY.pr || pr.nailed || pr.gone) return false;
  CARRY.pr = pr; pr.held = true; pr.heldBy = playerBody; pr.netT = 0; wake(pr);
  boxFrame(pr);
  CARRY.dist = clamp(cam.look.distanceTo(pr.c), 1.3 + pr.rad * 0.6, 4.5);
  CARRY.lift = 0;
  // (its turn is kept relative to the way you're facing, so it turns with you)
  CARRY.q.copy(yawQ(cam.yaw, _byq).invert()).multiply(pr.q);
  BUILD.checkT = 0;
  return true;
}
function dropCarry() {
  const pr = CARRY.pr; CARRY.pr = null;
  if (!pr || pr.nailed) return;
  hookOn(pr, hookNear(pr), true);   // (let go by a pulley's hook: it hangs on it. See pulley.js)
  pr.held = false; pr.heldBy = null; pr.lastBy = playerBody; pr.grace = 0.6; pr.noBody = 0.3; pr.sleep = false;
}
// (where you're putting it, moved out of anything it would sink into: other pieces, rocks, cliffs. It can touch
// them, to be welded on, but not go inside them. Not used any more: the user wanted pieces able to go into each other again)
const _ccT = { c: V3(), ax: V3(), ay: V3(), az: V3(), h: V3(), rad: 0 }, _ccp = V3(), _ccpush = V3(), _ccn = V3(), _ccm = new THREE.Matrix4();
function carryClear(pr, c, q) {
  const T = _ccT; T.c.copy(c); T.h.copy(pr.h); T.rad = pr.rad;
  _ccm.makeRotationFromQuaternion(q); _ccm.extractBasis(T.ax, T.ay, T.az);
  const others = [];
  for (const o of props) if (o !== pr && o.type === 'box' && !o.gone && !(o.held && o.heldBy === playerBody) && o.c.distanceTo(c) < o.rad + pr.rad + 0.3) others.push(o);
  for (const s of solids) if (s.c && s.h && s.c.distanceTo(c) < s.rad + pr.rad + 0.3) others.push(s);
  if (!others.length) return;
  for (let it = 0; it < 5; it++) {
    let moved = false;
    for (const o of others) {
      _ccpush.set(0, 0, 0); let best = 0;
      // (bits of the piece inside it...)
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        _ccp.copy(T.c).addScaledVector(T.ax, i * T.h.x * 0.98).addScaledVector(T.ay, j * T.h.y * 0.98).addScaledVector(T.az, k * T.h.z * 0.98);
        const d = obbContact(o, _ccp, 0);
        if (d > best) { best = d; _ccpush.copy(CN).multiplyScalar(d); }
      }
      // (...or its corners inside the piece)
      const pts = o.pts || null;
      if (pts) for (const p of pts) { const d = obbContact(T, p, 0); if (d > best) { best = d; _ccpush.copy(CN).multiplyScalar(-d); } }
      if (best > 0.002) { T.c.add(_ccpush); moved = true; }
    }
    if (!moved) break;
  }
  c.copy(T.c);
}
// (the spot in front of your chest your hands hold a piece at: a bit higher or lower as you look up or down, or
// lift it with the wheel)
const _hsf = V3();
function holdSpot(out, look) {
  shoulderMid(body.pos, out).addScaledVector(fwdOf(cam.yaw, _hsf), 0.32);
  out.y += -0.2 + look * 0.35 + (CARRY.lift || 0);
  return out;
}
// one frame of carrying: it glides to where you're aiming
function carry(dt) {
  const pr = CARRY.pr;
  if (hit('turn')) CARRY.q.premultiply(_btq.setFromAxisAngle(_bup, Math.PI / 4));
  if (hit('tilt')) CARRY.q.premultiply(_btq.setFromAxisAngle(_brt, Math.PI / 4));
  // (the wheel: lift it higher or lower in your hands)
  if (mouse.wheel) { CARRY.lift = clamp((CARRY.lift || 0) + mouse.wheel * 0.08, -0.5, 0.6); mouse.wheel = 0; }
  _bcq.copy(yawQ(cam.yaw, _byq)).multiply(CARRY.q);
  // (held in both hands, close in front of your chest: its near side just in front of you, a bit higher or lower
  // as you look up or down. The user's call)
  _bcdir.subVectors(cam.look, camera.position).normalize();
  const look = clamp(_bcdir.y, -0.7, 0.7);
  fwdOf(cam.yaw, _bcdir);
  _bcpt.set(0, 1, 0).applyQuaternion(_bcq);
  const ext = d => {   // (how far it reaches out from its middle, along d, turned as it'll be)
    let e = 0;
    _ccax.set(1, 0, 0).applyQuaternion(_bcq); e += Math.abs(d.dot(_ccax)) * pr.h.x;
    _ccax.set(0, 1, 0).applyQuaternion(_bcq); e += Math.abs(d.dot(_ccax)) * pr.h.y;
    _ccax.set(0, 0, 1).applyQuaternion(_bcq); e += Math.abs(d.dot(_ccax)) * pr.h.z;
    return e;
  };
  // (where your hands hold it: just in front of your chest. Narrow, it sits between your hands; wide, like a plank
  // held across, your hands hold its near edge and it sticks out in front)
  holdSpot(_bcc, look);
  if (ext(_ccax.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw))) >= 0.3) _bcc.addScaledVector(_bcdir, ext(_bcdir) - 0.04);
  _bcc.y = Math.max(_bcc.y, terrainH(_bcc.x, _bcc.z) + ext(_bup) + 0.03);
  const k = 1 - Math.exp(-16 * dt), keep = H / Math.max(dt, H);
  for (let i = 0; i < 8; i++) {
    _bcpt.copy(pr.local[i]).applyQuaternion(_bcq).add(_bcc);
    const p = pr.pts[i], was = pr.prev[i].copy(p);
    p.lerp(_bcpt, k);
    was.lerpVectors(p, was, keep);   // (so it flies on at the speed it was going if you let go)
  }
  boxFrame(pr);
  pr.noBody = 0.3;
}

function updateBuild(dt) {
  if (CARRY.pr && (!held('grab') || body.limp || !ME.alive || CARRY.pr.gone || CARRY.pr.nailed)) dropCarry();
  if (!ME.alive || body.limp) return;
  const chest = shoulderMid(body.pos, _bwq);
  if (CARRY.pr) {
    carry(dt);
    const pr = CARRY.pr;
    if ((BUILD.checkT -= dt) < 0) { BUILD.checkT = 0.2; const T = touching(pr); BUILD.canWeld = T.ground || T.pieces.size > 0; }
    BUILD.failT -= dt;
    let keys = `${keyName(BINDS.turn[0])}: spin · ${keyName(BINDS.tilt[0])}: tip over · ${typeof TOUCH !== 'undefined' && TOUCH.on ? 'NEAR / FAR' : 'wheel'}: higher / lower`;
    if (pr.gadget === 'bomb') {
      keys = pr.fuse > 0 ? 'THROW IT! (fling it and let go)' : `${keyName(BINDS.punch[0])}: light the fuse · ` + keys;
      if (hit('punch') && !(pr.fuse > 0)) lightFuse(pr, FUSE_T, true);
    }
    if (pr.gadget === 'thruster') keys = 'it pushes the way the yellow arrow points · ' + keys;
    if (hookNear(pr)) keys = 'let go: tie it to the rope · ' + keys;
    if (pr.gadget === 'lighter') {
      keys = (pr.lt ? `${keyName(BINDS.punch[0])}: ${LIGHTER_DO[pr.lt]}` + (pr.lt === 2 ? ' · touch its flame to wood' : '') : 'weld it down, then grab its lid and pull it open') + ' · ' + keys;
      if (pr.lt && hit('punch')) trigger(pr, true, true);
    }
    if (pr.gadget === 'fan') {
      keys = `${keyName(BINDS.punch[0])}: ${pr.on ? 'switch it off' : 'switch it on: it flies you where you look'} · ` + keys;
      if (hit('punch')) trigger(pr, true);
    }
    if (pr.gadget === 'balloon') keys = pr.inflated ? 'it holds you up: jump! · let go and it floats away · ' + keys : `${keyName(BINDS.punch[0])}: blow it up · or weld it on, and a button blows it up · ` + keys;
    if (pr.gadget === 'balloon' && !pr.inflated && hit('punch')) trigger(pr, true);
    if (pr.gadget === 'balloon' && boxUnder(pr)) keys = 'let go: put it in the box · ' + keys;
    if (typeof TOUCH !== 'undefined' && TOUCH.on && pr.gadget !== 'fan' && pr.gadget !== 'bomb' && pr.gadget !== 'lighter') keys = '';   // (on a phone, the buttons say it)
    P.hint = BUILD.failT > 0 ? 'It has to touch the ground, a boulder, or something welded!' : BUILD.canWeld ? `${keyName(BINDS.build[0])}: weld it` + (keys ? ' · ' + keys : '') : 'Put it against something to weld it' + (keys ? ' · ' + keys : '');
    if (hit('build')) {
      if (nail(pr, true)) P.regrab = true;
      else { BUILD.failT = 1.6; sfx('thing', 'ground', pr.c); }
    }
    return;
  }
  if (P.seat) return;
  // (standing on a welded button: it's pressed)
  for (const pr of props) {
    if (pr.gadget !== 'button' || pr.gone || !(pr.nailed || pr.group) || pr.c.distanceTo(body.pos[7]) > 2) continue;
    const on = [11, 12].some(i => obbContact(pr, body.pos[i], body.R[i] + 0.06) > 0);
    if (on && !pr.stood) trigger(pr, true);
    pr.stood = on;
  }
  // (empty hands, looking at a welded piece close by: pry it off. Or a seat: sit on it; a button: press it)
  if (!holding() && ((BUILD.pryT -= dt) < 0 || hit('build') || hit('unweld'))) {
    BUILD.pryT = 0.15; BUILD.pry = null;
    const a = aimAt(null, 4), it = a && a[2];
    if (it && !(it.scrap && it.scrap.fixed) && (it.nailed || it.group || it.onHook || it.gadget === 'seat' || it.gadget === 'button' || (it.gadget === 'fan' && it.sleep && !it.nailed)) && it.c.distanceTo(chest) < 3.2) BUILD.pry = it;
  }
  // (empty hands, looking at a bomb, a balloon, a fan or a thruster, on the ground or welded on: left click sets
  // just that one off. Bomb: its fuse lit; balloon: blown up; fan, thruster: on, or off)
  if (!holding() && (BUILD.useT = (BUILD.useT || 0) - dt) < 0) {
    BUILD.useT = 0.12; BUILD.use = null;
    const a = aimAt(null, 4), g = a && a[2];
    if (g && !g.gone && g.c.distanceTo(chest) < 4.3 && ['bomb', 'balloon', 'fan', 'thruster', 'box', 'lighter'].includes(g.gadget) && !(g.gadget === 'bomb' && g.fuse > 0) && !(g.gadget === 'balloon' && g.inflated)) BUILD.use = g;
  }
  if (holding()) BUILD.use = null;
  const u = BUILD.use;
  if (u && !u.gone) {
    const g = u.gadget, what = g === 'box' ? (u.open ? 'close it' : 'open it') + ` (${(u.inside || []).length} balloon${(u.inside || []).length === 1 ? '' : 's'} inside)` : g === 'bomb' ? 'light the fuse' : g === 'balloon' ? 'blow it up' : g === 'fan' ? (u.on ? 'switch it off' : 'switch it on') : g === 'lighter' ? (u.lt ? LIGHTER_DO[u.lt] : null) : u.thrust > 0 ? 'switch it off' : 'fire it';
    if (!what) { if (!P.hint || P.hint.startsWith('Hold')) P.hint = 'weld it down, then grab its lid and pull it open'; }   // (a shut lighter: you open it with your hands. See lidGrip in gadgets.js)
    else {
    if (!P.hint || P.hint.startsWith('Hold')) P.hint = `${keyName(BINDS.punch[0])}: ${what}` + (u.nailed || u.group ? ` · ${keyName(BINDS.unweld[0])}: pry it off` : '');
    if (hit('punch')) { trigger(u, true, true); BUILD.useT = 0.3; }
    }   // (BUILD.use stays set this frame: no punch as well)
  }
  const it = !holding() && BUILD.pry;
  if (it && !it.gone && it.c.distanceTo(chest) < 3.2) {
    // (E: use it. Prying it off has its own key, so you can unweld a chair rather than sit in it: the user's call)
    const g = it.gadget, what = g === 'seat' ? 'sit down' : g === 'button' ? 'press it' : g === 'fan' ? (it.on ? 'switch it off' : 'switch it on') : it.onHook ? 'untie it' : null;
    const pry = !it.onHook && (it.nailed || it.group);
    const say = [what && `${keyName(BINDS.build[0])}: ${what}`, pry && `${keyName(BINDS.unweld[0])}: pry it off`].filter(Boolean).join(' · ');
    if (say && (!P.hint || P.hint.startsWith('Hold'))) P.hint = say;
    if (what && hit('build')) {
      if (g === 'seat') sitDown(it);
      else if (g === 'button' || g === 'fan') trigger(it, true);
      else if (it.onHook) unhook(it, true);
    }
    if (pry && hit('unweld')) { unnail(it, true); sfx('pry', it.c); }
  }
}

// what you're looking at, close by: where the line from the camera first hits the ground, something solid,
// or a piece. [point, normal, the piece (or null)], or null
const _bray = V3(), _brp = V3();
function aimAt(skip, far = 7) {
  const from = camera.position;
  _bray.subVectors(cam.look, from); const dTarget = _bray.length(); _bray.divideScalar(dTarget || 1);
  const reach = far + 1;
  const near = props.filter(pr => pr !== skip && pr.type === 'box' && !pr.held && !pr.gone && pr.c.distanceTo(cam.target) < reach + pr.rad);
  const nearS = solids.filter(s => !s.noGrab && s.c.distanceTo(cam.target) < reach + s.rad);
  for (let d = Math.max(0, dTarget - 0.6); d < dTarget + far; d += 0.07) {
    _brp.copy(from).addScaledVector(_bray, d);
    if (islandD(_brp.x, _brp.z) < 0 && _brp.y < terrainH(_brp.x, _brp.z)) return [_brp.clone(), V3(0, 1, 0), null];
    for (const pr of near) if (Math.abs(pr.c.x - _brp.x) < pr.rad && Math.abs(pr.c.z - _brp.z) < pr.rad && obbContact(pr, _brp, 0) > 0) return [_brp.clone(), CN.clone(), pr];
    for (const s of nearS) if (Math.abs(s.c.x - _brp.x) < s.rad && Math.abs(s.c.z - _brp.z) < s.rad && obbContact(s, _brp, 0) > 0) return [_brp.clone(), CN.clone(), null];
  }
  return null;
}

// ---------------------------------------------------------------- fire
// Wood burns: a burning piece burns away to nothing (BURN_T seconds), a tree burns black (TREE_BURN_T). Fire
// spreads to anything wooden close by, and it hurts. Water puts it out.
const woody = pr => pr.scrap && !pr.scrap.metal && !pr.gone;
function ignite(thing) {
  if (thing.gadget === 'bomb') { if (!thing.gone) lightFuse(thing, 0.8 + Math.random() * 0.6, false); return; }   // (fire and a bomb...)
  if (thing.fire > 0 || thing.burnt) return;
  if (thing.pts && !woody(thing)) return;   // (metal doesn't burn: wood does, any time)
  thing.fire = 0.001;
}
function burnAway(pr) {
  if (pr.group) leaveGroup(pr, true);
  if (P.seat === pr) P.seat = null;
  pr.fuse = 0; pr.thrust = 0;
  const was = pr.nailed; if (was) detach(pr);
  if (CARRY.pr === pr) dropCarry();
  pr.fire = 0; pr.gone = true; pr.mesh.visible = false; pr.held = false;
  for (const h of hands) if (h.pr === pr) h.pr = null;
  fxDust(pr.c, 1);
  const c = pr.c.clone();
  for (let i = 0; i < 8; i++) { pr.pts[i].copy(pr.local[i]).add(c).setY(-300 + pr.local[i].y); pr.prev[i].copy(pr.pts[i]); }
  boxFrame(pr); pr.sleep = true;
  if (was) collapse();
}
const CHAR = col(0x2a2220);
function updateFire(dt) {
  updateGlow(dt);
  updateFire.t = (updateFire.t || 0) - dt;
  const spread = updateFire.t < 0; if (spread) updateFire.t = 0.5;
  const hp = hip();
  for (const pr of props) {
    if (!(pr.fire > 0)) continue;
    // (in the water: out it goes)
    if (pr.c.y < waterH(pr.c.x, pr.c.z)) { pr.fire = 0; fxPart('puff', pr.c, { life: 0.6, s0: 0.8, s1: 0.2, vel: V3(0, 2, 0), color: 0xdddddd }); continue; }
    pr.fire += dt;
    const bm = ownMat(pr); if (bm) bm.color.copy(pr.baseCol).lerp(CHAR, Math.min(1, pr.fire / BURN_T));
    if (Math.random() < dt * 22) { const p = pr.pts[Math.floor(Math.random() * 8)].clone().lerp(pr.c, Math.random()); fxPart('fire', p, { life: rand(0.35, 0.7), s0: rand(0.5, 0.9), s1: 0.1, fade: true, vel: V3(rand(-0.3, 0.3), rand(1.5, 2.5), rand(-0.3, 0.3)), color: Math.random() < 0.5 ? 0xff7a1a : 0xffc93a }); }
    if (ME.alive && Math.abs(pr.c.x - hp.x) < pr.rad + 1 && obbContact(pr, hp, 0.75) > 0) hurt(16 * dt, 'fire');
    if (spread && pr.fire > 1.5) {
      for (const o of props) if (o !== pr && woody(o) && !(o.fire > 0) && o.c.distanceTo(pr.c) < pr.rad + o.rad * 0.6) ignite(o);
      for (const T of TREES) if (!T.fire && !T.burnt && Math.hypot(T.x - pr.c.x, T.z - pr.c.z) < 2.2 && pr.c.y < T.top) ignite(T);
    }
    if (pr.fire > BURN_T * (SNOW.on ? 0.5 : 1)) { leaveEmbers(pr.c); burnAway(pr); }   // (in a blizzard: fast, and it leaves embers: see blizzard.js)
  }
  for (const T of TREES) {
    if (!(T.fire > 0)) continue;
    T.fire += dt;
    const k = Math.min(1, T.fire / (TREE_BURN_T * 0.7));
    T.mats.forEach(m => m.color.lerp(CHAR, dt * 0.25));
    if (T.fire > TREE_BURN_T * 0.7) T.meshes.forEach((m, i) => { if (i) m.visible = false; });
    if (Math.random() < dt * 30 * (1 - Math.max(0, T.fire - TREE_BURN_T * 0.8) / (TREE_BURN_T * 0.2))) fxPart('fire', V3(T.x + rand(-1, 1) * T.r * (1 - k * 0.6), rand(T.y0 + 0.3, T.top), T.z + rand(-1, 1) * T.r * (1 - k * 0.6)), { life: rand(0.4, 0.8), s0: rand(0.7, 1.4), s1: 0.1, fade: true, vel: V3(0, rand(2, 3.5), 0), color: Math.random() < 0.5 ? 0xff7a1a : 0xffc93a });
    if (ME.alive && Math.hypot(hp.x - T.x, hp.z - T.z) < T.r * 0.9 && hp.y < T.top + 0.5) hurt(14 * dt, 'fire');
    if (spread && T.fire > 2) {
      for (const o of TREES) if (o !== T && !o.fire && !o.burnt && Math.hypot(o.x - T.x, o.z - T.z) < T.r + o.r + 0.6) ignite(o);
      for (const o of props) if (woody(o) && !(o.fire > 0) && Math.hypot(o.c.x - T.x, o.c.z - T.z) < T.r + 0.8 && o.c.y < T.top + 0.5) ignite(o);
    }
    if (T.fire > TREE_BURN_T) { T.fire = 0; T.burnt = true; }
  }
}

// ---------------------------------------------------------------- between rounds
// (CALM: the trees grow back, and new scrap washes up where burnt or lost pieces were. What you've built stays)
function freshScrap() {
  for (const T of TREES) {
    T.fire = 0; T.burnt = false;
    T.meshes.forEach(m => { m.visible = true; });
    T.mats[0].color.set(0x9b6234); T.mats[1].color.copy(T.leafColor);
  }
  for (const pr of props) {
    pr.fire = 0; pr.fuse = 0; pr.thrust = 0;
    if (pr.burnMat) pr.burnMat.color.copy(pr.baseCol);
    if (pr.nailed) pr.hp = pieceHP(pr);   // (patched up)
    if (pr.inBox) continue;   // (kept in a balloon box)
    if (!pr.scrap || (!pr.gone && islandD(pr.c.x, pr.c.z) < 0.5 && pr.c.y > SEA.base)) continue;
    if (pr.nailed) detach(pr);
    if (pr.group) leaveGroup(pr, true);
    pr.gone = false; pr.mesh.visible = true; pr.held = false;
    for (let i = 0; i < 8; i++) { pr.pts[i].copy(pr.homePts[i]); pr.prev[i].copy(pr.pts[i]); }
    boxFrame(pr); pr.sleep = true;
  }
  for (const b of props) if (b.gadget === 'box' && !b.gone) refillBox(b);   // (the balloon boxes: full again)
}
// (a loose piece that's fallen into the sea sinks: gone till next round)
function scrapInSea() {
  for (const pr of props) {
    if (!pr.scrap || pr.gone || pr.nailed || pr.held || pr.sleep) continue;
    if (islandD(pr.c.x, pr.c.z) > 0.5 && pr.c.y < waterH(pr.c.x, pr.c.z) - 0.3) { fxSplash(pr.c, 1); burnAway(pr); }
  }
}
