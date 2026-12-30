// Gadgets: scrap with a trick to it. They lie about with the rest of the scrap, and you grab, turn and weld
// them the same way (see build.js).
//   BOMB      left click while you're holding one lights its fuse (3 seconds: throw it!). Throw one hard and
//             it goes off when it hits something. Fire, a meteor, another bomb going off nearby: it goes off.
//             A big blast: everyone near it goes flying, and it smashes what's built.
//   THRUSTER  a rocket. Set it off and it pushes the way its arrow points (out of the top, away from the
//             nozzle). Weld it to something you've built and the whole thing, everything welded together with
//             it, breaks free of the ground and flies off as one. On its own, it just shoots off.
//   BUTTON    weld it somewhere. Press it (E, or step on it) and it sets off every bomb and thruster welded to
//             the same thing it is (or lying close by). Traps!
//   FAN       switch it on (E, a button, or left click while you hold it). It blows out of its front. Tip it onto its back
//             (T) and weld it, and stand in its wind: you're blown up into the air (and loose scrap with you). Hold one that's on and it flies
//             you the way you're looking, for as long as its battery lasts (it charges up again when it's off).
//   BALLOON   it starts flat. Weld it on to what you've built, and a button (weld one on too) blows up every
//             balloon on it: enough of them (two lift a plank, more for something heavier) and the whole thing
//             floats gently off. Or hold one and left click to blow it up: then you float (big slow jumps, gentle
//             landings). Let go of a blown-up one and it drifts away up into the sky. Anything hits it: POP.
//   SEAT      sit on it (E). Sitting on something that flies, you fly with it: E sets off its thrusters (and
//             bombs...), WASD steers while it's flying, and the seat keeps it the right way up. Space: get up.
// A thing that's flying is a GROUP: its pieces, held rigidly in the shape they were built in (each step the
// pieces move freely, bump into things, then they're put back into that shape: "shape matching").
// Online: setting things off is sent to everyone ('trig', 'fuse', 'boom'), and whoever set a flying thing off
// (or is sitting on it) moves it, and sends where its pieces are (see net.js).
'use strict';
const THRUST = 150;      // (a thruster's push: lifts about 8 units of weight. A seat, a board and a thruster: about 6)
const THRUST_T = 6;      // (how long it burns for, each time it's set off)
const BOMB_R = 6.5;      // (how far a bomb's blast reaches)
const FUSE_T = 3;
const GROUPS = [];
const BAL_LIFT = 1.15 * 18;   // (a balloon's pull up: holds up its own weight, and 1 more: two lift a plank)
const BAL_UP = 2.6;          // (and it rises gently: never faster than this)
const FAN_REACH = 9, FAN_W = 1.5, FAN_BATT = 9;   // (how far a fan blows, how wide; how long it flies you)

// ---------------------------------------------------------------- how they look
function gadgetMesh(K) {
  const g = new THREE.Group(), add = (geo, color, x = 0, y = 0, z = 0, th = 0.025) => {
    const m = outline(new THREE.Mesh(geo, toonM({ color: col(color) })), th); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m;
  };
  if (K.gadget === 'bomb') {
    add(new THREE.SphereGeometry(0.27, 16, 12), 0x2a2a34);
    add(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 10), 0x6a6a74, 0, 0.27, 0);
    const fuse = add(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 5), 0xd8c08a, 0.03, 0.36, 0, 0.012); fuse.rotation.z = -0.4;
    add(new THREE.SphereGeometry(0.06, 8, 6), 0xe8e8ee, -0.1, 0.12, 0.2, 0.01);   // (a shine)
  } else if (K.gadget === 'thruster') {
    add(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 14), 0xd04a3a, 0, 0.08, 0);
    add(new THREE.CylinderGeometry(0.23, 0.23, 0.07, 14), 0xf2f2f2, 0, 0.2, 0);   // (a stripe)
    add(new THREE.ConeGeometry(0.12, 0.2, 14), 0xf2d23a, 0, 0.42, 0);            // (the arrow: it pushes this way)
    add(new THREE.CylinderGeometry(0.12, 0.21, 0.24, 14, 1, true), 0x5a5a64, 0, -0.29, 0);   // (the nozzle)
  } else if (K.gadget === 'seat') {
    add(new THREE.BoxGeometry(0.7, 0.2, 0.7), 0x3a7fd0, 0, -0.125, 0);
    add(new THREE.BoxGeometry(0.62, 0.06, 0.6), 0x5aa0ee, 0, 0.0, -0.02, 0.015);   // (the cushion)
    add(new THREE.BoxGeometry(0.7, 0.42, 0.1), 0x3a7fd0, 0, 0.0, 0.3);              // (the back)
  } else if (K.gadget === 'pulley') {
    const w = add(new THREE.CylinderGeometry(0.35, 0.35, 0.44, 18), 0x525a66); w.rotation.x = Math.PI / 2;
  } else if (K.gadget === 'lighter') {
    add(new THREE.BoxGeometry(0.6, 0.5, 0.15), 0x9a9ca2, 0, -0.15, 0);
    add(new THREE.BoxGeometry(0.6, 0.3, 0.15), 0xb0b2b8, 0, 0.255, 0, 0.02);
  } else if (K.gadget === 'fan') {
    // a cartoon desk fan: a round foot, a stalk, and its head (a motor at the back; a cage, with the blades
    // turning in it, at the front). It blows out of its front: +z, its az. (Its box: 0.72 x 0.9 x 0.5)
    add(new THREE.CylinderGeometry(0.19, 0.22, 0.07, 22), 0x2a6a9a, 0, -0.415, -0.05);                 // (the foot)
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12), 0xf2f2f2, 0.1, -0.37, 0.03, 0.01);         // (its switch)
    add(new THREE.CylinderGeometry(0.045, 0.05, 0.36, 12), 0xf2f2f2, 0, -0.22, -0.05);                 // (the stalk)
    const head = new THREE.Group(); head.position.set(0, 0.1, 0); g.add(head);
    const hadd = (geo, c, x, y, z, th = 0.02) => { const m = outline(new THREE.Mesh(geo, toonM({ color: col(c) })), th); m.position.set(x, y, z); m.castShadow = true; head.add(m); return m; };
    hadd(new THREE.SphereGeometry(0.13, 18, 12).scale(1, 1, 1.1), 0x3aa0d8, 0, 0, -0.16);             // (the motor)
    hadd(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10).rotateX(Math.PI / 2), 0xf2f2f2, 0, 0, -0.04, 0.01);
    for (const z of [0.0, 0.12]) hadd(new THREE.TorusGeometry(0.32, 0.02, 8, 32), 0x3aa0d8, 0, 0, z, 0.012);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 32, 1, true).rotateX(Math.PI / 2), toonM({ color: col(0xbfe2f6), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); band.position.z = 0.06; head.add(band);   // (the cage's side, see-through)   // (the cage's rims)
    for (let i = 0; i < 10; i++) {   // (its bars, from the rim in to the badge at the front)
      const a = i / 10 * Math.PI * 2, bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.33, 4), toonM({ color: col(0xe8f2fa) }));
      bar.position.set(Math.cos(a) * 0.165, Math.sin(a) * 0.165, 0.125); bar.rotation.z = a - Math.PI / 2; head.add(bar);
    }
    hadd(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16).rotateX(Math.PI / 2), 0xffd24a, 0, 0, 0.13, 0.01);   // (the badge, in the middle of the front)
    const blades = new THREE.Group(); blades.position.z = 0.05; head.add(blades);
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i * Math.PI * 2 / 3;
      const bl = outline(new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8).scale(1, 0.55, 0.12), toonM({ color: col(0xf2f2f2) })), 0.012);
      bl.position.x = 0.15; bl.rotation.x = 0.4; arm.add(bl); blades.add(arm);
    }
    blades.userData.ax = 'z'; g.userData.blades = blades;
  } else if (K.gadget === 'balloon') {
    const hue = [0xe84a6a, 0xf2c83a, 0x4ab0f0, 0x6ad04a, 0xb06af0][Math.floor(Math.random() * 5)];
    // (its box is small, at its knot: blown up, the balloon swells up out of the top of it. See blowUp)
    const ball = add(new THREE.SphereGeometry(0.38, 18, 14), hue, 0, 0, 0, 0.02);
    const shine = add(new THREE.SphereGeometry(0.07, 8, 6), 0xffffff, 0, 0, 0, 0);
    add(new THREE.ConeGeometry(0.06, 0.09, 8), hue, 0, -0.12, 0, 0.01);                         // (the knot)
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 4), 0xeeeeee, 0, -0.19, 0, 0);          // (a bit of string)
    g.userData.ball = ball; g.userData.shine = shine; balloonShape(g, 0);
  } else if (K.gadget === 'button') {
    add(new THREE.BoxGeometry(0.45, 0.1, 0.45), 0x5a5a64, 0, -0.05, 0);
    g.userData.cap = add(new THREE.CylinderGeometry(0.15, 0.16, 0.1, 16), 0xe03030, 0, 0.05, 0); g.userData.cap.userData.y0 = 0.05;
  }
  scene.add(g);
  return g;
}

