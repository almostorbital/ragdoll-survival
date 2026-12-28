// THE LOBBY: where you start. A cosy room (well away from the island, out of sight) with hats on stands along
// the back wall: walk up to one and press E (USE on a phone) to put it on, and it's yours from then on. Your
// LOCKER: open it (E) to change your colour, and to swap between the hats you've picked up (or none). The big
// door: walk through it, out to the island. On your own, the round's clock waits till you do; online, the
// game goes on without you, and when a disaster starts you're sent out anyway.
// What you look like is remembered (localStorage), and sent to everyone online (in the 'look' message, see
// net.js), so they see your colour and your hat.
'use strict';
const LOBBY = { in: false, at: V3(), meshes: [], stands: [], locker: null, door: null, near: null, open: false };
const LOOK = (() => { try { return Object.assign({ c: null, h: '', got: [] }, JSON.parse(localStorage.getItem('disasterLook') || '{}')); } catch (e) { return { c: null, h: '', got: [] }; } })();
const saveLook = () => { try { localStorage.setItem('disasterLook', JSON.stringify({ c: LOOK.c, h: LOOK.h, got: LOOK.got })); } catch (e) {} };
const LOOK_COLORS = [0x2f7bff, 0xff4a4a, 0x2fcf6a, 0xffb52a, 0xa45cff, 0xff5fb0, 0x22c3e6, 0xf2f2f2, 0x3a3a44, 0xff8a3a, 0x8fd84a, 0x7a5a3a, 0xf2e04a, 0x5a6aff, 0xd04a8a, 0x4ad0b0];

// ---------------------------------------------------------------- the hats (all made of simple shapes)
const HATS = [
  ['top', 'top hat'], ['cowboy', 'cowboy hat'], ['party', 'party hat'], ['crown', 'crown'], ['hard', 'hard hat'],
  ['beanie', 'beanie'], ['chef', 'chef\'s hat'], ['viking', 'horned helmet'], ['prop', 'propeller cap'], ['cone', 'traffic cone'],
];
function makeHat(id) {
  const g = new THREE.Group(), u = S;   // (made for a head about 0.2 across; S: the game's scale)
  const add = (geo, c, x = 0, y = 0, z = 0, th = 0.012) => { const m = outline(new THREE.Mesh(geo, toonM({ color: col(c) })), th); m.position.set(x * u, y * u, z * u); m.scale.setScalar(u); g.add(m); return m; };
  if (id === 'top') { add(new THREE.CylinderGeometry(0.27, 0.27, 0.025, 24), 0x26262c, 0, 0.01); add(new THREE.CylinderGeometry(0.16, 0.17, 0.3, 24), 0x26262c, 0, 0.16); add(new THREE.CylinderGeometry(0.172, 0.172, 0.05, 24), 0xd03a3a, 0, 0.06, 0, 0.004); }
  else if (id === 'cowboy') { const b = add(new THREE.CylinderGeometry(0.36, 0.36, 0.025, 28), 0x8a5a32, 0, 0.01); b.scale.z = u * 0.85; add(new THREE.CylinderGeometry(0.15, 0.18, 0.17, 20), 0x8a5a32, 0, 0.1); add(new THREE.CylinderGeometry(0.182, 0.182, 0.04, 20), 0x3a2418, 0, 0.04, 0, 0.004); }
  else if (id === 'party') { add(new THREE.ConeGeometry(0.15, 0.36, 18), 0xff5fb0, 0, 0.18); add(new THREE.SphereGeometry(0.05, 10, 8), 0xf2e04a, 0, 0.37); add(new THREE.TorusGeometry(0.12, 0.015, 6, 18).rotateX(Math.PI / 2), 0x4ab0f0, 0, 0.08, 0, 0.004); }
  else if (id === 'crown') { add(new THREE.CylinderGeometry(0.16, 0.15, 0.1, 20, 1, true), 0xf2c83a, 0, 0.05); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(new THREE.ConeGeometry(0.04, 0.1, 6), 0xf2c83a, Math.sin(a) * 0.15, 0.14, Math.cos(a) * 0.15, 0.006); add(new THREE.SphereGeometry(0.022, 8, 6), i % 2 ? 0xd03a3a : 0x3a8ad0, Math.sin(a) * 0.16, 0.05, Math.cos(a) * 0.16, 0.003); } }
  else if (id === 'hard') { add(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0xf2c83a, 0, 0.0); const b = add(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 20), 0xf2c83a, 0, 0.005, -0.04); b.scale.z = u * 1.15; add(new THREE.BoxGeometry(0.04, 0.03, 0.36), 0xe0b02a, 0, 0.19, 0, 0.004); }
  else if (id === 'beanie') { add(new THREE.SphereGeometry(0.195, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x3a6ad8, 0, 0.0); add(new THREE.TorusGeometry(0.19, 0.04, 8, 22).rotateX(Math.PI / 2), 0x2a52b0, 0, 0.02); add(new THREE.SphereGeometry(0.06, 10, 8), 0xf2f2f2, 0, 0.22); }
  else if (id === 'chef') { add(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 20), 0xf6f6f6, 0, 0.08); const t = add(new THREE.SphereGeometry(0.2, 18, 12), 0xf6f6f6, 0, 0.22); t.scale.y = u * 0.6; }
  else if (id === 'viking') { add(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x8a8a94, 0, 0.0); add(new THREE.TorusGeometry(0.2, 0.025, 6, 22).rotateX(Math.PI / 2), 0x6a5a3a, 0, 0.01); for (const s of [-1, 1]) { const h = add(new THREE.ConeGeometry(0.045, 0.22, 10), 0xf2ead8, s * 0.22, 0.12, 0); h.rotation.z = -s * 0.7; } }
  else if (id === 'prop') {
    add(new THREE.SphereGeometry(0.195, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0xd03a3a, 0, 0.0); const b = add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20), 0x3a8ad0, 0, 0.005, -0.08); b.scale.x = u * 0.7;
    add(new THREE.CylinderGeometry(0.015, 0.015, 0.06, 6), 0x6a6a72, 0, 0.22, 0, 0.003);
    const p = new THREE.Group(); p.position.y = 0.25 * u; for (const s of [-1, 1]) { const bl = outline(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.05), toonM({ color: col(s > 0 ? 0xf2e04a : 0x2fcf6a) })), 0.004); bl.position.x = s * 0.1; p.add(bl); } p.scale.setScalar(u); g.add(p); g.userData.spin = p;
  }
  else if (id === 'cone') {
    // (the user's traffic cone, worn as a hat: their own model if it's loaded)
    const K = SCRAP_KINDS.find(K => K.name === 'cone');
    if (K && K.parts) { const m = propModel(K); m.scale.multiplyScalar(0.5 * u); m.position.y = K.h * 0.25 * u; g.add(m); }
    else { add(new THREE.ConeGeometry(0.14, 0.34, 16), 0xff7a1a, 0, 0.17); add(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16), 0x3a3a44, 0, 0.0); }
  }
  return g;
}
const hatName = id => (HATS.find(H => H[0] === id) || [0, 'hat'])[1];

