// The lobby: where you wait before the first round. A shelter built out of the pieces you build with on the
// island (boards and metal sheets for walls, pillars at the corners, beams along the top, pallets on the floor)
// with no roof on it, up on its own patch of grass in the sky, far off from the island. In it: paint buckets
// (grab one and it pours over you, in the same blotches as the mud: stay in it and you're that colour all over),
// a bucket of water to wash it off, a rack of hats (grab one off its peg to wear it), a table, a bench and chairs,
// and buttons: a big red one to say you're ready (once everyone is, out you all go onto the island), and some just
// for fun (the alarm, the lights, a party). Only at the very start: after that it's the island. The user's call.
'use strict';
const BUNKER = { x: 0, y: 70, z: -300, W: 22, D: 16, H: 9 };
const LOBBY = { chairs: [], paintTo: undefined, paintT: 0, built: false, buttons: [], buckets: [], pegs: [], bulbs: [], conf: [], open: false, alarmT: 0, partyT: 0, dark: false, t: 0, took: false, pour: null };
const inLobby = () => ROUND.phase === 'lobby';

// where you stand when you're in it: in a row at the back, facing the door (online, everyone has their own spot)
function lobbySpot() {
  const s = (typeof NET !== 'undefined' ? NET.slot : 0) || 0;
  return [BUNKER.x - 1.5 + (s % 4) * 1.3, BUNKER.z - 2.2 - Math.floor(s / 4) * 1.0, Math.PI];
}

// ---------------------------------------------------------------- your look
// (kept between visits. c: your colour (null: the one you're given), h: your hat, p: the paint on you, pa: how
// much of it on each part of you, 0 to 1, as the mud: head, shoulders, elbows, hands, hips, knees, feet)
const LOOK = (() => { const d = { c: null, h: 'none', p: null, pa: new Array(13).fill(0) }; try { const L = Object.assign(d, JSON.parse(localStorage.getItem('rs_look') || '{}')); if (!Array.isArray(L.pa) || L.pa.length !== 13) L.pa = new Array(13).fill(0); return L; } catch (e) { return d; } })();
const LOOK_COLORS = [0xff4a4a, 0xff8a1a, 0xffd21a, 0x2fcf6a, 0x2f7bff, 0xa45cff, 0xff5fb0, 0xf2f2f2, 0x2a2a34];
const HATS = { none: 'No hat', cap: 'Cap', top: 'Top hat', hard: 'Hard hat', crown: 'Crown', cowboy: 'Cowboy hat', party: 'Party hat', beanie: 'Beanie', chef: 'Chef hat' };
let _saveT = 0;
function saveLook() { try { localStorage.setItem('rs_look', JSON.stringify(LOOK)); } catch (e) {} }
const PAINT_RANK = [0, 1, 1, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5];   // (the paint pours down you: head first, feet last)

