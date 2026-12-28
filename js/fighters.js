// The other players' ragdolls, and hits landing on bodies.
// Online, each computer runs its own ragdoll. Everyone else is shown as a puppet: a ragdoll with no brain,
// whose body is put wherever their computer says it is (see net.js). When you hit a puppet, your computer
// tells theirs, and theirs does the hit for real (so they get knocked flying on their own screen, and you see
// it a moment later).
// Hits don't hurt your health (see disasters.js): they add to your damage %, and the more damage you've got,
// the further the next hit sends you. It all resets each round. So a punch can't kill anyone, but it can knock
// them right into a meteor's path.
'use strict';
const fighters = [];        // the other players on the island now (puppets)
const FIGHTER_POOL = [];    // all the ragdolls for them (loaded once; the spare ones wait off stage)
const MAX_FIGHTERS = 7;     // (8 players in a room: you and 7 more)

function loadFighter() {
  new THREE.GLTFLoader().load('models/ragdoll.glb', gltf => {
    const F = { B: makeBody(), rig: null, pos: V3(), vel: V3(), yaw: 0, punch: null, dmg: 0, hitT: 0, grab: null, remote: true, color: 0xff4a4a };
    const old = RIG;
    F.rig = setupRig(gltf, F.color);
    RIG = old;
    scene.remove(F.rig.root);   // (off stage till someone joins)
    FIGHTER_POOL.push(F);
  });
}

// a player joins: a free puppet for them, in their colour (null if there's none free)
function bringOn(color) {
  const F = FIGHTER_POOL.find(F => !fighters.includes(F));
  if (!F) return null;
  fighters.push(F); scene.add(F.rig.root);
  F.B.size = 1; F.B.R = RAG_R;
  F.dmg = 0; F.punch = null; F.grab = null; F.hitT = 0; F.color = color;
  F.rig.mesh.material.color.copy(col(color));
  withBody(F, () => initBody(V3(0, terrainH(0, 0), 0), 0));   // (put where they really are by their first message)
  return F;
}
// they've left: off stage
function takeOff(F) {
  for (const h of hands) if (h.fb === F) releaseHand(h);
  F.grab = null;
  const i = fighters.indexOf(F);
  if (i >= 0) fighters.splice(i, 1);
  scene.remove(F.rig.root);
}

// do something with a fighter's body as the current `body`
function withBody(F, fn) {
  const old = body; body = F.B;
  try { return fn(); } finally { body = old; }
}

// ---------------------------------------------------------------- physics (each small step)
const _fa = V3(), _nd = V3();
function stepFighters() {
  for (const F of fighters) withBody(F, () => remoteRocks(F));
  // nobody walks through anybody (puppets that are dead aren't there)
  const all = [playerBody, ...fighters.filter(F => F.rig.root.visible).map(F => F.B)];
  if (!ME.alive) all.shift();
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) bodiesBump(all[a], all[b]);
}

// (each physics step) a rock of yours hits them? (on your computer, their body's only a puppet, so it's checked
// here.) And are they dragging you while you're down? Then the bit of you they've got hold of is pulled toward
// their hand. (Press a key to get up and break free, as normal.)
function remoteRocks(F) {
  if (F.grab && playerBody.limp && ME.alive) {
    const q = playerBody.pos[F.grab.i], d = _nd.subVectors(F.grab.at, q), gap = d.length();
    if (gap > 0.1 && gap < 1.6 * S) q.addScaledVector(d, Math.min((gap - 0.1) * 0.45, 0.03) / gap);
  }
  const hitBy = bodyHitsProps();
  if (hitBy && !F.B.limp && F.hitT <= 0 && (hitBy.heldBy === playerBody || hitBy.lastBy === playerBody)) {
    const [dm, heft] = propHit(hitBy);
    playerHits(F, dm, propDir(hitBy, F.B, V3()), 1, heft);
  }
}

// how fast a prop as a whole is going (its middle, not a spinning corner), into out
function propVel(pr, out) {
  out.set(0, 0, 0);
  for (let k = 0; k < pr.pts.length; k++) out.add(pr.pts[k]).sub(pr.prev[k]);
  return out.divideScalar(pr.pts.length * H);
}
// which way a prop that hit a body was going (into out)
function propDir(pr, B, out) {
  propVel(pr, out); out.y = 0;
  if (out.lengthSq() < 1e-10) out.subVectors(B.pos[7], pr.c).setY(0);
  return out.normalize();
}

// which of a body's points does a fist (at p, radius r) hit? (-1: none)
function fistHits(p, r, B) {
  if (Math.abs(p.x - B.pos[7].x) > 2 || Math.abs(p.z - B.pos[7].z) > 2) return -1;
  for (const i of [0, 1, 2, 7, 8, 3, 4, 9, 10, 5, 6]) if (p.distanceTo(B.pos[i]) < r + B.R[i]) return i;
  return -1;
}