// ---------------------------------------------------------------- the room
function buildLobby() {
  const L = LOBBY, X = ISLE_MID.x + 760, Y = 60, Z = ISLE_MID.z;   // (far off, high up: nobody on the island sees it)
  L.at.set(X, Y, Z);
  const W = 20, D = 13, HT = 6, keep = s => { s.mesh.castShadow = false; s.mesh.receiveShadow = false; L.meshes.push(s.mesh); s.noGrab = true; return s; };
  const box = (x, y, z, w, h, d, c, mtl) => keep(addBox(X + x, Y + y, Z + z, w, h, d, c, 0, 0, 0, mtl));
  // floor, walls, ceiling
  const floorTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#c8945a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#b07e48'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 16, 128, 2); for (let i = 0; i < 8; i++) g.fillRect(((i * 37) % 128), i * 16, 2, 16); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 3); return t; })();
  box(0, -0.25, 0, W, 0.5, D, 0, toonM({ map: floorTex }));
  box(0, HT + 0.25, 0, W, 0.5, D, 0, new THREE.MeshBasicMaterial({ color: 0xf6ead2 }));   // (the ceiling: lit flat, not left in the dark)
  box(0, HT / 2, -D / 2 - 0.25, W, HT, 0.5, 0xbfe0f6);
  box(0, HT / 2, D / 2 + 0.25, W, HT, 0.5, 0xbfe0f6);
  box(-W / 2 - 0.25, HT / 2, 0, 0.5, HT, D, 0xf6d6b8);
  // (the door's wall: two halves and a lintel, the doorway between)
  box(W / 2 + 0.25, HT / 2, -D / 4 - 1, 0.5, HT, D / 2 - 2, 0xf6d6b8);
  box(W / 2 + 0.25, HT / 2, D / 4 + 1, 0.5, HT, D / 2 - 2, 0xf6d6b8);
  box(W / 2 + 0.25, HT - 1, 0, 0.5, 2, 4, 0xf6d6b8);
  // (a stripe round the walls, and a rug)
  for (const [x, z, w, d] of [[0, -D / 2 + 0.02, W, 0.04], [0, D / 2 - 0.02, W, 0.04]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), toonM({ color: col(0x5aa0e0) })); m.position.set(X + x, Y + 1.1, Z + z); scene.add(m); L.meshes.push(m); }
  const rug = new THREE.Mesh(new THREE.CircleGeometry(3.2, 32).rotateX(-Math.PI / 2), toonM({ color: col(0xd85a6a) })); rug.position.set(X - 1, Y + 0.01, Z + 1); scene.add(rug); L.meshes.push(rug);
  const rug2 = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.7, 32).rotateX(-Math.PI / 2), toonM({ color: col(0xf2e04a) })); rug2.position.set(X - 1, Y + 0.015, Z + 1); scene.add(rug2); L.meshes.push(rug2);
  // the way out: a glowing doorway, and a sign over it
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4, HT - 2).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.75 }));
  glow.position.set(X + W / 2 + 0.3, Y + (HT - 2) / 2, Z); scene.add(glow); L.meshes.push(glow); L.door = glow;
  const sign = (text, w, h, bg, fg, size) => { const c = document.createElement('canvas'); c.width = 1024; size *= 2; c.height = Math.round(512 * h / w); const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = fg; g.font = `900 ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height / 2); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })); };
  const s1 = sign('TO THE ISLAND  →', 3.6, 0.7, '#2f7bff', '#ffffff', 58); s1.rotation.y = -Math.PI / 2; s1.position.set(X + W / 2 - 0.02, Y + HT - 1, Z); scene.add(s1); L.meshes.push(s1);
  const s2 = sign('HATS: walk up and put one on!', 7, 0.6, '#fff8ec', '#26262c', 24); s2.position.set(X - 2, Y + 4.3, Z - D / 2 + 0.02); scene.add(s2); L.meshes.push(s2);
  // the hats, on stands along the back wall
  HATS.forEach(([id, name], i) => {
    const x = -W / 2 + 2 + i * ((W - 6) / (HATS.length - 1)), z = -D / 2 + 1.3;
    box(x, 0.55, z, 0.9, 1.1, 0.9, 0xfff8ec);
    const hat = makeHat(id); hat.position.set(X + x, Y + 1.12, Z + z); hat.scale.multiplyScalar(1.6); scene.add(hat); L.meshes.push(hat);
    L.stands.push({ id, name, at: V3(X + x, Y, Z + z), hat });
  });
  // the locker, by the left wall
  const lk = box(-W / 2 + 0.7, 1.3, 2.5, 0.9, 2.6, 1.3, 0x5a8ab8);
  for (const dz of [-0.32, 0.32]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.3, 0.6), toonM({ color: col(0x6a9ac8) })); m.position.set(X - W / 2 + 1.16, Y + 1.3, Z + 2.5 + dz); scene.add(m); L.meshes.push(m); const h = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.06), toonM({ color: col(0xd8d8e0) })); h.position.set(X - W / 2 + 1.18, Y + 1.3, Z + 2.5 + dz * 0.4); scene.add(h); L.meshes.push(h); }
  const s3 = sign('YOUR LOCKER', 1.3, 0.35, '#fff8ec', '#26262c', 64); s3.rotation.y = Math.PI / 2; s3.position.set(X - W / 2 + 1.17, Y + 2.85, Z + 2.5); scene.add(s3); L.meshes.push(s3);
  L.locker = { at: V3(X - W / 2 + 0.7, Y, Z + 2.5), solid: lk };
  for (const m of L.meshes) m.visible = false;
}

// ---------------------------------------------------------------- in and out
function enterLobby() {
  LOBBY.in = true;
  for (const m of LOBBY.meshes) m.visible = true;
  respawn();
}
function leaveLobby() {
  if (!LOBBY.in) return;
  LOBBY.in = false; closeLocker();
  for (const m of LOBBY.meshes) m.visible = false;
  if (!NET.on) ROUND.start = performance.now();   // (on your own: the clock starts now)
  respawn();
  banner('TO THE ISLAND!', 'good');
}
// where you stand in the lobby (respawn uses this while you're in it)
function lobbySpot() { const a = LOBBY.at; return [a.x - 1 + (NET.slot % 4) * 0.8, a.y, a.z + 1 + Math.floor(NET.slot / 4) * 0.8, -Math.PI / 2]; }

// every frame: the hats turning on their stands; what you're next to; out through the door
function updateLobby(dt) {
  for (const s of LOBBY.stands) s.hat.rotation.y += dt * 0.8;
  for (const h of [LOOK.mesh, ...[...NET.peers.values()].map(p => p.hatMesh)]) if (h && h.userData.spin) h.userData.spin.rotation.y += dt * 14;
  LOBBY.near = null;
  if (!LOBBY.in) return;
  if (NET.on && ROUND.phase === 'disaster') { leaveLobby(); return; }   // (online: a disaster's started, out you go)
  if (!ME.alive || body.limp || LOBBY.open) return;
  const me = P.pos, A = LOBBY.at;
  if (me.x > A.x + 10 - 0.2 && Math.abs(me.z - A.z) < 2) { leaveLobby(); return; }
  if (me.y < A.y - 3) { respawn(); return; }
  let best = null, bd = 1.7;
  for (const s of LOBBY.stands) { const d = Math.hypot(me.x - s.at.x, me.z - s.at.z); if (d < bd) { bd = d; best = s; } }
  if (best) {
    LOBBY.near = best;
    const wearing = LOOK.h === best.id;
    P.hint = `${keyName(BINDS.build[0])}: ${wearing ? 'take off' : 'put on'} the ${best.name}`;
    if (hit('build')) wearHat(wearing ? '' : best.id);
    return;
  }
  const L = LOBBY.locker;
  if (Math.hypot(me.x - L.at.x, me.z - L.at.z) < 2) {
    LOBBY.near = L;
    P.hint = `${keyName(BINDS.build[0])}: open your locker`;
    if (hit('build')) openLocker();
  }
}
function wearHat(id) {
  LOOK.h = id;
  if (id && !LOOK.got.includes(id)) LOOK.got.push(id);
  saveLook(); dressMe();
  sfx('thing', 'tree', P.pos);
}
function setMyColor(c) {
  LOOK.c = c; saveLook();
  if (playerRig) playerRig.mesh.material.color.copy(col(myColor()));
  if ($('youFace')) $('youFace').innerHTML = faceHTML(myColor());
}

// ---------------------------------------------------------------- wearing it
// your hat: on your head, every frame (and everyone else's, online: see net.js)
const _htU = V3(), _htR = V3(), _htZ = V3(), _htM = new THREE.Matrix4(), _htS = V3();
function dressMe() {
  if (LOOK.mesh) { scene.remove(LOOK.mesh); LOOK.mesh = null; }
  if (LOOK.h) { LOOK.mesh = makeHat(LOOK.h); scene.add(LOOK.mesh); }
}
function hatOn(hat, B, visible) {
  if (!hat) return;
  hat.visible = visible;
  if (!visible) return;
  const p = B.pos; shoulderMid(p, _htS);
  _htU.subVectors(p[0], _htS).normalize(); _htR.subVectors(p[2], p[1]).normalize();
  _htZ.crossVectors(_htR, _htU).normalize(); _htR.crossVectors(_htU, _htZ);
  _htM.makeBasis(_htR, _htU, _htZ); hat.quaternion.setFromRotationMatrix(_htM);
  hat.position.copy(p[0]).addScaledVector(_htU, 0.27 * S); hat.scale.setScalar(1.15);   // (on top of the head, sized to it)
}
function drawHats() {
  hatOn(LOOK.mesh, playerBody, !!(playerRig && playerRig.root.visible));
  for (const p of NET.peers.values()) {
    if ((p.hatId || '') !== (p.hatShown || '')) { if (p.hatMesh) scene.remove(p.hatMesh); p.hatMesh = p.hatId ? makeHat(p.hatId) : null; if (p.hatMesh) scene.add(p.hatMesh); p.hatShown = p.hatId || ''; }
    hatOn(p.hatMesh, p.F && p.F.B, !!(p.F && p.F.rig.root.visible && p.F.rig.root.parent));
  }
}

// ---------------------------------------------------------------- the locker
function openLocker() {
  LOBBY.open = true;
  let el = $('lockerPanel');
  if (!el) {
    el = document.createElement('div'); el.id = 'lockerPanel'; document.body.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-c],[data-h],#lockerDone'); if (!b) return;
      if (b.id === 'lockerDone') { closeLocker(); lockPointer(); return; }
      if (b.dataset.c != null) setMyColor(+b.dataset.c);
      if (b.dataset.h != null) wearHat(b.dataset.h);
      fillLocker();
    });
  }
  fillLocker(); el.style.display = 'block';
  for (const k in keys) keys[k] = false;
  if (document.pointerLockElement) document.exitPointerLock();
}
function fillLocker() {
  const el = $('lockerPanel'), mine = myColor();
  el.innerHTML = `<h2>YOUR LOCKER</h2><h3>COLOUR</h3><div class="sw">${LOOK_COLORS.map(c => `<button data-c="${c}" class="${c === mine ? 'on' : ''}" style="background:#${c.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
    <h3>HATS</h3><div class="hats"><button data-h="" class="${LOOK.h ? '' : 'on'}">NO HAT</button>${LOOK.got.map(id => `<button data-h="${id}" class="${LOOK.h === id ? 'on' : ''}">${hatName(id).toUpperCase()}</button>`).join('')}</div>
    ${LOOK.got.length ? '' : '<p>No hats yet: go and pick some up off the stands!</p>'}<button id="lockerDone">DONE</button>`;
}
function closeLocker() { LOBBY.open = false; const el = $('lockerPanel'); if (el) el.style.display = 'none'; }