// a hat, sat on a head (r: how big the head is)
function makeHat(kind, r) {
  const g = new THREE.Group(), add = (geo, color, y = 0, th = 0.012) => { const m = outline(new THREE.Mesh(geo, toonM({ color: col(color) })), th); m.position.y = y; m.castShadow = true; g.add(m); return m; };
  if (kind === 'cap') {
    add(new THREE.SphereGeometry(r * 0.98, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0xe83a3a, -r * 0.35);
    const peak = add(new THREE.CylinderGeometry(r * 0.75, r * 0.75, r * 0.07, 18, 1, false, -Math.PI / 2, Math.PI), 0xe83a3a, -r * 0.33); peak.position.z = r * 0.55;
  } else if (kind === 'top') {
    add(new THREE.CylinderGeometry(r * 1.25, r * 1.25, r * 0.08, 20), 0x24222c, -r * 0.2);
    add(new THREE.CylinderGeometry(r * 0.78, r * 0.82, r * 1.1, 20), 0x24222c, r * 0.36);
    add(new THREE.CylinderGeometry(r * 0.83, r * 0.83, r * 0.18, 20), 0xc0392b, -r * 0.05);
  } else if (kind === 'hard') {
    add(new THREE.SphereGeometry(r * 1.02, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0xffc21a, -r * 0.35);
    add(new THREE.CylinderGeometry(r * 1.2, r * 1.2, r * 0.07, 20), 0xffc21a, -r * 0.33);
    add(new THREE.BoxGeometry(r * 0.18, r * 0.2, r * 1.9), 0xffd84a, r * 0.6);
  } else if (kind === 'crown') {
    add(new THREE.CylinderGeometry(r * 0.8, r * 0.8, r * 0.4, 16, 1, true), 0xffcc2a, 0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, s = add(new THREE.ConeGeometry(r * 0.17, r * 0.4, 6), 0xffcc2a, r * 0.38); s.position.x = Math.cos(a) * r * 0.72; s.position.z = Math.sin(a) * r * 0.72; }
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, j = add(new THREE.SphereGeometry(r * 0.1, 8, 6), [0xe03a5a, 0x3a8ae0, 0x3ad06a][i], 0); j.position.x = Math.cos(a) * r * 0.8; j.position.z = Math.sin(a) * r * 0.8; }
  } else if (kind === 'cowboy') {
    const b = add(new THREE.CylinderGeometry(r * 1.55, r * 1.55, r * 0.07, 22), 0x9a6232, -r * 0.18); b.scale.z = 0.85;
    add(new THREE.CylinderGeometry(r * 0.7, r * 0.82, r * 0.7, 18), 0x9a6232, r * 0.16);
    add(new THREE.CylinderGeometry(r * 0.83, r * 0.83, r * 0.14, 18), 0x4a2a14, -r * 0.08);
  } else if (kind === 'party') {
    add(new THREE.ConeGeometry(r * 0.6, r * 1.5, 16), 0xff5fb0, r * 0.55);
    add(new THREE.SphereGeometry(r * 0.16, 8, 6), 0xffe03a, r * 1.32);
    for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(r * (0.5 - i * 0.14), r * 0.05, 6, 16).rotateX(Math.PI / 2), 0x3ad0ff, r * (0.1 + i * 0.4));
  } else if (kind === 'beanie') {
    add(new THREE.SphereGeometry(r * 1.0, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0x2fa06a, -r * 0.32);
    add(new THREE.CylinderGeometry(r * 1.02, r * 1.02, r * 0.26, 18), 0x268a5a, -r * 0.3);
    add(new THREE.SphereGeometry(r * 0.26, 10, 8), 0xf2f2f2, r * 0.68);
  } else if (kind === 'chef') {
    add(new THREE.CylinderGeometry(r * 0.82, r * 0.82, r * 0.5, 18), 0xf6f6f6, -r * 0.05);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, p = add(new THREE.SphereGeometry(r * 0.48, 12, 8), 0xf6f6f6, r * 0.5); p.position.x = Math.cos(a) * r * 0.42; p.position.z = Math.sin(a) * r * 0.42; }
    add(new THREE.SphereGeometry(r * 0.55, 12, 8), 0xf6f6f6, r * 0.62);
  }
  return g;
}
// (put a hat on a ragdoll: yours, or a friend's. Swaps out the one it had)
function setHat(rig, kind) {
  if (!rig || !rig.hatHold) return;
  kind = HATS[kind] ? kind : 'none';
  if (rig.hatKind === kind) return;
  rig.hatKind = kind;
  for (const c of [...rig.hatHold.children]) rig.hatHold.remove(c);
  if (kind !== 'none') rig.hatHold.add(makeHat(kind, rig.headR || 0.2));
}
// (a ragdoll's paint: its colour and how much of each part of it's covered. See mudBody in nature.js)
function setPaint(rig, p, pa) {
  if (!rig || !rig.ptPaint) return;
  if (p != null) rig.paintCol.value.setHex(p);
  for (let i = 0; i < 13; i++) rig.ptPaint[i] = p != null && pa ? +pa[i] || 0 : 0;
}
// (your look, on you: called when you change it, and when your ragdoll's loaded)
function wearLook() {
  if (typeof playerRig !== 'undefined' && playerRig) { playerRig.mesh.material.color.copy(col(myColor())); setHat(playerRig, LOOK.h); setPaint(playerRig, LOOK.p, LOOK.pa); }
  const yf = document.getElementById('youFace'); if (yf) yf.innerHTML = faceHTML(myColor());
}
// (a friend's, from what they've sent: see net.js)
function wearPeerLook(p) { if (!p.F) return; setHat(p.F.rig, p.hat); setPaint(p.F.rig, p.paint, p.pa); }