// two bodies push each other apart, point by point. (Gently: a little each step, and mostly without turning
// the push into speed. Shoving deeply overlapping bodies apart all at once used to fling people across the
// island, e.g. when someone landed right on you.)
const _bb = V3();
function bodiesBump(A, B) {
  if (Math.abs(A.pos[7].x - B.pos[7].x) > 2.5 || Math.abs(A.pos[7].z - B.pos[7].z) > 2.5) return;
  for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) {
    const m = A.R[i] + B.R[j];
    _bb.subVectors(A.pos[i], B.pos[j]);
    const d = _bb.length();
    if (d >= m || d < 1e-5) continue;
    _bb.multiplyScalar(Math.min((m - d) * 0.5, 0.01) / d);
    A.pos[i].add(_bb); B.pos[j].sub(_bb);
    A.prev[i].addScaledVector(_bb, 0.7); B.prev[j].addScaledVector(_bb, -0.7);
  }
}

// a blow lands on a body: point k (and, less, the rest of it) gets shoved along dir
function knock(B, k, dir, speed) {
  for (let i = 0; i < 13; i++) {
    const w = i === k ? 1 : 0.25 / (1 + B.pos[i].distanceTo(B.pos[k]) * 3);
    B.prev[i].addScaledVector(dir, -speed * w * H);
  }
}

// A hit: dmg is added to your damage %, then you're knocked along dir, harder the more damage you've got.
// A light knock just rocks the part that was hit (point k); a hard one sends the whole body flying.
// (heft: how much weight is behind it. A big rock shoves harder than its damage alone would.)
// (hit and b: how hard a blow is to start with, and how much more a harder blow; per: how much damage it
// takes to double that; max: the fastest anyone flies)
const LAUNCH = 7;
const TOUGH = { hit: 1, b: 0.2, per: 38, max: 18 };
const _lv = V3();
function hitBody(B, damage, dmg, dir, k, heft = 1) {
  damage += dmg;
  const T = TOUGH;
  const speed = Math.min(T.max, T.hit * (1.5 + dmg * T.b) * (1 + damage / T.per) * heft);
  fxHit(B, B.pos[k], dmg, speed >= LAUNCH);   // (POW! and stars: see fx.js)
  if (speed < LAUNCH) { knock(B, k, dir, speed + 2); return damage; }
  // sent flying: the whole body, up and away
  withBody({ B }, () => goLimp());
  _lv.copy(dir).setY(0).normalize().multiplyScalar(speed).y = speed * 0.45 + 2;
  for (let i = 0; i < 13; i++) B.prev[i].copy(B.pos[i]).addScaledVector(_lv, -H);
  knock(B, k, dir, 3);
  return damage;
}

// How hard a rock (or any prop) hits: heavier and faster hits harder. A pebble flicked about barely stings;
// a big rock swung into someone sends them flying even when they're fresh. Returns [damage, heft].
const _pvh = V3();
function propHit(pr) {
  const v = propVel(pr, _pvh).length();
  return [clamp(Math.pow(pr.mass, 0.6) * v * 1.6, 4, 45), 1 + Math.min(pr.mass, 16) / 24];
}

// You hit another player (a punch, a kick, or a rock you swung): their computer does the hit (see net.js)
function playerHits(F, dmg, dir, k, heft = 1) {
  netHit(F, dmg, dir, k, heft);
  faceFlash(playerBody, 'happy', 0.5);
}

// Slammed into a tree or a boulder: someone knocked flying who hits one hard. Returns how hard they hit it
// (0: they didn't), once per slam.
function slammed(B) {
  const v = B.pos[7].distanceTo(B.prev[7]) / H;
  B.slamT = (B.slamT || 0) - H;
  let hit = 0;
  if (B.limp && B.slamT <= 0 && (B.lastV || 0) > 4.5) {
    for (const i of [0, 1, 2, 7, 8]) {
      const p = B.pos[i];
      for (const s of solids) {
        if (s.noGrab || Math.abs(s.c.x - p.x) > s.rad + 0.5 || Math.abs(s.c.z - p.z) > s.rad + 0.5) continue;
        if (obbContact(s, p, B.R[i] + 0.06) > 0) { hit = B.lastV; break; }
      }
      if (hit) break;
    }
  }
  B.lastV = v;
  if (hit) B.slamT = 0.6;
  return hit;
}

// someone hit you (or a rock did)
function hurtPlayer(dmg, dir, k, heft = 1) {
  if (!ME.alive) return;
  P.hitT = 0.3;
  P.dmg = hitBody(playerBody, P.dmg, dmg, dir, k, heft);
  if (playerBody.limp) { P.punch = null; releaseHands(); }
  // (a hit that doesn't send you flying still shoves you back a step, harder the more damage you've got)
  else {
    _lv.copy(dir).setY(0).normalize().multiplyScalar((2.5 + dmg * 0.15) * (1 + P.dmg / 80));
    P.vel.x += _lv.x; P.vel.z += _lv.z;
  }
}

// glow redder the more damage you've taken
const HOT = col(0xff3000);
function glow(rig, dmg) { rig.mesh.material.emissive.copy(HOT).multiplyScalar(Math.min(1, dmg / 150) * 0.75); }

// ---------------------------------------------------------------- drawing
function drawFighters() {
  const old = RIG;
  for (const F of fighters) {
    RIG = F.rig; poseRig(F.B.pos);
    glow(F.rig, F.dmg);
  }
  RIG = old;
}