// ---------------------------------------------------------------- what's joined to what
// everything joined to pr: welded to it (through other welded pieces), or flying with it
function joinedTo(pr) {
  if (pr.group) return pr.group.pieces.slice();
  if (!pr.nailed) return [pr];
  const seen = new Set([pr]), todo = [pr];
  while (todo.length) { const a = todo.pop(); for (const o of a.links || []) if (o.nailed && !seen.has(o)) { seen.add(o); todo.push(o); } }
  return [...seen];
}

// ---------------------------------------------------------------- flying things (groups)
const _gcm = V3(), _gaa = [V3(), V3(), V3()], _grr = [V3(), V3(), V3()], _gk = V3(), _gdq = new THREE.Quaternion(), _gyq = new THREE.Quaternion(), _gff = V3();
const AXES = [V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, 1)];
// make pieces into one rigid flying thing, in the shape they're in now
function formGroup(pieces, owner) {
  const G = { pieces: [], rest: [], q: new THREE.Quaternion(), steer: V3(), owner, calm: 0, pilot: false };
  for (const pr of pieces) {
    if (pr.group) leaveGroup(pr, true);
    if (pr.nailed) detach(pr);
    pr.group = G; G.pieces.push(pr);
  }
  reshape(G);
  GROUPS.push(G);
  for (const pr of G.pieces) { pr.sleep = false; pr.calm = 0; }
  collapse();   // (anything else that was only held up by them falls)
  return G;
}
// (the shape to keep: where every corner of every piece is now, from the middle)
function reshape(G) {
  let M = 0; _gcm.set(0, 0, 0);
  for (const pr of G.pieces) { for (const p of pr.pts) _gcm.addScaledVector(p, pr.mass / 8); M += pr.mass; }
  _gcm.divideScalar(M || 1);
  G.rest = []; G.q.identity(); G.mass = M;
  for (const pr of G.pieces) for (const p of pr.pts) G.rest.push(p.clone().sub(_gcm));
}
function leaveGroup(pr, quiet) {
  const G = pr.group; if (!G) return;
  pr.group = null; pr.thrust = 0;
  G.pieces.splice(G.pieces.indexOf(pr), 1);
  if (G.pieces.length < 2) { for (const o of G.pieces) o.group = null; G.pieces.length = 0; GROUPS.splice(GROUPS.indexOf(G), 1); return; }
  reshape(G);
}
// a piece welded on to something flying: it's part of it now
function joinGroup(pr, G, mine) {
  if (CARRY.pr === pr) CARRY.pr = null;
  for (const h of hands) if (h.pr === pr) h.pr = null;
  pr.held = false; pr.heldBy = null; pr.netT = 0; pr.debris = 0;
  pr.group = G; G.pieces.push(pr); reshape(G);
  for (const o of G.pieces) { o.sleep = false; o.calm = 0; }
  sfx('weld', pr.c);
  for (let i = 0; i < 6; i++) fxPart('ember', pr.c, { life: 0.3, vel: V3(rand(-1, 1), rand(0.5, 1.5), rand(-1, 1)).normalize().multiplyScalar(4), grav: 14, s0: 0.5, s1: 0.1, color: 0xfff0a0 });
  if (mine && NET.on) netSend({ t: 'nail', i: props.indexOf(pr), p: pr.pts.flatMap(q => [r3(q.x), r3(q.y), r3(q.z)]) });
}