// ---------------------------------------------------------------- building it
function signTex(lines, w, h, bg, fg, size = 64) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${size}px Fredoka, Arial Rounded MT Bold, sans-serif`;
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.1));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
function plane(w, h, tex, x, y, z, ry = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true }));
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); scene.add(m); return m;
}
function deco(geo, color, x, y, z, ry = 0, th = 0.015, o = {}) {
  const m = outline(new THREE.Mesh(geo, toonM(Object.assign({ color: col(color) }, o))), th);
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; scene.add(m); return m;
}
// one of the island's building pieces, set in place for good (solid: you bump into it, stand on it, and the
// camera stays this side of it)
const _lq = new THREE.Quaternion(), _le = new THREE.Euler();
function piece(name, x, y, z, rx = 0, ry = 0, rz = 0, solid = true) {
  const K = SCRAP_KINDS.find(k => k.name === name);
  let m = K.model ? propModel(K) : null;
  if (!m) { m = outline(new THREE.Mesh(new THREE.BoxGeometry(K.w, K.h, K.d), scrapMaterial(K)), 0.018); m.castShadow = m.receiveShadow = true; scene.add(m); }
  m.position.set(x, y, z); m.quaternion.setFromEuler(_le.set(rx, ry, rz, 'YXZ'));
  if (solid) {
    solids.push(setOBB({ mesh: m, bounce: 0.1 }, V3(x, y, z), m.quaternion.clone(), V3(K.w / 2, K.h / 2, K.d / 2)));
    m.traverse(o => { if (o.isMesh && !o.userData.isOutline) solidMeshes.push(o); });
  }
  return m;
}
// a button (the island's button piece): E presses it (see updateLobby)
function lobbyButton(x, y, z, label, act, tint) {
  const m = piece('button', x, y + 0.18, z, 0, 0, 0, false);
  const cap = m.userData && m.userData.cap;
  if (tint != null && cap) cap.traverse(o => { if (o.material && o.material.color) { o.material = o.material.clone(); o.material.color.setHex(tint); } });
  const B = { at: V3(x, y + 0.3, z), m, cap, y0: cap ? cap.position.y : 0, label, act, pressT: 0, reach: 1.9 };
  LOBBY.buttons.push(B); return B;
}
// a pile of pallets, to put things on
function pallets(x, z, n, ry = 0) { for (let i = 0; i < n; i++) piece('pallet', x, BUNKER.y + 0.125 + i * 0.25, z, 0, ry + (i % 2) * 0.06, 0); return BUNKER.y + n * 0.25; }

// (the floor's look: the user's own floor model, models/floor.glb (8.5 m square), laid over the plain grey
// floor, each one turned its own way. Grey. Just to look at: you walk on the flat floor, its top)
const FLOOR_BUMP = 1.3;
function lobbyFloor() {
  const { x: X, y: Y, z: Z, W, D } = BUNKER;
  new THREE.GLTFLoader().load('models/floor.glb?v=' + GAME_V, gltf => {
    let src = null; gltf.scene.traverse(o => { if (o.isMesh && !src) src = o; });
    if (!src) return;
    const geo = src.geometry; geo.computeBoundingBox();
    const bb = geo.boundingBox, sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z, mat = new THREE.MeshStandardMaterial({ color: col(0xffffff), roughness: 1, metalness: 0, vertexColors: true, side: THREE.DoubleSide });   // (smooth shading, not the cartoon bands: so its dips and bumps show. The user's call)
    // (and shaded by how high it is: darker down in the dips, lighter up on the rises, so you can see its shape
    // even where the slopes are too gentle to catch the light)
    const pos = geo.attributes.position, cl = new Float32Array(pos.count * 3), lo = col(0x5c5c5c), hi = col(0xc4c4c4), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const k = clamp((pos.getY(i) - bb.max.y * 0.05) / (bb.max.y * 0.95), 0, 1);
      c.copy(lo).lerp(hi, k * k * (3 - 2 * k)); cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    // (one slab of it, stretched to fill the whole room. The user's call)
    const m = outline(new THREE.Mesh(geo, mat), 0.01); m.receiveShadow = true;
    m.scale.set((W + 0.8) / sx, FLOOR_BUMP, (D + 0.8) / sz);
    m.position.set(X - (bb.min.x + bb.max.x) / 2 * m.scale.x, Y - bb.max.y * FLOOR_BUMP * 0.6, Z - (bb.min.z + bb.max.z) / 2 * m.scale.z);
    scene.add(m);
  }, null, err => console.warn('floor model', err));
}
// ---------------------------------------------------------------- the locker
// (the user's locker model, "Game Locker" by amanpatel9725 (CC BY 4.0), against the back wall. Walk up to it and
// press E: the camera comes round in front of you and a menu opens beside you, to pick your colour (the paint pours
// down over you from your head, the same as the mud) and your hat. The user's call)
const LOCKER = { at: null, face: 0, H: 2.1 };
function lobbyLocker() {
  const { x: X, y: Y, z: Z, D } = BUNKER;
  LOCKER.face = 0;   // (it faces +z, into the room)
  new THREE.GLTFLoader().load('models/locker/scene.gltf?v=' + GAME_V, gltf => {
    const g = gltf.scene; g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g), size = box.getSize(V3()), mid = box.getCenter(V3());
    const k = LOCKER.H / size.y, holder = new THREE.Group();
    const ms = []; g.traverse(o => { if (o.isMesh) ms.push(o); });   // (first: outline adds meshes of its own)
    for (const o of ms) { o.material = toonM({ map: o.material.map, color: col(0xffffff) }); o.castShadow = o.receiveShadow = true; outline(o, 0.012 / k); }
    g.position.set(-mid.x, -box.min.y, -mid.z); holder.add(g); holder.scale.setScalar(k);
    holder.rotation.y = LOCKER.turn || 0;
    const dz = Math.max(size.x, size.z) * k / 2;
    holder.position.set(X, Y, Z - D / 2 + 0.25 + dz);
    scene.add(holder);
    LOCKER.at = V3(X, Y, Z - D / 2 + 0.25 + dz * 2 + 0.7);   // (where you stand to use it)
    // (bump into it)
    const sb = addBox(X, Y + LOCKER.H / 2, Z - D / 2 + 0.25 + dz, size.x * k, LOCKER.H, dz * 2, 0x777777);
    sb.mesh.material = sb.mesh.material.clone(); sb.mesh.material.visible = false; sb.mesh.children.forEach(c => c.visible = false);
  }, null, err => console.warn('locker model', err));
}
// (the menu)
const hex6 = c => '#' + c.toString(16).padStart(6, '0');
function openLookMenu() {
  if (LOBBY.open) return;
  LOBBY.open = true;
  try { document.exitPointerLock(); } catch (e) {}
  const el = document.createElement('div'); el.id = 'locker';
  el.innerHTML = `<div class="lk-box"><div class="lk-title ink">YOUR LOOK</div>
    <div class="lk-sub">COLOUR</div><div class="lk-row" id="lkCols"></div>
    <div class="lk-sub">HAT</div><div class="lk-row" id="lkHats"></div>
    <button id="lkDone">DONE</button></div>`;
  document.body.appendChild(el);
  const cols = el.querySelector('#lkCols'), hats = el.querySelector('#lkHats');
  const mark = () => {
    const want = LOBBY.paintTo != null ? LOBBY.paintTo : LOOK.c;
    cols.querySelectorAll('.lk-sw').forEach(b => b.classList.toggle('on', (b.dataset.c === '' ? null : +b.dataset.c) === want));
    hats.querySelectorAll('.lk-hat').forEach(b => b.classList.toggle('on', b.dataset.h === (LOOK.h || 'none')));
  };
  for (const c of [...LOOK_COLORS, null]) {
    const b = document.createElement('button'); b.className = 'lk-sw' + (c == null ? ' lk-auto' : ''); b.dataset.c = c == null ? '' : c;
    if (c == null) b.textContent = 'MINE'; else b.style.background = hex6(c);
    b.onclick = () => { LOBBY.paintTo = c; LOBBY.paintT = 0; mark(); };
    cols.appendChild(b);
  }
  for (const k in HATS) {
    const b = document.createElement('button'); b.className = 'lk-hat'; b.dataset.h = k; b.textContent = HATS[k];
    b.onclick = () => { LOOK.h = k === 'none' ? null : k; wearLook(); saveLook(); mark(); };
    hats.appendChild(b);
  }
  el.querySelector('#lkDone').onclick = () => { closeLookMenu(); lockPointer(); };
  mark();
  // (shrunk to fit a small window)
  const box = el.querySelector('.lk-box');
  LOBBY.fit = () => { box.style.transform = 'rotate(1.5deg) scale(' + Math.min(1, innerHeight * 0.9 / box.offsetHeight, innerWidth * 0.46 / box.offsetWidth).toFixed(3) + ')'; };
  LOBBY.fit(); addEventListener('resize', LOBBY.fit);
}
// (the camera while the locker's open: round in front of you, a little off to one side so you're on the left and the
// menu's on the right)
function lockerCam(dt) {
  if (!LOBBY.open) { LOBBY.camK = Math.max(0, (LOBBY.camK || 0) - dt * 3); if (!LOBBY.camK) return; }
  else LOBBY.camK = Math.min(1, (LOBBY.camK || 0) + dt * 2.5);
  const k = LOBBY.camK * LOBBY.camK * (3 - 2 * LOBBY.camK);
  fwdOf(P.yaw, _lkF); _lkR.set(_lkF.z, 0, -_lkF.x);   // (_lkR: the camera's right, looking back at you)
  shoulderMid(body.pos, _lkC).y -= 0.15;
  _lkT.copy(_lkC).addScaledVector(_lkF, 2.3).addScaledVector(_lkR, -0.5).y += 0.15;
  camera.position.lerp(_lkT, k);
  _lkT.copy(_lkC).addScaledVector(_lkR, 0.55);   // (looking a bit to the right of you: you're on the left)
  _lkC.copy(cam.look).lerp(_lkT, k);
  camera.lookAt(_lkC);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && LOBBY.open) { closeLookMenu(); } });
function closeLookMenu() {
  if (!LOBBY.open) return;
  LOBBY.open = false;
  const el = document.getElementById('locker'); if (el) el.remove();
  if (LOBBY.fit) removeEventListener('resize', LOBBY.fit);
}
// (paint going on you: c the colour (null: water, washing it off), t how long it's been pouring on you. It goes on
// your head first and runs down)
function paintMe(c, t, dt) {
  if (t === 0 && c != null && LOOK.p !== c) {
    // (a new colour: if you were painted all over, that's your colour now, and the new paint goes on top)
    if (LOOK.p != null && LOOK.pa.every(v => v > 0.97)) LOOK.c = LOOK.p;
    LOOK.p = c; LOOK.pa.fill(0);
  }
  for (let i = 0; i < 13; i++) {
    if (c == null) LOOK.pa[i] = Math.max(0, LOOK.pa[i] - dt * 0.9);
    else if (t > PAINT_RANK[i] * 0.3) LOOK.pa[i] = Math.min(1, LOOK.pa[i] + dt * 0.8);
  }
  if (c == null && LOOK.pa.every(v => v === 0)) LOOK.p = null;
  setPaint(playerRig, LOOK.p, LOOK.pa); wearLook();
  if ((_saveT -= dt) < 0) { _saveT = 0.5; saveLook(); }
}
// (holding a piece, any piece: in both hands. A hand on each side of it if it's no wider than you; a wide one,
// like a long plank held across, by its near edge, your hands shoulder-width apart. The user's call)
const _cpL = V3(), _cpE = V3(), _cpR = V3(), _cpF = V3(), _cpH = V3();
function holdPose(goal) {
  const pr = typeof CARRY !== 'undefined' && CARRY.pr;
  if (!pr || body.limp || P.seat) return;
  const ext = d => Math.abs(d.dot(pr.ax)) * pr.h.x + Math.abs(d.dot(pr.ay)) * pr.h.y + Math.abs(d.dot(pr.az)) * pr.h.z;
  _cpR.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)); fwdOf(cam.yaw, _cpF);
  const eR = ext(_cpR), wide = eR >= 0.3;
  // (narrow: a hand on each side of it, gripping it. Wide: both hands under its near edge, shoulder-width apart)
  holdSpot(_cpH, clamp(_cpL.subVectors(cam.look, camera.position).normalize().y, -0.7, 0.7));
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    if (!wide) _cpL.copy(pr.c).addScaledVector(_cpR, s * (eR + 0.03));
    else _cpL.copy(_cpH).addScaledVector(_cpR, s * 0.2).y -= ext(UP) * 0.8;
    goal[5 + i].copy(_cpL);
    _cpE.copy(_cpR).multiplyScalar(s).addScaledVector(UP, -1);
    bendJoint(goal[1 + i], goal[5 + i], body.len[10 + i * 2], body.len[11 + i * 2], _cpE, goal[3 + i]);
    body.boost[3 + i] = body.boost[5 + i] = 3;
  }
}
const _lkF = V3(), _lkR = V3(), _lkC = V3(), _lkT = V3();
function updateChairs(dt) {
  // (at the locker: E opens it. Walking off, or Done, or Esc, closes it)
  const near = LOCKER.at && ME.alive && !body.limp && Math.hypot(P.pos.x - LOCKER.at.x, P.pos.z - LOCKER.at.z) < 1.3 && Math.abs(P.pos.y - LOCKER.at.y) < 1;
  if (LOBBY.open && (!near || !inLobby())) closeLookMenu();
  if (near && !LOBBY.open) {
    P.hint = `${keyName(BINDS.build[0])}: change your look`;
    if (hit('build') && !CARRY.pr) { openLookMenu(); P.yaw = cam.yaw = LOCKER.face + Math.PI; LOBBY.camT = 0; }
  }
  if (LOBBY.open) P.hint = '';
  // (a colour picked: it pours down over you, then that's your colour)
  if (LOBBY.paintTo !== undefined) {
    const c = LOBBY.paintTo;
    const target = c == null ? PLAYER_COLORS[NET.slot % PLAYER_COLORS.length] : c;
    paintMe(target, LOBBY.paintT, dt); LOBBY.paintT += dt;
    if (LOOK.pa.every(v => v >= 1)) { LOOK.c = c; LOOK.p = null; LOOK.pa.fill(0); LOBBY.paintTo = undefined; wearLook(); saveLook(); }
  }
}
// (a random number, the same on every computer: so everyone's walls are the same mess)
function lobbyRand(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
function buildBunker() {
  if (LOBBY.built) return; LOBBY.built = true;
  const { x: X, y: Y, z: Z, W, D, H } = BUNKER, hw = W / 2, hd = D / 2, R = lobbyRand(7);
  const r = (a, b) => a + (b - a) * R();
  // (the floor you walk on: flat, and not drawn. What you see is the user's floor model on it: see lobbyFloor)
  const flr = addBox(X, Y - 0.5, Z, W + 6, 1, D + 6, 0x9a9a9a);
  flr.mesh.material = flr.mesh.material.clone(); flr.mesh.material.visible = false; flr.mesh.children.forEach(c => c.visible = false);
  lobbyFloor(); lobbyLocker();
  // (the walls: tall, so you can't see out over them. Behind, a plain dark wall you bump into; in front, the
  // pieces nailed up all over it any old how: boards, metal sheets, pallets, planks and beams, at all angles,
  // overlapping, with a ragged top)
  const sides = [
    { cx: X, cz: Z - hd, len: W, nx: 0, nz: 1 }, { cx: X, cz: Z + hd, len: W, nx: 0, nz: -1 },
    { cx: X - hw, cz: Z, len: D, nx: 1, nz: 0 }, { cx: X + hw, cz: Z, len: D, nx: -1, nz: 0 },
  ];
  for (const sd of sides) {
    const along = sd.nz ? 0 : Math.PI / 2;   // (which way the wall runs)
    const wall = addBox(sd.cx - sd.nx * 0.35, Y + H / 2, sd.cz - sd.nz * 0.35, sd.nz ? sd.len + 1.4 : 0.6, H, sd.nz ? 0.6 : sd.len + 1.4, 0x3e2a1a);
    // (and an invisible one just in front of the pieces: what you really bump into, and where the camera stops,
    // so it never ends up inside them)
    const inner = addBox(sd.cx + sd.nx * 0.17, Y + H / 2, sd.cz + sd.nz * 0.17, sd.nz ? sd.len : 0.3, H + 2, sd.nz ? 0.3 : sd.len, 0x3e2a1a);
    inner.mesh.material = inner.mesh.material.clone(); inner.mesh.material.visible = false; inner.mesh.children.forEach(c => c.visible = false);
    const tx = -sd.nz, tz = sd.nx;   // (along the wall, and the way into the room is (nx, nz))
    const put = (name, u, y, depth, tilt) => {
      const K = SCRAP_KINDS.find(k => k.name === name);
      // (stood up flat against the wall: its long side along the wall, its width up it, then tipped round)
      const x = sd.cx + tx * u + sd.nx * depth, z = sd.cz + tz * u + sd.nz * depth;
      const m = piece(name, x, y, z, Math.PI / 2, along, 0, false);
      m.rotateY(tilt);   // (turned round, in the wall's own plane)
      return m;
    };
    const rows = Math.ceil(H / 1.15);
    for (let row = 0; row < rows; row++) {
      for (let u = -sd.len / 2 - 0.4; u < sd.len / 2 + 0.4; u += r(1.4, 2.0)) {
        const pick = R(), name = pick < 0.5 ? 'board' : pick < 0.72 ? 'metal sheet' : pick < 0.86 ? 'pallet' : 'wide plank';
        const y = Y + 0.7 + row * 1.15 + r(-0.25, 0.25);
        if (y > Y + H - 0.3 && R() < 0.5) continue;   // (a ragged top)
        put(name, clamp(u, -sd.len / 2 + 0.6, sd.len / 2 - 0.6), Math.min(y, Y + H - 0.4), 0.02 + R() * 0.12, r(-0.35, 0.35));
      }
    }
    // (and planks and beams nailed across it, every which way)
    for (let i = 0; i < Math.round(sd.len * 0.7); i++) put(R() < 0.6 ? 'plank' : 'beam', r(-sd.len / 2 + 1.2, sd.len / 2 - 1.2), Y + r(0.5, H - 0.6), 0.16 + R() * 0.06, r(-1.2, 1.2) + Math.PI / 2 * (R() < 0.3 ? 1 : 0));
  }
  scene.updateMatrixWorld(true);   // (so the camera knows where its walls are straight away, and stays inside)
}
// (what was in it, for later: the paint buckets, the hats, the buttons, the table. Not used for now: the user
// wanted it empty)
function furnishLobby() {
  const { x: X, y: Y, z: Z, W, D, H } = BUNKER, hw = W / 2, hd = D / 2;
  // (the big red button, on a pile of pallets by the way out: say you're ready)
  const ry = pallets(X + 2.6, Z + hd - 1.2, 3);
  LOBBY.ready = lobbyButton(X + 2.6, ry, Z + hd - 1.2, () => ME.ready ? 'not ready after all' : 'I\'m ready: to the island!', () => toggleReady());
  LOBBY.ready.reach = 2.2;
  plane(1.2, 0.42, signTex(['READY?'], 300, 104, '#e02a2a', '#ffffff', 64), X + 2.6, Y + 1.9, Z + hd - 0.1, Math.PI);
  // (the fun buttons, on pallets along the left wall)
  const fy = pallets(X - hw + 1.2, Z + 1.6, 3, Math.PI / 2);
  lobbyButton(X - hw + 1.2, fy, Z + 0.9, 'sound the alarm', () => lobbyFx('alarm', true), 0xff8a1a);
  lobbyButton(X - hw + 1.2, fy, Z + 1.6, 'lights off / on', () => lobbyFx('lights', true), 0xffe86a);
  lobbyButton(X - hw + 1.2, fy, Z + 2.3, 'party!', () => lobbyFx('party', true), 0xff5fb0);
  plane(2.4, 0.6, signTex(['ALARM   LIGHTS   PARTY'], 600, 150, '#2a2e36', '#ffe27a', 56), X - hw + 0.1, Y + 1.9, Z + 1.6, Math.PI / 2);

  // (the paint: buckets on a shelf along the right wall. Grab one and it pours over you)
  const sx = X + hw - 0.9;
  for (const dz of [-3.6, -0.4]) pallets(sx, Z + dz, 3, Math.PI / 2);
  piece('long plank', sx, Y + 0.795, Z - 2.0, 0, Math.PI / 2, 0); piece('long plank', sx - 0.3, Y + 0.795, Z - 2.0, 0, Math.PI / 2, 0);
  const cols = [...LOOK_COLORS, null];
  cols.forEach((c, i) => {
    const bz = Z - 4.6 + i * 0.65, by = Y + 0.84;
    deco(new THREE.CylinderGeometry(0.22, 0.18, 0.34, 16, 1, true), 0xb8c0c8, sx - 0.15, by + 0.17, bz, 0, 0.012, { side: THREE.DoubleSide });
    deco(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 16), 0x9aa2aa, sx - 0.15, by + 0.01, bz, 0, 0.004);
    deco(new THREE.CylinderGeometry(0.205, 0.205, 0.02, 16), c == null ? 0x6ec8ff : c, sx - 0.15, by + 0.3, bz, 0, 0.004, c == null ? { transparent: true, opacity: 0.85 } : {});
    const hdl = deco(new THREE.TorusGeometry(0.2, 0.012, 6, 16, Math.PI), 0x6a7078, sx - 0.15, by + 0.34, bz, Math.PI / 2, 0.004);
    // (a drip down its side, and a splat on the floor in front)
    if (c != null) { deco(new THREE.BoxGeometry(0.02, 0.14, 0.05), c, sx - 0.36, by + 0.25, bz, 0, 0.003); const sp = deco(new THREE.CircleGeometry(0.28 + (i % 3) * 0.08, 14).rotateX(-Math.PI / 2), c, sx - 1.2 - (i % 2) * 0.3, Y + 0.02 + i * 0.001, bz + 0.1, 0, 0); sp.castShadow = false; }
    LOBBY.buckets.push({ at: V3(sx - 0.15, by + 0.3, bz), c });
  });
  plane(2.6, 0.7, signTex(['PAINT YOURSELF!', 'grab a bucket'], 640, 170, '#f2efe4', '#2a2e36', 60), X + hw - 0.1, Y + 2.1, Z - 2.0, -Math.PI / 2);
  // (the hats: on pegs on a post. Grab one off its peg to wear it, and put it back on its peg to take it off)
  const hx = X + hw - 1.0, hz = Z + 2.6;
  piece('beam', hx, Y + 1.3, hz, 0, 0, Math.PI / 2);
  piece('plank', hx, Y + 0.05, hz, 0, 0, 0, false); piece('plank', hx, Y + 0.05, hz, 0, Math.PI / 2, 0, false);
  Object.keys(HATS).filter(k => k !== 'none').forEach((k, i) => {
    const a = i / 8 * Math.PI * 2, py = Y + 1.05 + (i % 3) * 0.4, px = hx + Math.cos(a) * 0.28, pz = hz + Math.sin(a) * 0.28;
    const peg = deco(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6), 0x5a3a20, hx + Math.cos(a) * 0.17, py, hz + Math.sin(a) * 0.17, 0, 0.005);
    peg.rotation.set(0, 0, 0); peg.lookAt(px, py, pz); peg.rotateX(Math.PI / 2);
    const hat = makeHat(k, 0.2); hat.position.set(px, py + 0.04, pz); hat.rotation.set(0.25 * Math.sin(a), -a, 0.25 * Math.cos(a)); scene.add(hat);
    LOBBY.pegs.push({ k, hat, at: V3(px, py, pz) });
  });
  plane(1.0, 0.36, signTex(['HATS'], 280, 100, '#3a8ae0', '#ffffff', 64), X + hw - 0.1, Y + 2.3, hz, -Math.PI / 2);

  // (a table made of a board on beams, with the island's map, a lighter and a bomb on it; chairs and a bench)
  piece('board', X, Y + 0.86, Z + 0.2, 0, 0, 0);
  for (const [dx, dz] of [[-1.05, -0.6], [1.05, -0.6], [-1.05, 0.6], [1.05, 0.6]]) addBox(X + dx, Y + 0.41, Z + 0.2 + dz, 0.14, 0.82, 0.14, 0x7a4e2c);
  const mc = document.createElement('canvas'); mc.width = 256; mc.height = 160; { const g = mc.getContext('2d'); g.fillStyle = '#e8d9b0'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#7fb6d9'; g.fillRect(8, 8, 240, 144); g.fillStyle = '#6cc04a'; g.beginPath(); g.ellipse(128, 80, 80, 48, 0.2, 0, Math.PI * 2); g.fill(); g.fillStyle = '#a07a4a'; g.beginPath(); g.ellipse(100, 70, 22, 14, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#d02a2a'; g.lineWidth = 5; g.beginPath(); g.moveTo(150, 60); g.lineTo(166, 76); g.moveTo(166, 60); g.lineTo(150, 76); g.stroke(); }
  plane(1.2, 0.75, new THREE.CanvasTexture(mc), X - 0.35, Y + 0.915, Z + 0.15, 0.15, -Math.PI / 2);
  piece('lighter', X + 0.7, Y + 0.91 + 0.81 * 0.35, Z + 0.3, 0, 0.4, 0, false).scale.setScalar(0.35);
  piece('bomb', X + 0.55, Y + 0.91 + 0.23, Z - 0.25, 0, 0.3, 0, false);
  piece('chair', X - 0.6, Y + 0.495, Z - 0.75, 0, Math.PI, 0);
  piece('chair', X + 0.6, Y + 0.495, Z - 0.75, 0, Math.PI + 0.2, 0);
  piece('bench', X, Y + 0.495, Z + 1.25, 0, 0, 0);
  // (and the rest of what's lying about: cones, the weight, a fan, a thruster, spare planks leant on a wall)
  for (const [cx, cz] of [[-hw + 0.7, -hd + 0.7], [-hw + 1.4, -hd + 0.6], [-hw + 0.8, -hd + 1.4]]) piece('cone', X + cx, Y + 0.42, Z + cz);
  piece('weight', X + 4.6, Y + 0.45, Z - hd + 0.8);
  piece('fan', X - hw + 1.2, fy + 0.45, Z + 3.4, 0, Math.PI / 2, 0, false);
  piece('thruster', X + 3.6, Y + 0.23, Z - hd + 0.7, 0, 0.5, 0);
  for (let i = 0; i < 3; i++) piece('plank', X - hw + 0.35, Y + 1.0, Z - 3.6 + i * 0.35, Math.PI / 2 - 0.25, Math.PI / 2, 0, false);
  // (sandbags along the back wall)
  for (let i = 0; i < 6; i++) for (let j = 0; j < (i % 2 ? 2 : 3); j++) {
    const b = deco(new THREE.SphereGeometry(0.33, 10, 6), 0xc9b48a, X + 0.6 + i * 0.62, Y + 0.16 + j * 0.27, Z - hd + 0.45 + (j % 2) * 0.05, 0, 0.012);
    b.scale.set(1, 0.42, 0.6);
  }
  // (posters on the walls)
  plane(1.2, 1.6, signTex(['KEEP', 'CALM', 'AND', 'BUILD', 'A SHELTER'], 300, 400, '#c0392b', '#fff4d8', 50), X - 1.8, Y + 1.8, Z - hd + 0.1);
  plane(1.6, 1.0, signTex(['RULE 1:', 'DON\'T DIE'], 400, 250, '#f2efe4', '#2a2e36', 64), X + 2.4, Y + 1.9, Z - hd + 0.1);
  // (string lights along the top of the walls, and a siren on a pillar for the alarm)
  const BULB = [0xff4a4a, 0xffd21a, 0x2fcf6a, 0x2f7bff, 0xff5fb0];
  const run = (ax, az, bx, bz, n) => { for (let i = 0; i <= n; i++) { const k = i / n, x = X + ax + (bx - ax) * k, z = Z + az + (bz - az) * k, sag = Math.sin(k * Math.PI * 4) * 0.12; const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: BULB[LOBBY.bulbs.length % 5] })); m.position.set(x, Y + 2.8 - Math.abs(sag), z); scene.add(m); LOBBY.bulbs.push({ m, c: BULB[LOBBY.bulbs.length % 5] }); } };
  run(-hw + 0.2, -hd + 0.2, hw - 0.2, -hd + 0.2, 32); run(-hw + 0.2, hd - 0.2, hw - 0.2, hd - 0.2, 32);
  run(-hw + 0.2, -hd + 0.2, -hw + 0.2, hd - 0.2, 22); run(hw - 0.2, -hd + 0.2, hw - 0.2, hd - 0.2, 22);
  deco(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14), 0x3a3a44, X - hw, Y + 3.72, Z + hd, 0, 0.01);
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7a1a1a })); red.position.set(X - hw, Y + 3.77, Z + hd); scene.add(red); LOBBY.red = red;
  scene.updateMatrixWorld(true);   // (so the camera knows where its walls are straight away, and stays inside)
}

// ---------------------------------------------------------------- the fun buttons (everyone sees them)
const CONF_GEO = new THREE.PlaneGeometry(0.09, 0.06);
function lobbyFx(k, mine) {
  if (mine && typeof NET !== 'undefined' && NET.on) netSend({ t: 'lobbyfx', k });
  if (k === 'alarm') { LOBBY.alarmT = 4; if (mine) sfx('alarm'); }
  else if (k === 'lights') LOBBY.dark = !LOBBY.dark;
  else if (k === 'party') {
    LOBBY.partyT = 6;
    // (confetti, coming down from the sky into it: each bit its own colour, fluttering)
    const { x: X, y: Y, z: Z } = BUNKER;
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(CONF_GEO, new THREE.MeshBasicMaterial({ color: LOOK_COLORS[i % 8], side: THREE.DoubleSide }));
      m.position.set(X + rand(-7.5, 7.5), Y + rand(3.5, 7), Z + rand(-5, 5)); m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6)); scene.add(m);
      LOBBY.conf.push({ m, life: rand(5, 7), spin: V3(rand(-6, 6), rand(-6, 6), rand(-6, 6)), sway: rand(0, 6) });
    }
  }
}

// ---------------------------------------------------------------- each frame
const _lbc = V3();
function updateLobby(dt) {
  if (!LOBBY.built) return;
  const on = inLobby();
  LOBBY.t += dt;
  LOBBY.alarmT = Math.max(0, LOBBY.alarmT - dt); LOBBY.partyT = Math.max(0, LOBBY.partyT - dt);
  // (the lights: steady; off; every colour chasing round for a party. The siren: flashing, for the alarm)
  const flash = LOBBY.alarmT > 0 && Math.sin(LOBBY.t * 12) > 0;
  LOBBY.bulbs.forEach((b, i) => {
    if (LOBBY.partyT > 0) b.m.material.color.setHSL((LOBBY.t * 0.8 + i * 0.07) % 1, 1, 0.6);
    else if (LOBBY.alarmT > 0) b.m.material.color.setHex(flash ? 0xff2a1a : 0x4a1010);
    else b.m.material.color.setHex(LOBBY.dark ? 0x2a2a30 : b.c);
  });
  if (LOBBY.red) LOBBY.red.material.color.setHex(flash ? 0xff2a1a : 0x7a1a1a);
  for (let i = LOBBY.conf.length - 1; i >= 0; i--) {
    const c = LOBBY.conf[i]; c.life -= dt;
    c.m.position.y -= dt * 1.1; c.m.position.x += Math.sin(LOBBY.t * 2 + c.sway) * dt * 0.5;
    c.m.rotation.x += c.spin.x * dt; c.m.rotation.y += c.spin.y * dt; c.m.rotation.z += c.spin.z * dt;
    if (c.m.position.y < BUNKER.y + 0.02) { c.m.position.y = BUNKER.y + 0.02; c.spin.set(0, 0, 0); c.m.rotation.set(-Math.PI / 2, 0, c.m.rotation.z); }
    if (c.life < 0) { scene.remove(c.m); c.m.material.dispose(); LOBBY.conf.splice(i, 1); }
  }
  for (const B of LOBBY.buttons) { B.pressT = Math.max(0, B.pressT - dt); if (B.cap) B.cap.position.y = B.y0 - (B.pressT > 0 ? 0.06 : 0); }
  for (const g of LOBBY.pegs) g.hat.visible = g.k !== LOOK.h;   // (the hat you're wearing's off its peg)
  updateChairs(dt);
  if (!on || !ME.alive || body.limp) return;
  const hands2 = [body.pos[5], body.pos[6]], grab = held('grab');
  // (a hat: grab it off its peg to wear it; grab its empty peg to hang yours back up)
  if (!grab) LOBBY.took = false;
  else if (!LOBBY.took) {
    let g = null, gd = 0.5;
    for (const q of LOBBY.pegs) for (const h of hands2) { const d = h.distanceTo(q.at); if (d < gd) { gd = d; g = q; } }
    if (g) { LOBBY.took = true; LOOK.h = LOOK.h === g.k ? 'none' : g.k; saveLook(); wearLook(); sfx('click'); }
  }
  // (a button in reach: E)
  const chest = shoulderMid(body.pos, _lbc);
  let best = null, bd = 9;
  for (const B of LOBBY.buttons) { const d = B.at.distanceTo(chest); if (d < B.reach && d < bd) { bd = d; best = B; } }
  const key = keyName(BINDS.build[0]);
  if (best) {
    P.hint = `${key}: ${typeof best.label === 'function' ? best.label() : best.label}`;
    if (hit('build')) { best.pressT = 0.2; sfx('click'); best.act(); }
  } else if (!P.hint) P.hint = 'Press V when you\'re ready';
}
