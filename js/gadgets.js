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
  sfx('thing', 'tree', pr.c);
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
function trigger(src, mine) {
  if (!src || src.gone) return;
  if (mine && NET.on) netSend({ t: 'trig', i: props.indexOf(src) });
  if (src.gadget === 'button') pressButton(src);
  const joined = joinedTo(src), set = new Set(joined);
  for (const pr of props) if (pr.scrap && pr.scrap.gadget && !pr.gone && !set.has(pr) && pr.c.distanceTo(src.c) < 2.5 && (pr.scrap.gadget === 'bomb' || pr.scrap.gadget === 'thruster')) set.add(pr);
  let bombs = 0;
  for (const pr of set) if (pr.scrap.gadget === 'bomb') lightFuse(pr, 0.25 + 0.12 * bombs++, false);
  const rockets = [...set].filter(pr => pr.scrap.gadget === 'thruster' && !pr.gone);
  if (!rockets.length) return;
  // (already firing: that's them off. Otherwise: on)
  const on = !rockets.some(pr => pr.thrust > 0);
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
  pr.fuse = t;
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
  for (const pr of props) {
    const G = pr.scrap && pr.scrap.gadget;
    if (!G || pr.gone) continue;
    if (G === 'bomb') {
      if (pr.fuse > 0) {
        pr.fuse -= dt;
        if (Math.random() < dt * 30) fxPart('ember', pr.c.clone().addScaledVector(pr.ay, pr.h.y + 0.08), { life: 0.25, vel: V3(rand(-1, 1), rand(1, 2), rand(-1, 1)).multiplyScalar(1.5), grav: 6, s0: 0.4, s1: 0.1, color: 0xffe07a });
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
  P.hint = `${keyName(BINDS.build[0])}: ${flying ? 'fire! (and again to stop)' : 'set it off'} · ${flying ? 'WASD: steer · ' : ''}${keyName(BINDS.jump[0])}: get up`;
  if (hit('jump')) { standUp(true); return false; }
  const fresh = P.sitFresh; P.sitFresh = false;
  if (hit('build') && !fresh) trigger(pr, true);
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
function netTrig(m) { const pr = props[m.i]; if (pr) trigger(pr, false); }
function netFuse(m) { const pr = props[m.i]; if (pr) lightFuse(pr, m.f, false); }
function netBoom(m) { const pr = props[m.i]; if (pr) explode(pr, V3(m.x, m.y, m.z), false); }