// (each physics step, after the pieces have moved and bumped into things: back into shape)
function stepGroups() {
  for (const G of GROUPS) {
    if (G.pieces.some(pr => pr.netT > 0)) continue;   // (a friend's: moved by their messages)
    if (G.pieces.some(pr => !pr.sleep)) for (const pr of G.pieces) if (pr.sleep) { pr.sleep = false; pr.calm = 0; }
    if (G.pieces[0].sleep) continue;
    matchShape(G);
    // (held up by balloons, nothing firing: it rises gently, never shooting up)
    if (G.pieces.some(pr => pr.gadget === 'balloon' && pr.inflated) && !G.pieces.some(pr => pr.thrust > 0)) for (const pr of G.pieces) for (let i = 0; i < 8; i++) { const q = pr.prev[i], p = pr.pts[i]; if (p.y - q.y > BAL_UP * H) q.y = p.y - BAL_UP * H; }
    for (const pr of G.pieces) { for (let i = 0; i < 8; i++) collideWorld(pr.pts[i], pr.prev[i], 0.01, pr.bounce, pr.fric); boxFrame(pr); }
    // (all of it nearly still for a moment, and nothing firing: it settles, and sleeps)
    let v = 0;
    for (const pr of G.pieces) v = Math.max(v, propSpeed(pr));
    G.calm = v < 0.3 && !G.pieces.some(pr => pr.thrust > 0 || pr.held) ? G.calm + H : 0;
    if (G.calm > 0.6) for (const pr of G.pieces) { pr.sleep = true; pr.prev.forEach((q, i) => q.copy(pr.pts[i])); }
  }
}
// the best fit of the kept shape to where the corners have got to (how far it's moved, and how it's turned),
// and every corner put back exactly on it
function matchShape(G) {
  _gcm.set(0, 0, 0);
  for (const pr of G.pieces) for (const p of pr.pts) _gcm.addScaledVector(p, pr.mass / 8);
  _gcm.divideScalar(G.mass);
  for (const a of _gaa) a.set(0, 0, 0);
  let k = 0;
  for (const pr of G.pieces) {
    const m = pr.mass / 8;
    for (const p of pr.pts) {
      const r = G.rest[k++];
      _gk.subVectors(p, _gcm);
      _gaa[0].addScaledVector(_gk, r.x * m); _gaa[1].addScaledVector(_gk, r.y * m); _gaa[2].addScaledVector(_gk, r.z * m);
    }
  }
  // (the turn: found a little at a time, starting from last step's)
  for (let it = 0; it < 6; it++) {
    _gk.set(0, 0, 0); let dot = 0;
    for (let j = 0; j < 3; j++) { _grr[j].copy(AXES[j]).applyQuaternion(G.q); _gk.add(_gff.crossVectors(_grr[j], _gaa[j])); dot += _grr[j].dot(_gaa[j]); }
    _gk.divideScalar(Math.abs(dot) + 1e-9);
    const w = _gk.length();
    if (w < 1e-7) break;
    G.q.premultiply(_gdq.setFromAxisAngle(_gk.divideScalar(w), w)).normalize();
  }
  // (someone sitting on it: the seat's gyro keeps it the right way up, though it'll still turn round)
  if (G.pilot) {
    _gff.set(0, 0, 1).applyQuaternion(G.q); _gff.y = 0;
    if (_gff.lengthSq() < 1e-4) _gff.set(1, 0, 0).applyQuaternion(G.q);
    _gyq.setFromAxisAngle(_bup, Math.atan2(_gff.x, _gff.z));
    G.q.slerp(_gyq, 0.04);
  }
  k = 0;
  for (const pr of G.pieces) for (const p of pr.pts) p.copy(G.rest[k++]).applyQuaternion(G.q).add(_gcm);
}

// ---------------------------------------------------------------- setting things off
// a button pressed (or a seat's E): every bomb and thruster joined to it, or lying close by, goes. mine: you
// did it (tell everyone)
// (only: just this one, clicked on: see build.js. Not everything on the build with it)
function trigger(src, mine, only, said) {
  if (!src || src.gone) return;
  if (src.gadget === 'button') pressButton(src);
  const joined = only ? [src] : joinedTo(src), set = new Set(joined);
  if (!only) for (const pr of props) if (pr.scrap && pr.scrap.gadget && !pr.gone && !set.has(pr) && pr.c.distanceTo(src.c) < 2.5 && (pr.scrap.gadget === 'bomb' || pr.scrap.gadget === 'thruster' || pr.scrap.gadget === 'fan' || pr.scrap.gadget === 'balloon' || pr.scrap.gadget === 'box')) set.add(pr);
  // (balloon boxes: opened, letting their balloons out; or shut)
  for (const b of set) if (b.gadget === 'box' && !b.gone) b.open ? shutBox(b) : openBox(b);
  // (balloons: blown up, and if there's enough of them, the whole thing floats off)
  const bals = [...set].filter(pr => pr.gadget === 'balloon' && !pr.gone && !pr.inflated);
  if (bals.length) { for (const b of bals) blowUp(b); balloonsLift(bals[0]); }
  // (fans: switched on, or off)
  const fans = [...set].filter(pr => pr.scrap.gadget === 'fan' && !pr.gone);
  const rockets = [...set].filter(pr => pr.scrap.gadget === 'thruster' && !pr.gone);
  // (on, or off: whoever clicked decides, and tells everyone which. said: what they said)
  const fanOn = said && said.fan != null ? !!said.fan : !fans.some(f => f.on);
  const rkOn = said && said.rk != null ? !!said.rk : !rockets.some(pr => pr.thrust > 0);
  const lt = src.gadget === 'lighter' ? (said && said.lt != null ? said.lt : ((src.lt || 0) + 1) % 3) : undefined;
  if (mine && NET.on) netSend({ t: 'trig', i: props.indexOf(src), o: only ? 1 : undefined, fan: fans.length ? +fanOn : undefined, rk: rockets.length ? +rkOn : undefined, lt });
  if (lt != null) setLighter(src, lt);
  if (fans.length) { const on = fanOn; for (const f of fans) { f.on = on; if (f.batt == null) f.batt = FAN_BATT; } sfx('fan', src.c, on); }
  let bombs = 0;
  for (const pr of set) if (pr.scrap.gadget === 'bomb') lightFuse(pr, only ? 2.5 : 0.25 + 0.12 * bombs++, false);   // (clicked on: time to run)
  if (!rockets.length) return;
  // (already firing: that's them off. Otherwise: on)
  const on = rkOn;
  for (const r of rockets) {
    if (!on) { r.thrust = 0; continue; }
    // (welded to something: the whole thing, everything welded together with it, takes off)
    if (r.nailed) formGroup(joinedTo(r), mine ? ME.id : 'them');
    if (r.group && mine) r.group.owner = ME.id;
    r.thrust = r.group ? THRUST_T : 2.5; wake(r);   // (on its own it's a firework: a short, wild burst)
    if (r.group) for (const o of r.group.pieces) { o.sleep = false; o.calm = 0; }
    sfx('launch', r.c);
  }
}
function pressButton(pr) {
  pr.pressT = 0.4;
  sfx('click'); sfx('thing', 'ground', pr.c);
}
function lightFuse(pr, t, mine) {
  if (pr.gone || (pr.fuse > 0 && pr.fuse <= t)) return;
  pr.fuse = t; pr.fuse0 = Math.max(t, FUSE_T);   // (its fuse burns down from full: see updateFuseLook)
  if (mine && NET.on) netSend({ t: 'fuse', i: props.indexOf(pr), f: t });
  sfx('fuse', pr.c);
}

