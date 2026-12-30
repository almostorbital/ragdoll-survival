// PULLEYS (the user's wheel and weight; the rope made here). A wheel with a rope over it, a knotted end on
// each side (the code calls them hooks). Weld the wheel up high (a cliff top, a tower), then hang things on the hooks: carry something to a
// hook and let go, and it hangs there (pry it off again to unhook it). The heavier side goes down, and the other
// goes up. The WEIGHT is the heaviest thing on the island: hang it on one hook, and whatever's on the other,
// a plank, a crate, you (grab the hook and hold on), goes up. (Carry a hook yourself and you can pull the rope.)
// What for: getting yourself and heavy pieces up the plateau's cliffs, or up onto a high base.
'use strict';

const ROPE_L = 10;         // (how long each pulley's rope is, end to end over the wheel)
const PULLEY_R = 0.3;      // (where the rope leaves the wheel, either side of its middle)
const PLAYER_KG = 9;       // (how heavy you are, hanging on a hook: the weight's heavier)
const HOOK = { name: 'rope end', w: 0.2, h: 0.16, d: 0.2, mass: 0.4, color: 0x8a8e96, metal: true, gadget: 'hook', hp: 400 };
const PULLEYS = [];

// (a rope's end: just a knot of rope, no hook. Things tie straight onto it)
const ropeM = toonM({ color: col(0x9a7a4a) });
function hookMesh() {
  const g = new THREE.Group();
  const knot = outline(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), ropeM), 0.01); knot.scale.set(1, 0.8, 1); g.add(knot);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(g); return g;
}
function ropeMesh() { const m = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), ropeM), 0.012); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; }

// (on the island being built: each pulley gets its two hooks, next to it)
function makeHooks() {
  for (const pu of props) {
    if (pu.gadget !== 'pulley') continue;
    pu.hooks = [];
    for (const s of [-1, 1]) {
      const x = pu.c.x + s * 0.7, z = pu.c.z + 0.3, h = addCrate(x, 0, z, HOOK.w, HOOK.h, HOOK.d, HOOK.color, HOOK.mass, 'hook');
      scene.remove(h.mesh); h.mesh = hookMesh(); h.scrap = HOOK; h.gadget = 'hook'; h.fric = 0.6; h.bounce = 0.05;
      placeBox(h, V3(x, terrainH(x, z) + HOOK.h / 2 + 0.02, z), new THREE.Quaternion());
      h.homePts = h.pts.map(v => v.clone()); h.home = h.c.clone(); h.sleep = true;
      h.pulley = pu; h.side = s; h.hp = HOOK.hp; pu.hooks.push(h);
    }
    pu.ropes = [ropeMesh(), ropeMesh(), ropeMesh(), ropeMesh()];   // (each side: wheel to the cliff edge, edge to the end)
    PULLEYS.push(pu);
  }
}

// where the rope leaves the wheel, on side s (either side of it, level with its middle)
const _pua = V3(), _pub = V3(), _pud = V3(), _put = V3();
function ropeFrom(pu, s, out) {
  _put.set(pu.ax.x, 0, pu.ax.z); if (_put.lengthSq() < 1e-4) _put.set(1, 0, 0); _put.normalize();
  return out.copy(pu.c).addScaledVector(_put, s * PULLEY_R);
}
// where a rope from s down to t rubs over the ground (a cliff's edge): the rope bends there instead of going through
const _pbn = [V3(), V3()];
function ropeBend(s, t, out) {
  let best = 0.05, at = -1;
  for (let k = 1; k < 16; k++) {
    const f = k / 16, x = s.x + (t.x - s.x) * f, z = s.z + (t.z - s.z) * f, y = s.y + (t.y - s.y) * f;
    const over = terrainH(x, z) + 0.06 - y;
    if (over > best) { best = over; at = f; }
  }
  if (at < 0) return null;
  const x = s.x + (t.x - s.x) * at, z = s.z + (t.z - s.z) * at;
  return out.set(x, terrainH(x, z) + 0.06, z);
}
// the top of a hook (where the rope ties on), and the top of whatever hangs on it
const hookTop = (h, out) => out.copy(h.c).addScaledVector(h.ay, h.h.y);
const halfUp = pr => Math.abs(pr.ax.y) * pr.h.x + Math.abs(pr.ay.y) * pr.h.y + Math.abs(pr.az.y) * pr.h.z;
const pinned = pr => pr.nailed || pr.group || pr.held || pr.gone;   // (welded, flying, or being carried: it won't be pulled about)
function heldByMe(h) { return hands.some(o => o.pr === h && holds(o)); }
// move a piece along by d (it carries its speed on: see stepProps)
function shove(pr, d) { const L = d.length(); if (L > 0.03) d.multiplyScalar(0.03 / L); for (const p of pr.pts) p.add(d); pr.sleep = false; pr.calm = 0; }   // (a bit at a time: never a sudden yank)
// moved along by d, keeping its speed (the rope: see stepPulleys)
function carryAlong(pr, d) { for (let i = 0; i < 8; i++) { pr.pts[i].add(d); pr.prev[i].add(d); } pr.sleep = false; pr.calm = 0; }
// how fast it's going along u
function speedAlong(pr, u) { let v = 0; for (let i = 0; i < 8; i++) v += (pr.pts[i].x - pr.prev[i].x) * u.x + (pr.pts[i].y - pr.prev[i].y) * u.y + (pr.pts[i].z - pr.prev[i].z) * u.z; return v / 8 / H; }
function speedUp(pr, u, j) { for (const p of pr.prev) p.addScaledVector(u, -j * H); }

