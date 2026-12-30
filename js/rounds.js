// Rounds, your health, and dying.
// The game goes round and round:
//   CALM      a breather (everyone's back, alive, full health). Wander about, punch your friends.
//   DISASTER  something terrible happens to the island (see disasters.js): a tsunami, meteors, a tornado...
//             Survive to the end of it and you score a point. From round 5 on, sometimes two happen at once.
//   END       who made it. Then CALM again, and everyone's back.
// Disasters hurt your HEALTH: meteors, lightning, flying debris, and crashing down hard (a ragdoll that's
// sent flying lands hard). Lose it all, or get carried too far out to sea, and you're out until the next
// round: you watch everyone else. Punches don't hurt your health (they add to your damage %, so you fly
// further: see fighters.js), so you can't punch anyone out yourself. But you can knock them into the path of a
// meteor...
// Online, the host runs the clock and picks the disasters (and tells everyone a "seed": a number that every
// computer uses to work out exactly the same meteors, the same lightning, the same tornado). Each computer
// works out what happens to its own player, and says if they've died. Playing on your own, you're the host.
'use strict';
const ME = { id: 'H', hp: 100, alive: true, score: 0, cause: '', deadT: 0, hurtT: 0, lastVy: 0 };
const ROUND = { n: 0, phase: 'calm',   // (no lobby for now: straight onto the island. The user's call. 'lobby' starts you in it: see lobby.js)
   start: performance.now(), kinds: [], next: [], seed: 1, D: [], ended: false };
const PHASE_T = { calm: 120, first: 180, end: 6 };   // (seconds: 3 minutes to build before the first disaster, 2 between the rest)
const calmLength = () => ROUND.n === 0 ? PHASE_T.first : PHASE_T.calm;
const roundT = () => (performance.now() - ROUND.start) / 1000;   // (seconds into this phase)

// ---------------------------------------------------------------- the host runs the clock
// (playing on your own, or hosting online)
const isHost = () => !NET.on || NET.host;
function hostRound() {
  if (!isHost() || !ready) return;
  const t = roundT();
  // (in the bunker: once everyone's pressed the big red button (or V), out you all go onto the island)
  if (ROUND.phase === 'lobby') {
    if (everyone().every(p => p.me ? ME.ready : p.ref.ready)) setPhase(0, 'calm', [], (trueRandom() * 2 ** 31) | 0, 0);
    if (NET.on && (hostRound.t = (hostRound.t || 0) - 1 / 60) < 0) { hostRound.t = 2; sendRound(); }
    return;
  }
  // (in the calm, everyone's told what's coming next, so they can get ready for it)
  if (ROUND.phase === 'calm' && !ROUND.next.length) { ROUND.next = pickDisasters(ROUND.n + 1, ROUND.kinds); if (NET.on) sendRound(); }
  if (ROUND.phase === 'calm' && t > calmLength()) {
    // on to the disaster everyone's been told about (not the same as last time; from round 5, sometimes two)
    const kinds = ROUND.next.length ? ROUND.next : pickDisasters(ROUND.n + 1, ROUND.kinds);
    setPhase(ROUND.n + 1, 'disaster', kinds, (trueRandom() * 2 ** 31) | 0, 0);
  } else if (ROUND.phase === 'disaster' && t > roundLength(ROUND.kinds)) {
    // the end: everyone still alive scores a point
    // (straight onto the real scores: everyone() only hands out copies)
    if (ME.alive) ME.score++;
    if (NET.on) for (const [, p] of NET.peers) if (p.alive !== false) p.score = (p.score || 0) + 1;
    if (NET.on) netSend({ t: 'board', b: everyone().map(p => [p.id, p.score]) });
    setPhase(ROUND.n, 'end', ROUND.kinds, ROUND.seed, 0);
  } else if (ROUND.phase === 'end' && t > PHASE_T.end) {
    setPhase(ROUND.n, 'calm', [], ROUND.seed, 0);
  }
  // (everyone's said they're ready: the disaster comes early, in 5 seconds)
  if (ROUND.phase === 'calm' && calmLength() - t > 5.5 && everyone().every(p => p.me ? ME.ready : p.ref.ready)) {
    ROUND.start = performance.now() - (calmLength() - 5) * 1000;
    banner('EVERYONE\'S READY!', 'good');
    if (NET.on) sendRound();
  }
  // (and every couple of seconds, the clock again: for anyone who's just joined, or whose clock has drifted)
  if (NET.on && (hostRound.t = (hostRound.t || 0) - 1 / 60) < 0) { hostRound.t = 2; sendRound(); }
}
function sendRound() { netSend({ t: 'round', n: ROUND.n, ph: ROUND.phase, k: ROUND.kinds, s: ROUND.seed, el: roundT(), x: ROUND.next }); }
function pickDisasters(n, last) {
  const all = Object.keys(DISASTERS);
  // (a rare one, like the nuke, only comes up now and then, and not in the first couple of rounds)
  const r = trueRandom, ok = k => !last.includes(k) && (!DISASTERS[k].rare || (n >= 2 && r() < DISASTERS[k].rare));
  const one = () => { let k, tries = 0; do k = all[Math.floor(r() * all.length)]; while (!ok(k) && ++tries < 50); return k; };
  const a = one();
  if (n >= 5 && r() < 0.45) {
    const pals = DISASTER_PAIRS[a] || [];
    if (pals.length) return [a, pals[Math.floor(r() * pals.length)]];
  }
  return [a];
}
const roundLength = kinds => Math.max(...kinds.map(k => DISASTERS[k].dur));

