// ZOMBIES: they climb up out of the sea, all round the island, and run at whoever's nearest. They can't climb a
// plateau's cliff, but they climb what you build (the user's call): up a wall, onto a roof, up your tower,
// slowly, so the higher you are the longer it takes (time to knock them off). Not metal, though: too slippery. They bash at it as they go, and wood soon gives (metal
// holds far longer). They're not stupid: they spread out to come at you from all sides, go round what they're
// stuck on, and with no one left to chase they roam about. Up close they grab and bite.
// Each one's a real ragdoll, like you (the same body, in a sickly green): its muscles pull it along after its
// legs. Punch or kick one and it goes flying, limp, and gets back up a moment later; the third time it stays
// down. Blasts throw them about too. Knock one off the cliffs and it's gone.
// Online, the host runs them and tells everyone where all their body points are; each computer works out
// its own bites, and a punch from anyone else is sent to the host.
'use strict';
const ZOMBIE_POOL = [];     // (a ragdoll and its model for each: loaded once, at the start)
const ZOMBIE_MAX = 14;
function loadZombies() {
  for (let i = 0; i < ZOMBIE_MAX; i++) new THREE.GLTFLoader().load('models/ragdoll.glb', gltf => {
    const old = RIG;
    const rig = setupRig(gltf, 0x7fb24a);
    RIG = old;
    scene.remove(rig.root);
    ZOMBIE_POOL.push({ rig, B: makeBody(), goal: [], pos: V3(), yaw: 0, on: false });
  });
}

const ZOMBIES = [];   // (the ones out now)
const _zf = V3(), _zr = V3(), _zv = V3(), _zp = V3(), _zq = V3(), _zh = V3(), _zw = V3(), _zn = V3();
const Z_NAMES = ['climb', 'run', 'down', 'dead'];

// a new one, climbing up over the cliff's edge at (x, z)
function zombieUp(x, z, i) {
  const Zm = ZOMBIE_POOL.find(Zm => !Zm.on); if (!Zm) return null;
  Zm.on = true; Zm.i = i; Zm.state = 'climb'; Zm.t = 0; Zm.hp = 3; Zm.phase = Math.random() * 6; Zm.bashT = 0; Zm.biteT = 1;
  Zm.speed = rand(3.6, 4.4);
  Zm.pos.set(x, terrainH(x, z), z);
  islandOut(x, z, _zv); Zm.yaw = Math.atan2(_zv.x, _zv.z);   // (facing in)
  Zm.B.size = 1; Zm.B.R = RAG_R;
  withBody(Zm, () => initBody(Zm.pos.clone().setY(Zm.pos.y - 0.6 * S), Zm.yaw));
  Zm.B.ramp = 0.4;
  scene.add(Zm.rig.root);
  ZOMBIES.push(Zm);
  fxSplash(Zm.pos.clone(), 0.8);
  return Zm;
}
function zombieGone(Zm) {
  Zm.on = false; scene.remove(Zm.rig.root);
  const k = ZOMBIES.indexOf(Zm); if (k >= 0) ZOMBIES.splice(k, 1);
}
function zombiesAllGone() { while (ZOMBIES.length) zombieGone(ZOMBIES[0]); }

