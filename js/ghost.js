// GHOSTS: out of the round and flying about with the free camera, you're a ghost: an almost see-through you,
// a floppy ragdoll drifting along where your camera is, arms out and legs dangling. Everyone else sees it (you
// don't: you're looking out of its eyes). Online, where it is goes out ten times a second.
'use strict';
const GHOST_POOL = [];
function loadGhosts() {
  for (let i = 0; i < 4; i++) new THREE.GLTFLoader().load('models/ragdoll.glb', gltf => {
    const old = RIG;
    const rig = setupRig(gltf, 0xffffff);
    RIG = old;
    scene.remove(rig.root);
    // (see-through, and glowing a little, all of it: the outline and the eyes too)
    rig.root.traverse(o => {
      if (!o.material) return;
      o.material = o.material.clone();
      o.material.transparent = true; o.material.opacity = o === rig.mesh ? 0.32 : 0.18; o.material.depthWrite = false;
      if (o.material.emissive) o.material.emissive.setRGB(0.55, 0.58, 0.62);
      o.castShadow = false; o.renderOrder = 5;
    });
    GHOST_POOL.push({ rig, pts: [], want: V3(), yaw: 0, used: false, on: false, t: Math.random() * 9 });
  });
}
const GHOSTS = new Map();   // (whose (an id) → the ghost they are)
const _gb = V3(), _gp = [];
function ghostFor(id, color) {
  let G = GHOSTS.get(id);
  if (!G) {
    G = GHOST_POOL.find(G => !G.used); if (!G) return null;
    G.used = true; GHOSTS.set(id, G); G.pts.length = 0;
    scene.add(G.rig.root);
  }
  G.rig.mesh.material.color.setRGB(1, 1, 1);   // (white, whoever it is: the user's call)
  return G;
}
function ghostGone(id) {
  const G = GHOSTS.get(id); if (!G) return;
  G.used = false; G.on = false; scene.remove(G.rig.root); GHOSTS.delete(id);
}
// one frame of a ghost: drifting toward where it's wanted (its head there), floppy, bobbing
function driftGhost(G, dt) {
  G.t += dt;
  const base = _gb.copy(G.want); base.y -= 1.55 * S;
  standPose(_gp, base, G.yaw);
  fwdOf(G.yaw, _zf); rightOf(G.yaw, _zr);
  const bob = Math.sin(G.t * 1.7) * 0.08 * S;
  for (let i = 0; i < 13; i++) _gp[i].y += bob;
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, sw = Math.sin(G.t * 1.3 + i * 2.1);
    _gp[3 + i].addScaledVector(_zr, side * 0.12 * S).y += 0.05 * S;                                   // (arms out, floating)
    _gp[5 + i].addScaledVector(_zr, side * 0.3 * S).addScaledVector(_zf, sw * 0.08 * S).y += 0.22 * S;
    _gp[9 + i].addScaledVector(_zf, -0.06 * S + sw * 0.05 * S);                                      // (legs trailing)
    _gp[11 + i].addScaledVector(_zf, -0.2 * S + sw * 0.1 * S).y += 0.12 * S;
  }
  // (each bit follows on a little behind: the head first, the feet last. Floppy, like a ragdoll)
  const far = !G.pts.length || G.pts[0].distanceTo(_gp[0]) > 25;
  for (let i = 0; i < 13; i++) {
    if (far) { G.pts[i] = (G.pts[i] || V3()).copy(_gp[i]); continue; }
    const k = 1 - Math.exp(-(i === 0 ? 12 : i < 7 ? 8 : 4.5) * dt);
    G.pts[i].lerp(_gp[i], k);
  }
  const old = RIG;
  try { RIG = G.rig; poseRig(G.pts); } finally { RIG = old; }
}

// (each frame) yours, and everyone else's
let ghostSendT = 0, ghostWas = false;
function updateGhosts(dt) {
  const mine = !ME.alive && started;
  if (mine) {
    // (yours: there for everyone else, at your camera, facing the way you look. Not drawn for you)
    if (NET.on && (ghostSendT -= dt) < 0) { ghostSendT = 0.1; netSend({ t: 'ghost', x: r3(SPEC.pos.x), y: r3(SPEC.pos.y), z: r3(SPEC.pos.z), yw: r3(SPEC.yaw) }); }
  } else if (ghostWas && NET.on) netSend({ t: 'ghost', off: 1 });
  ghostWas = mine;
  for (const [id, G] of GHOSTS) {
    const p = NET.peers.get(id);
    if (!p || p.alive !== false || !NET.on) { ghostGone(id); continue; }
    driftGhost(G, dt);
  }
}
function netGhost(p, m) {
  if (m.off || p.alive !== false) { ghostGone(p.id); return; }
  const G = ghostFor(p.id, p.color || 0xffffff); if (!G) return;
  G.want.set(m.x, m.y, m.z); G.yaw = m.yw;
}