// ---------------------------------------------------------------- a bomb going off
const _xo = V3();
function explode(pr, at, mine) {
  if (pr.gone) return;
  at = (at || pr.c).clone();
  if (mine && NET.on) netSend({ t: 'boom', i: props.indexOf(pr), x: r3(at.x), y: r3(at.y), z: r3(at.z) });
  pr.fuse = 0;
  vanish(pr);
  const R = BOMB_R, s = 1.2;
  fxExplosion(at, s); zombieBlast(at, R);
  if (SNOW.on && at.y < terrainH(at.x, at.z) + SNOW.depth * 2 + 2) { stampSnow(at.x, at.z, R * 0.7, 1); fxDust(at, 2); }   // (a blast blows the snow away: see blizzard.js)
  if (waterH(at.x, at.z) > at.y - 0.5) fxSplash(at, 4);
  const d = hip().distanceTo(at);
  FX.shake = Math.max(FX.shake, clamp(1 - d / 35, 0, 1) * 0.9);
  sfx('boom', at, 1.5);
  // you: thrown a long way (something solid in between takes most of it)
  if (ME.alive && d < R) {
    const k = 1 - d / R, shield = firstInWay(at, hip()) ? 0.25 : 1;
    _xo.set(hip().x - at.x, 0, hip().z - at.z); if (_xo.lengthSq() < 1e-4) _xo.set(1, 0, 0); _xo.normalize();
    if (shield === 1) { P.seat = null; fling(_xo.multiplyScalar(11 + 24 * k).setY(9 + 16 * k), 30 * k); }   // (behind a wall: shaken, still standing)
    hurt((12 + 60 * k * k) * shield, 'a bomb');
  }
  // what's built: smashed; everything loose: thrown; other bombs: set off; wood: alight
  for (const o of props) {
    if (o.gone) continue;
    const od = o.c.distanceTo(at);
    if (od > R * 1.2) continue;
    _xo.set(o.c.x - at.x, 0, o.c.z - at.z).normalize();
    if ((o.nailed || o.group) && od < R * 0.6) batter(o, 40 + 180 * (1 - od / (R * 0.6)), _xo.clone().multiplyScalar(8).setY(6));
    const k = 1 - od / (R * 1.2), heavy = Math.sqrt(Math.max(1, o.mass / 2));
    if (!o.nailed) flingProp(o, _xo.clone().multiplyScalar((5 + 16 * k) / heavy).setY((6 + 12 * k) / heavy));
    if (o.scrap && o.scrap.gadget === 'bomb' && od < R * 0.55) lightFuse(o, 0.15 + Math.random() * 0.15, false);
    if (od < R * 0.3) ignite(o);
  }
}
// (gone: hidden away till next round, when it turns up again where it started: see freshScrap in build.js)
function vanish(pr) {
  if (pr.group) leaveGroup(pr, true);
  burnAway(pr);
}