// (the host, each frame) where its legs take it: straight for the nearest one still in, round anything it can't
// climb. Its body (a ragdoll) is pulled along after that
function zombieThink(Zm, live, t, dt) {
  Zm.t += dt;
  const B = Zm.B, hm = hipMid(B.pos, _zh);
  // down (knocked flying, limp): lies there a moment, then gets back up where it landed. Unless it's had it
  if (Zm.state === 'down' || Zm.state === 'dead') {
    B.k = 0; B.damp = 0; B.lift = 0;
    if (hm.y < waterH(hm.x, hm.z) - 0.8 && islandD(hm.x, hm.z) > 0) { fxSplash(hm.clone().setY(waterH(hm.x, hm.z)), 1.5); zombieGone(Zm); return; }   // (in the sea: gone)
    if (Zm.state === 'dead') { if (Zm.t > 5) zombieGone(Zm); return; }
    const g = zombieFloor(hm.x, hm.z, hm.y);
    if (Zm.t > 1.6 && hm.y < g + 0.6 && islandD(hm.x, hm.z) < -0.5) {
      Zm.state = 'run'; Zm.t = 0; B.limp = false; B.ramp = 0;
      Zm.pos.set(hm.x, g, hm.z);
    }
    return;
  }
  if (Zm.state === 'climb' && Zm.t > 0.9) { Zm.state = 'run'; Zm.t = 0; }
  let mx = 0, mz = 0;
  if (Zm.state === 'run') {
    let best = null, bd = 1e9;
    for (const p of live) { const d = Math.hypot(p.pos.x - Zm.pos.x, p.pos.z - Zm.pos.z); if (d < bd) { bd = d; best = p; } }
    // (no one to chase: it roams, to somewhere new every few seconds)
    if (!best) {
      if (!Zm.roam || (Zm.roamT -= dt) < 0 || Math.hypot(Zm.roam.x - Zm.pos.x, Zm.roam.z - Zm.pos.z) < 1.5) {
        const [rx, rz] = spotWith(Math.random, 2); Zm.roam = V3(rx, 0, rz); Zm.roamT = rand(4, 8);
      }
      best = { pos: Zm.roam }; bd = Math.hypot(Zm.roam.x - Zm.pos.x, Zm.roam.z - Zm.pos.z);
    }
    if (best && bd > 0.5) {
      // (where it heads: a bit to one side of you while it's a way off, each its own side, so they come at you
      // from all round, not in a queue. And where you're going, not where you are)
      let tx = best.pos.x, tz = best.pos.z;
      if (best.me) { tx += P.vel.x * 0.35; tz += P.vel.z * 0.35; }
      if (bd > 3) { const side = (hash01(Zm.i * 7 + 3) - 0.5) * 2, k = Math.min(4, bd * 0.35) * side; tx += -(best.pos.z - Zm.pos.z) / bd * k; tz += (best.pos.x - Zm.pos.x) / bd * k; }
      _zv.set(tx - Zm.pos.x, 0, tz - Zm.pos.z).normalize();
      // (stuck against something it can't climb or get through: it goes round, one way or the other, for a bit)
      if (Zm.detourT > 0) { Zm.detourT -= dt; const a = Zm.detour * 1.2, c = Math.cos(a), s = Math.sin(a); _zv.set(_zv.x * c - _zv.z * s, 0, _zv.x * s + _zv.z * c); }
      const want = Math.atan2(-_zv.x, -_zv.z);
      let dy = want - Zm.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      Zm.yaw += clamp(dy, -5 * dt, 5 * dt);
      fwdOf(Zm.yaw, _zf);
      const sp = Zm.speed * (1 + 0.25 * ease(5, 45, t)) * Math.min(1, B.ramp * 1.3);   // (quicker as it goes on; wobbly just after getting up)
      mx = _zf.x * sp * dt; mz = _zf.z * sp * dt;
      Zm.phase += dt * (6 + sp * 1.4);
    }
  }
  const was = _zw.copy(Zm.pos);
  const y0 = Zm.pos.y, step = (nx, nz) => terrainH(nx, nz) - y0 <= 0.35 && islandD(nx, nz) < -0.6;   // (no cliffs, no steps, and it won't run off the edge)
  if (step(Zm.pos.x + mx, Zm.pos.z + mz)) { Zm.pos.x += mx; Zm.pos.z += mz; }
  else if (step(Zm.pos.x + mx, Zm.pos.z)) Zm.pos.x += mx;
  else if (step(Zm.pos.x, Zm.pos.z + mz)) Zm.pos.z += mz;
  outOfCliffs(Zm.pos, 0.3 * S);   // (not into a plateau's wall either: see world.js)
  // what's built, and the rocks: it can't go through them. Pushing at what's built, it bashes it
  let bashing = null, climb = null;
  for (const s of props) {
    if (s.gone || s.held || !(s.nailed || s.group || s.sleep)) continue;
    if (Math.abs(s.c.x - Zm.pos.x) > s.rad + 0.5 || Math.abs(s.c.z - Zm.pos.z) > s.rad + 0.5) continue;
    for (const hy of [0.45, 1.1]) {
      _zp.set(Zm.pos.x, Zm.pos.y + hy * S, Zm.pos.z);
      const d = obbContact(s, _zp, 0.3);
      if (d <= 0 || Math.abs(CN.y) > 0.8) continue;
      Zm.pos.addScaledVector(_zn.set(CN.x, 0, CN.z).normalize(), d);
      if (s.nailed || s.group) bashing = s;
      if (!s.group && Zm.state === 'run' && !(s.scrap && s.scrap.metal)) climb = s;   // (something it can get up: it climbs it. Not metal: too slippery)
    }
  }
  for (const s of solids) {
    if (Math.abs(s.c.x - Zm.pos.x) > s.rad + 0.5 || Math.abs(s.c.z - Zm.pos.z) > s.rad + 0.5) continue;
    _zp.set(Zm.pos.x, Zm.pos.y + 0.6 * S, Zm.pos.z);
    const d = obbContact(s, _zp, 0.3);
    if (d > 0 && Math.abs(CN.y) < 0.8) Zm.pos.addScaledVector(_zn.set(CN.x, 0, CN.z).normalize(), d);
  }
  Zm.bash = !!bashing;
  if (bashing && (Zm.bashT -= dt) < 0) { Zm.bashT = climb ? 1.2 : 0.7; batter(bashing, 14, null); sfx('thing', 'rock', bashing.c, false); }
  // up and down: climbing what it's up against (up to its top, then on over it), standing on top of what's
  // built, or falling off it
  const top = climb ? climb.c.y + halfUp(climb) : 0;
  Zm.climbing = !!climb && top > Zm.pos.y + 0.3;
  if (Zm.climbing) Zm.pos.y = Math.min(top + 0.05, Zm.pos.y + 0.85 * dt);
  else Zm.pos.y = Math.max(zombieFloor(Zm.pos.x, Zm.pos.z, Zm.pos.y), Zm.pos.y - 7 * dt);
  // (not getting anywhere, and not climbing: it'll try going round)
  Zm.stuckT = (mx || mz) && !Zm.climbing && Math.hypot(Zm.pos.x - was.x, Zm.pos.z - was.z) < Math.hypot(mx, mz) * 0.3 ? (Zm.stuckT || 0) + dt : 0;
  if (Zm.stuckT > 0.5 && !(Zm.detourT > 0)) { Zm.detour = Math.random() < 0.5 ? -1 : 1; Zm.detourT = rand(0.8, 1.6); Zm.stuckT = 0; }
  // (its body's been shoved well away from where its legs are going: it falls over)
  if (Math.hypot(hm.x - Zm.pos.x, hm.z - Zm.pos.z) > 0.8 * S && B.ramp > 0.9) zombieDown(Zm, null);
  zombieGoal(Zm, dt);
}