// a new phase (on the host; and on everyone else, when the host says so). el: how far into it we are already
function setPhase(n, phase, kinds, seed, el, next) {
  const fresh = n !== ROUND.n || phase !== ROUND.phase;
  ROUND.start = performance.now() - el * 1000;
  if (next && next.length && next.join() !== ROUND.next.join()) { ROUND.next = next; if (!fresh && phase === 'calm') nextBanner(); }
  if (!fresh) return;   // (just the clock, again)
  ME.ready = false; for (const [, p] of NET.peers) p.ready = false;   // (a new phase: no one's ready yet)
  const was = ROUND.phase;
  ROUND.n = n; ROUND.phase = phase; ROUND.kinds = kinds; ROUND.seed = seed;
  if (isHost() && NET.on) sendRound();
  endDisasters();
  if (phase === 'lobby') { comeBack(); respawn(); }   // (in the bunker: see lobby.js)
  else if (phase === 'calm') {
    comeBack(); freshScrap();
    if (was === 'lobby') { respawn(); slashBanner('TO THE ISLAND!', 'BUILD A SHELTER', 'win', 2); }   // (out of the bunker, onto the island)
    if (isHost()) ROUND.next = pickDisasters(n + 1, kinds);
    else if (!(next && next.length)) ROUND.next = [];
    if (isHost() && NET.on) sendRound();
    nextBanner();
  } else if (phase === 'disaster') {
    ROUND.next = [];
    // (joined in the middle of one: you watch this one, and you're in from the next)
    if (el > 3 && !ROUND.seen) { die('late', true); }
    ROUND.D = kinds.map((k, i) => startDisaster(k, seed + i * 7919, el));
    const names = kinds.map(k => DISASTERS[k].name);
    slashBanner(names.join(' + ') + '!', kinds.length > 1 ? 'TWO AT ONCE!' : 'SURVIVE!', 'lose', 2.2);
    sfx('alarm');
  } else if (phase === 'end') {
    const alive = everyone().filter(p => p.alive);
    slashBanner(ME.alive ? 'YOU SURVIVED!' : 'ROUND OVER', alive.length ? alive.map(p => p.name).slice(0, 4).join(', ') + (alive.length > 4 ? '…' : '') + (alive.length === 1 ? ' made it!' : ' made it!') : 'Nobody made it!', ME.alive ? 'win' : 'round', 3.4);
  }
  ROUND.seen = true;
}