// (welded up: the rope fits it, long enough for one end to reach the ground below, with the other at the wheel)
function fitRope(pu) {
  let low = terrainH(pu.c.x, pu.c.z);
  for (let r = 1; r <= 5; r++) for (let a = 0; a < 8; a++) low = Math.min(low, Math.max(SEA.base, terrainH(pu.c.x + Math.cos(a * Math.PI / 4) * r, pu.c.z + Math.sin(a * Math.PI / 4) * r)));
  return clamp(pu.c.y - low + 0.1, 3, 18);
}
// ---------------------------------------------------------------- every physics step (after the pieces move)
function stepPulleys() {
  for (const pu of PULLEYS) {
    if (pu.gone || !pu.hooks) continue;
    const [A, B] = pu.hooks;
    if (!pu.nailed) pu.ropeL = 0; else if (!pu.ropeL) pu.ropeL = fitRope(pu);
    const RL = pu.ropeL || ROPE_L;
    for (let it = 0; it < 3; it++) {
      // (what hangs on a hook stays hung there: the two pulled together, the lighter one moving more)
      for (const h of pu.hooks) {
        const L = h.load; if (!L) continue;
        if (L.gone || L.nailed) { unhook(L, false); continue; }
        _pud.set(h.c.x - L.c.x, h.c.y - h.h.y - (L.c.y + halfUp(L)), h.c.z - L.c.z);
        const wh = pinned(h) ? 0 : 1 / h.mass, wl = pinned(L) ? 0 : 1 / L.mass;
        if (wh + wl === 0 || _pud.lengthSq() < 1e-6) continue;
        shove(L, _pua.copy(_pud).multiplyScalar(wl / (wh + wl)));
        shove(h, _pua.copy(_pud).multiplyScalar(-wh / (wh + wl)));
      }
      // the rope: one length, over the wheel. Pulled tight, the heavier side wins
      const sA = ropeFrom(pu, -1, V3()), sB = ropeFrom(pu, 1, V3());
      // (an end pulled right up stops at the wheel: it can't go up and over it)
      for (const [h, sv] of [[A, sA], [B, sB]]) {
        const over = hookTop(h, _put).y - (sv.y - 0.4); h.atTop = over > -0.05;
        if (over <= 0 || pinned(h)) continue;
        for (const pr of h.load ? [h, h.load] : [h]) for (let i = 0; i < 8; i++) {
          pr.pts[i].y -= over;
          pr.prev[i].y = Math.max(pr.prev[i].y - over, pr.pts[i].y);   // (and its going up stopped)
        }
      }
      const tA = hookTop(A, V3()), tB = hookTop(B, V3());
      // (over a cliff edge: the rope runs from the wheel to the edge, and on from there)
      const bA = ropeBend(sA, tA, _pbn[0]), bB = ropeBend(sB, tB, _pbn[1]);
      const pA = bA || sA, pB = bB || sB;
      const dA = pA.distanceTo(tA) + (bA ? sA.distanceTo(bA) : 0), dB = pB.distanceTo(tB) + (bB ? sB.distanceTo(bB) : 0), e = Math.min(0.08, dA + dB - RL);   // (a bit at a time, so nothing's ever flung)
      if (e <= 0) continue;
      const mass = h => pinned(h) || h.atTop || (h.load && pinned(h.load)) ? Infinity : h.mass + (h.load ? h.load.mass : 0) + (heldByMe(h) ? PLAYER_KG : 0);
      const mA = mass(A), mB = mass(B), wA = 1 / mA, wB = 1 / mB;
      if (wA + wB === 0) continue;
      // (pulled in to the rope's length, the lighter side moving more; and their speeds along the rope made to
      // match, like a real rope going tight: so the heavy side going down pulls the light side up)
      const uA = _pua.subVectors(pA, tA).normalize(), uB = _pub.subVectors(pB, tB).normalize();
      const W = wA + wB, side = (h, u, w) => { if (!w) return; _pud.copy(u).multiplyScalar(e * w / W); carryAlong(h, _pud); if (h.load) carryAlong(h.load, _pud); };
      side(A, uA, wA); side(B, uB, wB);
      const s = speedAlong(A, uA) + speedAlong(B, uB);   // (below 0: the rope's being stretched)
      if (s < 0 && s > -40) {
        const kick = (h, u, w) => { if (!w) return; speedUp(h, u, -s * w / W); if (h.load) speedUp(h.load, u, -s * w / W); };
        kick(A, uA, wA); kick(B, uB, wB);
      }
    }
  }
}