// the highest thing it can stand on at (x, z), no higher than a step up from y: the ground, or the top of
// something built (or lying there)
function zombieFloor(x, z, y) {
  let f = terrainH(x, z);
  for (const s of props) {
    if (s.gone || s.held || s.group || !(s.nailed || s.sleep)) continue;
    if (Math.abs(s.c.x - x) > s.rad + 0.3 || Math.abs(s.c.z - z) > s.rad + 0.3) continue;
    const top = s.c.y + halfUp(s);
    if (top <= f || top > y + 0.4) continue;
    _zp.set(x, top - 0.04, z);
    if (obbContact(s, _zp, 0.18) > 0) f = top;
  }
  return f;
}
// where its muscles pull its body to: running, bent forward, arms reaching out in front
function zombieGoal(Zm, dt) {
  const G0 = Zm.goal, B = Zm.B, base = _zp.copy(Zm.pos);
  if (Zm.state === 'climb') base.y -= 0.6 * S * (1 - ease(0, 0.8, Zm.t));
  standPose(G0, base, Zm.yaw);
  fwdOf(Zm.yaw, _zf); rightOf(Zm.yaw, _zr);
  const s = Math.sin(Zm.phase), c = Math.cos(Zm.phase), run = Zm.state === 'run' ? 1 : 0.3;
  for (let i = 0; i < 2; i++) {
    const sg = i ? -s : s, up = Math.max(0, i ? -c : c);
    G0[11 + i].addScaledVector(_zf, sg * 0.3 * S * run).y += up * 0.16 * S * run;
    G0[9 + i].addScaledVector(_zf, (sg * 0.15 + 0.08) * S * run).y += up * 0.1 * S * run;
  }
  // (bent forward into it, bobbing)
  const lean = 0.13 * S * run, bob = Math.abs(s) * 0.03 * S * run;
  for (const i of [0, 1, 2]) G0[i].addScaledVector(_zf, lean).y -= bob;
  for (const i of [7, 8]) G0[i].y -= bob;
  const flail = Zm.bash ? Math.sin(performance.now() * 0.014) * 0.15 * S : 0;
  for (let i = 0; i < 2; i++) {
    const sh = G0[1 + i], side = i ? 1 : -1, wob = Math.sin(Zm.phase * 0.5 + i * 2) * 0.05 * S;
    if (Zm.state === 'climb' || Zm.climbing) {
      G0[3 + i].copy(sh).addScaledVector(_zr, side * 0.08 * S).y += 0.26 * S;
      G0[5 + i].copy(sh).addScaledVector(_zr, side * 0.1 * S).addScaledVector(_zf, 0.15 * S).y += 0.5 * S;
    } else {
      G0[3 + i].copy(sh).addScaledVector(_zf, 0.26 * S).addScaledVector(_zr, side * 0.03 * S).y += wob;
      G0[5 + i].copy(sh).addScaledVector(_zf, 0.52 * S + (i ? flail : -flail)).addScaledVector(_zr, side * 0.05 * S).y += 0.03 * S + wob;
    }
  }
  G0[0].addScaledVector(_zr, Math.sin(Zm.phase * 0.5) * 0.05 * S);
  withBody(Zm, () => setTargets(G0, dt));
  B.ramp = Math.min(1, B.ramp + dt / 0.8);
  const r = B.ramp * B.ramp;
  B.k = ACTIVE_K * r; B.damp = ACTIVE_DAMP * r; B.lift = r;
}