// ---------------------------------------------------------------- READY? While you're building, say you're
// ready (V, or the button): once everyone has, the disaster comes early. Say it again to take it back
function toggleReady() {
  if ((ROUND.phase !== 'calm' && ROUND.phase !== 'lobby') || !started) return;
  ME.ready = !ME.ready; sfx('click');
  if (NET.on) netSend({ t: 'ready', on: ME.ready ? 1 : 0 });
}
addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && playing) toggleReady(); });
document.getElementById('readyBtn').addEventListener('click', e => { e.stopPropagation(); toggleReady(); });
// ---------------------------------------------------------------- everyone in the game (for the scoreboard)
// (you, and everyone else online: see net.js)
function everyone() {
  const list = [{ id: ME.id, name: myName(), color: myColor(), score: ME.score, alive: ME.alive, me: true, ready: ME.ready }];
  if (NET.on) for (const [id, p] of NET.peers) list.push({ id, name: p.name || 'PLAYER', color: p.color, score: p.score || 0, alive: p.alive !== false, ref: p, ready: !!p.ready });
  return list;
}
// (the host keeps the scores, and tells everyone)
function boardChanged() {
  for (const p of everyone()) { if (p.me) ME.score = p.score; else p.ref.score = p.score; }
  if (isHost() && NET.on) netSend({ t: 'board', b: everyone().map(p => [p.id, p.score]) });
}

// ---------------------------------------------------------------- your health
// (cause: what did it, for the message if it's the end of you)
function hurt(hp, cause) {
  if (!ME.alive || ROUND.phase !== 'disaster' || hp <= 0) return;
  ME.hp -= hp; ME.hurtT = 0.5;
  if (hp >= 8) bump($('hpWrap'), 'shake');
  if (ME.hp <= 0) { ME.hp = 0; die(cause); }
}
// crashing down hard on your feet (from player.js: how fast you were falling)
function landHurt(impact) { if (impact > 14) hurt((impact - 14) * 5, 'a hard landing'); }
// (each frame) a ragdoll that's been sent flying, crashing into the ground. (Into water's fine: it's soft.)
function crashes() {
  if (!body.limp || !ME.alive) { ME.lastVy = 0; return; }
  const p = body.pos[7], vy = (p.y - body.prev[7].y) / H;
  if (ME.lastVy < -12 && vy > ME.lastVy * 0.3 && p.y > waterH(p.x, p.z) + 0.2) hurt((-ME.lastVy - 12) * 4.5, 'a hard landing');
  ME.lastVy = vy;
}

// out: you go floppy, then vanish in a puff, and watch the rest. (quiet: you've only just joined)
function die(cause, quiet) {
  if (!ME.alive) return;
  ME.alive = false; ME.cause = cause; ME.deadT = 0; ME.hp = 0;
  releaseHands(); goLimp();
  SPEC.fresh = true; if (BUILD.ghost) BUILD.ghost.visible = false;
  if (!quiet) {
    banner('YOU\'RE OUT!', 'bad');
    sfx('dead');
    faceFlash(playerBody, 'hurt', 3);
  }
  netSend({ t: 'dead', c: cause });
}
// (CALM: everyone's back)
function comeBack() {
  const wasOut = !ME.alive;   // (made it through: you stay right where you are. Only the ones who were out start over)
  ME.alive = true; ME.hp = 100; ME.cause = ''; P.dmg = 0; ME.underT = 0;
  playerRig.root.visible = true;
  if (wasOut) respawn();
  for (const [, p] of NET.peers) p.alive = true;
}