// ---------------------------------------------------------------- hanging things on, and off
function hookNear(pr) {
  if (!pr || pr.gadget === 'hook' || pr.gadget === 'pulley' || pr.onHook) return null;
  let best = null, bd = 0.8;
  for (const pu of PULLEYS) for (const h of pu.hooks || []) {
    if (h.load || h.gone) continue;
    const d = Math.hypot(h.c.x - pr.c.x, h.c.z - pr.c.z) + Math.max(0, Math.abs(pr.c.y + halfUp(pr) - (h.c.y - h.h.y)) - 0.2);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}
function hookOn(pr, h, mine) {
  if (!h || h.load || pr.onHook) return;
  h.load = pr; pr.onHook = h; sfx('click'); sfx('thing', 'metal', h.c);
  // (put straight on it: moved, speed and all, so it doesn't come flying)
  _pud.set(h.c.x - pr.c.x, h.c.y - h.h.y - (pr.c.y + halfUp(pr)), h.c.z - pr.c.z);
  for (let i = 0; i < 8; i++) { pr.pts[i].add(_pud); pr.prev[i].add(_pud); }
  boxFrame(pr); pr.sleep = false; h.sleep = false;
  if (mine && NET.on) netSend({ t: 'hook', i: props.indexOf(pr), h: props.indexOf(h) });
}
function unhook(pr, mine) {
  const h = pr.onHook; if (!h) return;
  h.load = null; pr.onHook = null; pr.sleep = false;
  if (mine && NET.on) netSend({ t: 'hook', i: props.indexOf(pr), h: -1 });
}
function netHook(m) {
  const pr = props[m.i]; if (!pr) return;
  if (m.h < 0) unhook(pr, false); else hookOn(pr, props[m.h], false);
}

// ---------------------------------------------------------------- every frame: the ropes drawn
const _pry = V3(0, 1, 0);
function ropeBit(r, a, b, show) {
  r.visible = show; if (!show) return;
  _pud.subVectors(b, a); const L = _pud.length();
  r.position.copy(a).addScaledVector(_pud, 0.5); r.scale.set(1, Math.max(0.01, L), 1);
  if (L > 1e-4) r.quaternion.setFromUnitVectors(_pry, _pud.multiplyScalar(1 / L));
}
function updatePulleys() {
  for (const pu of PULLEYS) {
    if (!pu.hooks) continue;
    pu.hooks.forEach((h, i) => {
      const s = ropeFrom(pu, i ? 1 : -1, V3()), t = hookTop(h, V3()), b = ropeBend(s, t, V3());
      const show = !pu.gone && !h.gone;
      ropeBit(pu.ropes[i * 2], s, b || t, show);
      ropeBit(pu.ropes[i * 2 + 1], b || t, t, show && !!b);
    });
  }
}