// knocked over: limp, sent flying at v (or just falling, v null). A hit too many and it doesn't get up
function zombieDown(Zm, v) {
  withBody(Zm, () => goLimp(v || undefined));
  Zm.B.k = 0; Zm.B.damp = 0; Zm.B.lift = 0;
  Zm.state = Zm.hp <= 0 ? 'dead' : 'down'; Zm.t = 0;
}
function zombieKnock(Zm, dx, dz, power = 1) {
  const l = Math.hypot(dx, dz) || 1;
  Zm.hp--;
  zombieDown(Zm, V3(dx / l * 9 * power, 5 * power, dz / l * 9 * power));
}
// (the host) a blast near them: they go flying
function zombieBlast(at, R) {
  if (!isHost()) return;
  for (const Zm of ZOMBIES) {
    const hm = hipMid(Zm.B.pos, _zh), d = hm.distanceTo(at);
    if (d > R || Zm.state === 'dead') continue;
    const k = 1 - d / R;
    Zm.hp -= k > 0.5 ? 3 : 1;
    zombieDown(Zm, V3(hm.x - at.x, 0, hm.z - at.z).normalize().multiplyScalar(10 + 20 * k).setY(8 + 14 * k));
  }
}

// (each physics step) their bodies: moved by their muscles and the world, bumping into you and each other
function stepZombies() {
  if (!ZOMBIES.length) return;
  if (isHost()) for (const Zm of ZOMBIES) withBody(Zm, () => stepBody(0, 0));
  for (let a = 0; a < ZOMBIES.length; a++) {
    if (ME.alive) bodiesBump(playerBody, ZOMBIES[a].B);
    for (let b = a + 1; b < ZOMBIES.length; b++) bodiesBump(ZOMBIES[a].B, ZOMBIES[b].B);
  }
}
// (each frame) their models, posed from their bodies
function drawZombies() {
  if (!ZOMBIES.length) return;
  const old = RIG;
  try { for (const Zm of ZOMBIES) { RIG = Zm.rig; poseRig(Zm.B.pos); } } finally { RIG = old; }
}

// (each frame, every computer) does one get you? Up close and not too far below you, it grabs and bites
function zombieBites(dt) {
  if (!ME.alive || ROUND.phase !== 'disaster') return;
  const hp = hip();
  for (const Zm of ZOMBIES) {
    if (Zm.state !== 'run') continue;
    Zm.biteT -= dt;
    const head = Zm.B.pos[0], d = Math.hypot(hp.x - head.x, hp.z - head.z), up = hp.y - Zm.pos.y;
    if (d > 0.9 || up < -0.4 || up > 1.7 * S || Zm.biteT > 0) continue;
    Zm.biteT = 1.1;
    hurt(9, 'the zombies');
    fxWord('CHOMP!', hp, 'ouch', 1);
    sfx('hit', 'mid', hp);
    _zv.set(hp.x - Zm.pos.x, 0, hp.z - Zm.pos.z).normalize();
    if (Math.random() < 0.3 && !P.seat) fling(_zv.multiplyScalar(5).setY(3), 6);   // (sometimes it knocks you down)
    else { P.vel.x += _zv.x * 3; P.vel.z += _zv.z * 3; }
  }
}