// ---------------------------------------------------------------- every frame
function updateRound(dt) {
  hostRound();
  const t = roundT();
  for (const D of ROUND.D) D.update(t, dt);
  ME.hurtT -= dt;
  if (ME.alive) {
    crashes();
    // into the sea, off the island (over the cliffs, or swept off by a wave): the sea's deadly. (In the calm,
    // you're just put back)
    const hp = body.pos[7];
    if (islandD(hp.x, hp.z) > 0.2 && hp.y < waterH(hp.x, hp.z) + 0.1) {
      fxSplash(hp.clone().setY(waterH(hp.x, hp.z)), 3); sfx('slam', hp, 1);
      if (ROUND.phase === 'calm') { respawn(); banner('SPLASH! THE SEA\'S DEADLY: CAREFUL!', 'bad'); }
      else die('the sea');
    }
    // (and under the water too long, you drown)
    const head = body.pos[0];
    ME.underT = head.y < waterH(head.x, head.z) - 0.05 ? (ME.underT || 0) + dt : Math.max(0, (ME.underT || 0) - dt * 2);
    if (ME.underT > 6) die('drowned');
    else if (ME.underT > 3 && !(updateRound.warnT > 0)) { banner('YOU\'RE DROWNING! GET UP!', 'bad'); updateRound.warnT = 2; }
    updateRound.warnT -= dt;
  } else {
    // (gone: a moment floppy, then a puff of smoke, and you're watching)
    ME.deadT += dt;
    if (ME.deadT > 1.6 && playerRig.root.visible) { playerRig.root.visible = false; fxDust(body.pos[7], 1.5); }
  }
}
const _rv3 = V3();

// the next disaster, and how to get ready for it
function nextBanner() {
  if (!ROUND.next.length) return;
  slashBanner('NEXT: ' + ROUND.next.map(k => DISASTERS[k].name).join(' + '), '', 'round', 4);   // (just its name: what it does, you find out. The user's call)
}

// ---------------------------------------------------------------- watching, once you're out
// A free camera: look with the mouse, fly with WASD (Space up, C or Ctrl down, Shift faster).
const SPEC = { pos: V3(), yaw: 0, pitch: 0, fresh: true };
const _sf = V3(), _sr = V3();
function spectateCamera(dt) {
  if (SPEC.fresh) { SPEC.fresh = false; SPEC.pos.copy(camera.position); SPEC.yaw = cam.yaw; SPEC.pitch = -cam.pitch; }
  SPEC.yaw -= mouse.dx * 0.0025; SPEC.pitch = clamp(SPEC.pitch - mouse.dy * 0.0025, -1.5, 1.5);
  const cp = Math.cos(SPEC.pitch);
  _sf.set(-Math.sin(SPEC.yaw) * cp, Math.sin(SPEC.pitch), -Math.cos(SPEC.yaw) * cp);
  _sr.set(Math.cos(SPEC.yaw), 0, -Math.sin(SPEC.yaw));
  const sp = (held('run') ? 26 : 10) * dt, ox = SPEC.pos.x, oz = SPEC.pos.z;
  if (held('forward')) SPEC.pos.addScaledVector(_sf, sp);
  if (held('back')) SPEC.pos.addScaledVector(_sf, -sp);
  if (held('right')) SPEC.pos.addScaledVector(_sr, sp);
  if (held('left')) SPEC.pos.addScaledVector(_sr, -sp);
  if (held('jump')) SPEC.pos.y += sp;
  if (playing && (keys.KeyC || keys.ControlLeft)) SPEC.pos.y -= sp;
  SPEC.pos.y = clamp(SPEC.pos.y, SEA.level + 0.5, 120);
  // (and not into the ground, a plateau, or a boulder: you slide along them)
  const under = (x, z) => islandD(x, z) < 0.4 ? terrainH(x, z) + 0.6 : -Infinity;
  if (under(SPEC.pos.x, SPEC.pos.z) > SPEC.pos.y + 0.8) {   // (flying into a cliff's side: stopped by it)
    if (under(SPEC.pos.x, oz) <= SPEC.pos.y + 0.8) SPEC.pos.z = oz;
    else if (under(ox, SPEC.pos.z) <= SPEC.pos.y + 0.8) SPEC.pos.x = ox;
    else { SPEC.pos.x = ox; SPEC.pos.z = oz; }
  }
  SPEC.pos.y = Math.max(SPEC.pos.y, under(SPEC.pos.x, SPEC.pos.z));
  for (const s of solids) { const d = obbContact(s, SPEC.pos, 0.5); if (d) SPEC.pos.addScaledVector(CN, d); }
  camera.position.copy(SPEC.pos);
  camera.lookAt(_sr.copy(SPEC.pos).add(_sf));
  cam.target.copy(SPEC.pos); cam.look.copy(SPEC.pos);
}