// ---------------------------------------------------------------- every frame
function updateGadgets(dt) {
  updateBoxes(dt); updateLighters(dt); updatePulleys();
  for (const pr of props) {
    const G = pr.scrap && pr.scrap.gadget;
    if (!G || pr.gone) continue;
    if (G === 'bomb') {
      updateFuseLook(pr);
      if (pr.fuse > 0) {
        pr.fuse -= dt;
        if (Math.random() < dt * 30) fxPart('ember', fuseTip(pr, V3()), { life: 0.25, vel: V3(rand(-1, 1), rand(1, 2), rand(-1, 1)).multiplyScalar(1.5), grav: 6, s0: 0.4, s1: 0.1, color: 0xffe07a });
        if ((pr.tickT = (pr.tickT || 0) - dt) < 0) { pr.tickT = pr.fuse < 1 ? 0.15 : 0.4; if (hip().distanceTo(pr.c) < 25) sfx('tick'); }
        if (pr.fuse <= 0) { explode(pr, null, false); continue; }
      }
      // (thrown hard, and it hits something: BOOM. Whoever's moving it decides)
      if (!pr.sleep && !pr.held && !(pr.netT > 0)) {
        const v = propSpeed(pr);
        if ((pr.vWas || 0) > 9 && v < pr.vWas * 0.45) { explode(pr, null, true); continue; }
        pr.vWas = v;
      } else pr.vWas = 0;
    } else if (G === 'thruster' && pr.thrust > 0) {
      pr.thrust -= dt;
      if (pr.c.y < waterH(pr.c.x, pr.c.z)) pr.thrust = 0;   // (in the water: it goes out)
      const noz = pr.c.clone().addScaledVector(pr.ay, -(pr.h.y + 0.05));
      if (Math.random() < dt * 60) fxPart('fire', noz, { life: rand(0.15, 0.3), s0: rand(0.5, 0.8), s1: 0.15, fade: true, vel: pr.ay.clone().multiplyScalar(-rand(6, 10)), color: Math.random() < 0.5 ? 0xff8a1a : 0xffe03a });
      if (Math.random() < dt * 12) fxPart('puff', noz, { life: 0.7, s0: 0.5, s1: 1.2, vel: pr.ay.clone().multiplyScalar(-3), drag: 2, color: 0xdddddd });
      if ((pr.hissT = (pr.hissT || 0) - dt) < 0) { pr.hissT = 0.45; sfx('fuse', pr.c); }
      for (const o of props) if (woody(o) && !o.group && o.c.distanceTo(noz) < 0.7) ignite(o);   // (the flame sets things alight)
      if (ME.alive && hip().distanceTo(noz) < 0.9) hurt(20 * dt, 'a rocket');
    } else if (G === 'fan') {
      if (pr.batt == null) pr.batt = FAN_BATT;
      const flying = pr.on && pr === CARRY.pr;
      if (flying) { pr.batt -= dt; if (pr.batt <= 0) { pr.batt = 0; pr.on = false; sfx('fan', pr.c, false); } }
      else if (!pr.on || pr !== CARRY.pr) pr.batt = Math.min(FAN_BATT, pr.batt + dt * 0.8);
      const bl = pr.mesh.userData.blades; if (bl) { pr.spin = (pr.spin || 0) + ((pr.on ? 28 : 0) - (pr.spin || 0)) * Math.min(1, dt * 3); bl.rotation[bl.userData.ax || 'y'] += pr.spin * dt; }
      if (!pr.on) continue;
      if ((pr.hissT = (pr.hissT || 0) - dt) < 0) { pr.hissT = 0.5; if (hip().distanceTo(pr.c) < 20) sfx('whirr', pr.c); }
      // (wind streaks out of it)
      if (Math.random() < dt * 25) { const o = V3(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(0.25).applyQuaternion(pr.mesh.quaternion).addScaledVector(pr.ay, 0.15); fxPart('smoke', pr.c.clone().add(o).addScaledVector(pr.az, 0.3), { life: 0.45, s0: 0.12, s1: 0.35, vel: pr.az.clone().multiplyScalar(flying ? -10 : 12), drag: 1, spin: 0, color: 0xffffff, c1: 0xeaf6ff, fade: true }); }
      if (flying) continue;
      // (it blows loose things along its wind)
      for (const o of props) {
        if (o === pr || o.gone || o.held || o.nailed || o.group || o.mass > 3 || o.type !== 'box') continue;
        const k = fanWind(pr, o.c); if (!k) continue;
        if (o.sleep) wake(o);
        const dv = FAN_PUSH * k / Math.max(0.6, o.mass) * dt * H;
        for (let i = 0; i < 8; i++) o.prev[i].addScaledVector(pr.az, -dv);
      }
    } else if (G === 'balloon') {
      if (pr.blow != null && pr.blow < 1) { pr.blow = Math.min(1, pr.blow + dt * 1.8); balloonShape(pr.mesh, pr.blow); }   // (swelling up)
      if (pr.inflated && !pr.sleep && !pr.held && (pr.c.y > 60 || (!pr.group && pr.c.y > 30 && Math.random() < dt * 0.3))) popBalloon(pr, false);   // (drifted off up into the sky)
    } else if (G === 'button') {
      if (pr.pressT > 0) pr.pressT -= dt;
      const cap = pr.mesh.userData.cap; if (cap) cap.position.y = cap.userData.y0 - (pr.pressT > 0 ? 0.06 : 0);
    }
  }
  // whoever's flying it (set it off, or sitting on it) moves it, and tells everyone where it is
  for (const G of GROUPS) {
    G.pilot = !!(P.seat && P.seat.group === G);
    if (G.pilot) G.owner = ME.id;
    if (G.owner === ME.id && !G.pieces[0].sleep) for (const pr of G.pieces) { pr.mineT = 1.5; pr.netT = 0; }
    // (steering, sitting on it while it's flying)
    G.steer.set(0, 0, 0);
    if (G.pilot && G.pieces.some(pr => pr.thrust > 0)) {
      fwdOf(cam.yaw, _f); rightOf(cam.yaw, _r);
      if (held('forward')) G.steer.add(_f);
      if (held('back')) G.steer.sub(_f);
      if (held('right')) G.steer.add(_r);
      if (held('left')) G.steer.sub(_r);
      if (G.steer.lengthSq() > 0) G.steer.normalize().multiplyScalar(8);
    }
  }
}

// ---------------------------------------------------------------- sitting
// on a seat: you're carried along with it, sitting. Returns true while you're sitting (so you don't walk)
const _stp = V3(), _stl = V3();
function seatTop(pr, out) { const K = pr.scrap || {}; return out.copy(pr.c).addScaledVector(pr.ay, K.seatY != null ? K.seatY : 0.12).addScaledVector(pr.az, -(K.seatZ != null ? K.seatZ : 0.05)); }
function sitDown(pr) {
  if (CARRY.pr) dropCarry();
  releaseHands();
  P.seat = pr; P.seatAt = seatTop(pr, V3()); P.sitFresh = true;
  P.hint = '';
}
function standUp(jump) {
  const pr = P.seat; P.seat = null;
  if (!pr) return;
  propVel(pr, P.vel); P.onGround = false;
  if (jump) P.vel.y += 5;
  P.pos.copy(seatTop(pr, _stp)).addScaledVector(pr.az, -0.4);
}
// (the button on what you're sitting on that you can reach from the seat: the nearest)
function sitButton(pr) {
  if (!pr.group) return null;
  let best = null, bd = 3;
  for (const o of pr.group.pieces) if (o.gadget === 'button' && !o.gone) { const d = o.c.distanceTo(pr.c); if (d < bd) { bd = d; best = o; } }
  return best;
}
function sitting(dt) {
  const pr = P.seat;
  if (!pr || pr.gone || body.limp || !ME.alive) { P.seat = null; return false; }
  seatTop(pr, _stp);
  // (carry the body along with the seat: it's sitting on it)
  _stl.subVectors(_stp, P.seatAt); P.seatAt.copy(_stp);
  if (_stl.lengthSq() > 0) for (let i = 0; i < 13; i++) { body.pos[i].add(_stl); body.prev[i].add(_stl); }
  // (facing out of the front of the seat)
  P.yaw = Math.atan2(pr.az.x, pr.az.z);
  P.pos.copy(_stp); P.pos.y -= STAND[7].y * (body.size || 1); P.vel.set(0, 0, 0); P.onGround = true; P.swim = false; P.hang = false;
  for (const o of pr.group ? pr.group.pieces : [pr]) o.noBody = 0.2;   // (what you're sitting on doesn't knock you about)
  const flying = pr.group && pr.group.pieces.some(o => o.scrap.gadget === 'thruster');
  // (it goes off from a button welded on it, in reach of the seat: you press that. No button, no launch. The user's call)
  const btn = sitButton(pr);
  P.hint = (btn ? `${keyName(BINDS.build[0])}: press the button${flying ? ' (and again to stop)' : ''} · ` : (pr.group ? 'weld a button on in reach to set it off · ' : '')) + `${flying ? 'WASD: steer · ' : ''}${keyName(BINDS.jump[0])}: get up`;
  if (hit('jump')) { standUp(true); return false; }
  const fresh = P.sitFresh; P.sitFresh = false;
  if (hit('build') && !fresh && btn) trigger(btn, true);
  return true;
}
// sitting: legs out in front, knees bent over the edge
function seatPose(goal) {
  if (!P.seat) return;
  const B = body; fwdOf(P.yaw, _f);
  for (let i = 0; i < 2; i++) {
    goal[9 + i].copy(goal[7 + i]).addScaledVector(_f, B.len[14 + i * 2] * 0.95).y += 0.03 * S;
    goal[11 + i].copy(goal[9 + i]).addScaledVector(_f, 0.06 * S).y -= B.len[15 + i * 2] * 0.92;
  }
  for (let i = 0; i < 2; i++) goal[5 + i].copy(goal[7 + i]).addScaledVector(_f, 0.22 * S).y += 0.12 * S;   // (hands on your knees)
  B.boost[9] = B.boost[10] = B.boost[11] = B.boost[12] = 1.5;
}

// (from a friend online)
// ---------------------------------------------------------------- the lighter
// Shut; pull its lid open; light it (a flame on top); shut it again (out). Its flame sets wood and trees alight,
// so it's how you start a fire (and in a blizzard, the fire that keeps you alive). Knocked over, its flame goes
// out; and a gust in the open blows it out too (see blizzard.js).
const LIGHTER_DO = ['pull it open', 'light it', 'snap it shut'];
function setLighter(pr, s) {
  if ((pr.lt || 0) === s) return;
  pr.lt = s;
  if (s === 1) sfx('click');
  if (s === 2) { sfx('click'); sfx('fuse', pr.c); }
  if (s === 0) sfx('click');
}
// (the lid, by hand: reach for the top of the lighter and your hand takes hold of the lid's edge. It only
// opens if the lighter's held still: welded down, or a friend holding it (online). Loose, pulling the lid just
// drags the whole lighter along. Held still, the lid follows your hand round its hinge: pull it all the way
// open and it clicks open; push it back down and it snaps shut (and its flame goes out). Let go half way and it
// falls back to where it was)
const _lh = V3(), _lt2 = V3(), _ld = V3();
function lidHinge(pr, out) { const hi = pr.mesh.userData.hinge; return out.copy(pr.c).addScaledVector(pr.ax, hi.x).addScaledVector(pr.ay, hi.y); }
function lidTip(pr, out) {
  const tp = pr.mesh.userData.tip, a = pr.lidA || 0, c = Math.cos(a), s = Math.sin(a);
  return lidHinge(pr, out).addScaledVector(pr.ax, tp.x * c - tp.y * s).addScaledVector(pr.ay, tp.x * s + tp.y * c);
}
// held still: welded down, or someone else holding it (their computer moving it: see net.js)
const lighterSteady = pr => pr.nailed || (pr.netT > 0 && pr.lastBy && pr.lastBy !== playerBody);
function lidGrab(h, pr, hand) {
  if (pr.gone || !pr.mesh.userData.tip) return false;
  if (lidTip(pr, _lh).distanceTo(hand) > 0.95) return false;   // (not by the lid's edge: you pick it up instead)
  h.pr = pr; h.lid = true; h.l.set(0, 0, 0); wake(pr);
  return true;
}
function pullLid(h, pr, hand, gap) {
  if (gap > 1.3) { releaseHand(h); return; }
  if (!lighterSteady(pr)) {
    // (loose: you just drag it about by its lid)
    if (!pr.nailed) { lidTip(pr, _lt2); _ld.subVectors(hand, _lt2).multiplyScalar(0.3); if (_ld.length() > 0.05) _ld.setLength(0.05); for (const p of pr.pts) p.add(_ld); pr.sleep = false; }
    if (!P.hint) P.hint = 'it slides about: weld it down, or get a friend to hold it';
    return;
  }
  // (the angle round the hinge where your hand is, against where the lid's edge is when it's shut)
  lidHinge(pr, _lh); _lt2.subVectors(hand, _lh);
  const tp = pr.mesh.userData.tip, at = Math.atan2(_lt2.dot(pr.ay), _lt2.dot(pr.ax)), shut = Math.atan2(tp.y, tp.x);
  let a = at - shut; if (a < -Math.PI) a += Math.PI * 2;
  const was = pr.lidA || 0;
  pr.lidA = clamp(was + clamp(a - was, -0.12, 0.12), 0, 1.95);
  // (only your hand opens it: you swing the lid round its hinge yourself. The user's call)
  if (!pr.lt && pr.lidA > 1.25) { pr.lidA = 1.95; releaseHand(h); trigger(pr, true, true, { lt: 1 }); return; }   // (all the way open: it clicks open)
  if (pr.lt && pr.lidA < 0.25) { pr.lidA = 0; releaseHand(h); trigger(pr, true, true, { lt: 0 }); return; }      // (pushed shut: snap, and it's out)
  // (your hand stays on the lid's edge)
  lidTip(pr, _lt2); hand.lerp(_lt2, 0.25);
}
const _lf = V3();
const lighterFlame = pr => _lf.copy(pr.c).addScaledVector(pr.ay, pr.h.y + 0.07);
function updateLighters(dt) {
  for (const pr of props) {
    if (pr.gadget !== 'lighter' || pr.gone) continue;
    const lid = pr.mesh.userData.lid;
    const onLid = hands.some(h => h.lid && h.pr === pr);
    if (!onLid) pr.lidA = pr.lt ? 1.95 - (1.95 - (pr.lidA || 0)) * Math.exp(-14 * dt) : (pr.lidA || 0) * Math.exp(-14 * dt);   // (let go half way: it falls back)
    if (lid) lid.rotation.z = pr.lidA || 0;
    if (pr.lt !== 2) continue;
    if (pr.ay.y < -0.15 || pr.c.y < waterH(pr.c.x, pr.c.z)) { pr.lt = 1; fxPart('puff', lighterFlame(pr), { life: 0.5, s0: 0.15, s1: 0.4, vel: V3(0, 1, 0), color: 0xcccccc }); continue; }   // (upside down, or in water: out. Tipped right over on its side it stays lit, to reach wood with)
    const f = lighterFlame(pr);
    if (Math.random() < dt * 30) fxPart('fire', f.clone().add(V3(rand(-0.02, 0.02), 0.02, rand(-0.02, 0.02))), { life: rand(0.2, 0.35), s0: rand(0.4, 0.6), s1: 0.08, fade: true, vel: V3(0, rand(1.2, 2), 0), spin: 0, color: 0xffd040, c1: 0xff6a00 });
    if ((pr.lightT = (pr.lightT || 0) - dt) < 0) {   // (its flame lights wood and trees it touches)
      pr.lightT = 0.2;
      for (const o of props) if (woody(o) && !(o.fire > 0) && Math.abs(o.c.x - f.x) < o.rad + 1 && Math.abs(o.c.z - f.z) < o.rad + 1 && obbContact(o, f, 0.9) > 0) ignite(o);   // (a big flame: it reaches nearly a metre)
      for (const T of TREES) if (!T.fire && !T.burnt && Math.hypot(T.x - f.x, T.z - f.z) < (T.r || 1) * 0.8 + 0.6 && f.y > T.y0 - 1 && f.y < T.top) ignite(T);
    }
  }
}
function netTrig(m) { const pr = props[m.i]; if (pr) trigger(pr, false, !!m.o, m); }
function netFuse(m) { const pr = props[m.i]; if (pr) lightFuse(pr, m.f, false); }
function netBoom(m) { const pr = props[m.i]; if (pr) explode(pr, V3(m.x, m.y, m.z), false); }

// ---------------------------------------------------------------- fans and balloons
const FAN_PUSH = 34;
// how strongly a fan's wind blows at p (0: not in it). Its wind goes straight out of its top, along its ay
const _fw = V3();
function fanWind(pr, p) {
  _fw.subVectors(p, pr.c); const along = _fw.dot(pr.az);   // (out of its front)
  if (along < 0.1 || along > FAN_REACH) return 0;
  const side = _fw.addScaledVector(pr.az, -along).length();
  if (side > FAN_W) return 0;
  return (1 - along / FAN_REACH * 0.6) * (1 - side / FAN_W * 0.5);
}
// you: blown by a fan that's on; flown by one you're holding; held up by a balloon you're holding
const _fl = V3();
function gadgetLift(dt) {
  if (P.seat || !ME.alive || body.limp) return;
  const C = CARRY.pr;
  if (C && C.gadget === 'fan' && C.on && C.batt > 0) {
    // (flying: it takes you the way you're looking, up and down too. Gravity's off)
    _fl.subVectors(cam.look, camera.position).normalize();
    if (_fl.y > -0.2) _fl.y += 0.25;   // (a little lift, so looking straight ahead you hold your height)
    _fl.normalize().multiplyScalar(8.5);
    P.vel.y += G * dt; P.onGround = false;
    P.vel.lerp(_fl, 1 - Math.exp(-3 * dt));
    return;
  }
  if (C && C.gadget === 'balloon' && C.inflated) {
    // (floating: most of your weight held up, and you come down gently)
    if (!P.onGround) { P.vel.y += G * 0.72 * dt; if (P.vel.y < -3) P.vel.y += (-3 - P.vel.y) * Math.min(1, dt * 4); }
  }
  // (blown up off the ground by a fan's wind: hold yourself in it and you hover, or go up and up)
  for (const pr of props) {
    if (pr.gadget !== 'fan' || !pr.on || pr.gone || pr === C) continue;
    const k = fanWind(pr, hip()); if (!k) continue;
    if (pr.az.y > 0.4 && P.onGround) { P.onGround = false; P.vel.y = Math.max(P.vel.y, 3); }
    P.vel.addScaledVector(pr.az, FAN_PUSH * k * dt);
    if (P.vel.y > 11) P.vel.y = 11;
    P.airT = 0;   // (blown about, you don't count as falling)
  }
}
// a balloon's popped (mine: tell everyone)
function popBalloon(pr, mine) {
  if (pr.gone) return;
  const at = pr.c.clone(), col0 = pr.mesh.children[0] && pr.mesh.children[0].material ? pr.mesh.children[0].material.color.getHex() : 0xe84a6a;
  if (mine && NET.on) netSend({ t: 'pop', i: props.indexOf(pr) });
  vanish(pr);
  for (let i = 0; i < 10; i++) fxPart('chunk', at, { life: 0.5, vel: V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(3, 6)), grav: 6, s0: 0.25, s1: 0.1, color: col0 });
  sfx('pop', at);
}
// how blown up a balloon looks: 0, flat and limp, folded over its knot; 1, full, up above its knot
function balloonShape(g, k) {
  const b = g.userData.ball, sh = g.userData.shine; if (!b) return;
  const e = k < 1 ? k * k * (3 - 2 * k) : 1, u = S;
  b.scale.set(u * (0.32 + 0.68 * e), u * (0.2 + 0.95 * e), u * (0.32 + 0.68 * e));
  b.position.set(0, u * (-0.05 + 0.5 * e), 0); b.rotation.z = (1 - e) * 0.9;   // (flat: flopped over to one side)
  sh.visible = e > 0.6; sh.position.set(-0.13 * u, u * (0.5 * e + 0.15), 0.25 * u);
}
// a balloon blown up (on everyone's computer: it's set off like a thruster, by a button, see trigger)
function blowUp(pr) {
  pr.inflated = true; pr.blow = 0;
  if (pr.group) for (const o of pr.group.pieces) { o.sleep = false; o.calm = 0; }
  else if (!pr.nailed) wake(pr);   // (welded on: it stays put, unless there's enough of them to lift it all, see balloonsLift)
  sfx('inflate', pr.c);
}
// ---------------------------------------------------------------- the balloon box (the user's model)
// A box with a two-flap lid. Shut, any balloon let go on top of it (or lying against it) goes in, and stays in,
// blown up or not. Open it (click on it, or a button welded to the same build) and the flaps swing up and every
// balloon in it comes out blown up and floats off up into the sky. It shuts again by itself a few seconds
// later, ready to fill up again.
const _bxl = V3();
// a balloon over a shut box, close enough to drop in: which box (or null)
function boxUnder(bal) {
  for (const b of props) {
    if (b.gadget !== 'box' || b.gone || b.open || b.held) continue;
    if (b.c.distanceTo(bal.c) > b.rad + 1) continue;
    _bxl.subVectors(bal.c, b.c);
    const x = _bxl.dot(b.ax), y = _bxl.dot(b.ay), z = _bxl.dot(b.az);
    if (Math.abs(x) < b.h.x + 0.15 && Math.abs(z) < b.h.z + 0.15 && y > -b.h.y && y < b.h.y + 1.1) return b;
  }
  return null;
}
function storeBalloon(bal, box, mine, quiet) {
  if (bal.inBox || bal.gone) return;
  if (CARRY.pr === bal) dropCarry();
  bal.inBox = box; (box.inside = box.inside || []).push(bal);
  bal.mesh.visible = false; bal.held = false; bal.group && leaveGroup(bal, true);
  const c = bal.c.clone();
  for (let i = 0; i < 8; i++) { bal.pts[i].copy(bal.local[i]).add(c).setY(-300 + bal.local[i].y); bal.prev[i].copy(bal.pts[i]); }   // (out of the way: it's in the box)
  boxFrame(bal); bal.sleep = true;
  if (!quiet) sfx('pry', box.c);
  if (mine && NET.on) netSend({ t: 'store', i: props.indexOf(bal), b: props.indexOf(box) });
}
function openBox(b) {
  b.open = true; b.shutT = 3.5; wake(b);
  sfx('pry', b.c);
  const list = b.inside || []; b.inside = [];
  list.forEach((bal, k) => {
    bal.inBox = null; bal.mesh.visible = true;
    // (out of the top, spread across it, one after another)
    const o = V3(((k % 3) - 1) * b.h.x * 0.55, 0, (Math.floor(k / 3) % 3 - 1) * b.h.z * 0.55);
    const at = b.c.clone().addScaledVector(b.ax, o.x).addScaledVector(b.az, o.z).addScaledVector(b.ay, b.h.y + 0.35 + k * 0.05);
    placeBox(bal, at, new THREE.Quaternion()); bal.sleep = false; bal.calm = 0; bal.noBody = 0.5;
    if (!bal.inflated) blowUp(bal);
    flingProp(bal, b.ay.clone().multiplyScalar(2.5).add(V3(rand(-0.6, 0.6), 0, rand(-0.6, 0.6))));
  });
}
function shutBox(b) { b.open = false; b.shutT = 0; sfx('pry', b.c); }
function updateBoxes(dt) {
  for (const b of props) {
    if (b.gadget !== 'box' || b.gone) continue;
    // (the flaps: swinging up open, or down shut)
    b.lidK = (b.lidK || 0) + ((b.open ? 1 : 0) - (b.lidK || 0)) * Math.min(1, dt * 7);
    const fl = b.mesh.userData.flaps; if (fl) for (const f of fl) f.rotation.z = -f.userData.side * b.lidK * 2.0;
    if (b.open && (b.shutT -= dt) < 0) shutBox(b);
  }
  // (balloons let go on top of a shut box: in they go. Whoever's computer is moving the balloon decides)
  for (const bal of props) {
    if (bal.gadget !== 'balloon' || bal.gone || bal.inBox || bal.held || bal.nailed || bal.group || bal.netT > 0 || bal.sleep && !bal.inflated && Math.random() > 0.05) continue;
    const b = boxUnder(bal); if (b) storeBalloon(bal, b, true);
  }
}
function netStore(m) { const bal = props[m.i], b = props[m.b]; if (bal && b) storeBalloon(bal, b, false); }
function netPop(m) { const pr = props[m.i]; if (pr) popBalloon(pr, false); }
// welded: enough balloons on the thing, more lift than all its weight, and it floats off as one (not with
// the base on it, that's set in the ground)
function balloonsLift(pr) {
  const all = joinedTo(pr);
  if (!all.some(o => o.gadget === 'balloon' && o.inflated) || all.some(o => o.scrap && o.scrap.fixed)) return;
  let lift = 0, weight = 0;
  for (const o of all) { weight += o.mass * G; if (o.gadget === 'balloon' && o.inflated) lift += BAL_LIFT; }
  if (lift > weight * 1.05) { formGroup(all, NET.on ? 'them' : ME.id); sfx('launch', pr.c); }
}