// (from your punch or kick: player.js) did it land on a zombie? dir: which way
function zombieHit(p, r, dir) {
  for (const Zm of ZOMBIES) {
    if (Zm.state === 'dead') continue;
    const P0 = Zm.B.pos;
    if (Math.abs(p.x - P0[7].x) > 1.5 || Math.abs(p.z - P0[7].z) > 1.5) continue;
    let hit = false;
    for (let i = 0; i < 13; i++) if (P0[i].distanceTo(p) < r + Zm.B.R[i]) { hit = true; break; }
    if (!hit) continue;
    fxHit(Zm.B, p, 16, true);   // (POW! and stars, like hitting anyone)
    if (isHost()) zombieKnock(Zm, dir.x, dir.z);
    else netSend({ t: 'zpunch', i: Zm.i, x: r3(dir.x), z: r3(dir.z) });
    return true;
  }
  return false;
}

// online: the host tells everyone where they all are, every body point (ten times a second); and hears about
// punches from everyone else
function zombieSend() {
  netSend({ t: 'zom', z: ZOMBIES.map(Zm => [Zm.i, Z_NAMES.indexOf(Zm.state), r3(Zm.pos.y), Zm.B.pos.flatMap(q => [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, Math.round(q.z * 100) / 100])]) });
}
function netZombies(m) {
  if (isHost()) return;
  const seen = new Set();
  for (const [i, st, y, pts] of m.z) {
    seen.add(i);
    let Zm = ZOMBIES.find(Zm => Zm.i === i);
    if (!Zm) { Zm = zombieUp(pts[21], pts[23], i); if (!Zm) continue; for (let k = 0; k < 13; k++) Zm.B.pos[k].set(pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]); }
    Zm.state = Z_NAMES[st]; Zm.pos.y = y;
    Zm.want = pts;
  }
  for (const Zm of ZOMBIES.slice()) if (!seen.has(Zm.i)) zombieGone(Zm);
}
function netZombiePunch(m) {
  if (!isHost()) return;
  const Zm = ZOMBIES.find(Zm => Zm.i === m.i);
  if (Zm && Zm.state !== 'dead') zombieKnock(Zm, m.x, m.z);
}

DISASTERS.zombies = {
  name: 'ZOMBIES', dur: 50,
  prep: 'They climb up out of the sea and run at you. They can\'t climb: get up high, or wall yourself in. They bash through wood (metal holds), and you can punch them off the cliffs.',
  make(r) {
    let nextT = 1.5, made = 0, sendT = 0;
    return {
      update(t, dt) {
        const live = alivePlayers();
        if (isHost()) {
          // more and more of them, from round the edge, a good way off from whoever they're after
          if (t > nextT && t < 44 && ZOMBIES.length < ZOMBIE_POOL.length && ISLE.edge.length) {
            nextT = t + Math.max(0.9, 3.2 - t * 0.06);
            const p = live.length ? live[Math.floor(Math.random() * live.length)].pos : V3(ISLE_MID.x, 0, ISLE_MID.z);
            let pick = null;
            for (let k = 0; k < 12; k++) {
              const e = ISLE.edge[Math.floor(Math.random() * ISLE.edge.length)], d = Math.hypot(e[0] - p.x, e[1] - p.z);
              if (d > 16 && (!pick || d < pick.d)) pick = { e, d };
            }
            if (pick) { islandOut(pick.e[0], pick.e[1], _zv); zombieUp(pick.e[0] - _zv.x * 1.2, pick.e[1] - _zv.z * 1.2, made++); }
          }
          // (at the very end, they all drop down dead)
          for (const Zm of ZOMBIES.slice()) { if (t > 47 && Zm.state !== 'dead') { Zm.hp = 0; zombieDown(Zm, null); } zombieThink(Zm, live, t, dt); }
          if (NET.on && (sendT -= dt) < 0) { sendT = 0.1; zombieSend(); }
        } else {
          // (someone else's: their body points, from the host, smoothed)
          for (const Zm of ZOMBIES) if (Zm.want) for (let k = 0; k < 13; k++) { Zm.B.pos[k].lerp(_zq.set(Zm.want[k * 3], Zm.want[k * 3 + 1], Zm.want[k * 3 + 2]), 1 - Math.exp(-14 * dt)); Zm.B.prev[k].copy(Zm.B.pos[k]); }
          for (const Zm of ZOMBIES) Zm.pos.set(Zm.B.pos[7].x, Zm.pos.y, Zm.B.pos[7].z);
        }
        zombieBites(dt);
        if (Math.random() < dt * 0.6 && ZOMBIES.length) sfx('roar', ZOMBIES[Math.floor(Math.random() * ZOMBIES.length)].pos, 0.25);   // (groaning)
      },
      end() { zombiesAllGone(); },
    };
  },
};
