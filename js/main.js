// Start-up and the main loop.
'use strict';
// (ready: everything's loaded. playing: the game's on: not on the title screen, and not paused. Online, the
// game carries on behind the pause menu: the disasters don't wait for you.)
let ready = false, playing = false, started = false, last = performance.now(), acc = 0;

roomRandom();   // (online: the same island for everyone. See ROOM in core.js)
buildWorld();
buildNature();

// The island: its shape, hills, trees, boulders, mud and rocks (a different one every time the page loads,
// unless you're online: then it's the room's)
function makeIsland() {
  buildIsland();
  measureIsland();   // (its middle: for hiding things, see hideSpot in build.js)
  decorate();
  buildPatches();
  buildProps();
  buildScrap();
  for (const pr of props) if (!pr.home) { pr.home = pr.c.clone(); pr.sleep = true; }
  buildOcean();
  measureIsland();
}
makeIsland();
Math.random = trueRandom;   // (the island's built: properly random from here on. See ROOM in core.js)

// (the props' models first: see dressScrap in build.js. If they won't load, the pieces stay plain boxes)
const PROP_FILES = ['models/props.glb', 'models/props2.glb', 'models/props3.glb', 'models/props4.glb', 'models/props6.glb', 'models/props7.glb', 'models/props8.glb'];   // (props8: the user's pulley wheel and weight)   // (props7: the lighter)   // (props2: the chair and the bench; props3: the cone; props4: the pillar; props6: the desk fan. props5, the balloon box, is out for now)
(function loadProps(i) {
  if (i >= PROP_FILES.length) { dressScrap(); loadRagdoll(); return; }
  new THREE.GLTFLoader().load(PROP_FILES[i], gltf => { keepModels(gltf); loadProps(i + 1); }, null, err => { console.warn(PROP_FILES[i], err); loadProps(i + 1); });
})(0);
function loadRagdoll() { new THREE.GLTFLoader().load('models/ragdoll.glb', gltf => {
  playerRig = setupRig(gltf, myColor());
  if (ROUND.phase === 'lobby') buildBunker();   // (the lobby: not for now. See lobby.js)
  wearLook();   // (your look: see lobby.js)
  respawn();
  for (let i = 0; i < MAX_FIGHTERS; i++) loadFighter(i);
  loadZombies(); loadGhosts();
  updateCamera(1);
  ready = true;
  buildUI();
  $('loading').style.display = 'none';
  $('play').style.display = '';
  ROUND.start = performance.now();
  fitTitle();
}, null, err => { $('loading').textContent = 'Could not load the character: ' + (err.message || err); }); }

function startGame() {
  if (!ready) return;
  closeControls(); closeOnline();
  if (!started && !NET.on) ROUND.start = performance.now();   // (on your own: the clock starts when you press PLAY)
  playing = started = true; last = performance.now(); acc = 0;
  hideMenu();
  lockPointer();
}
function pauseGame() {
  if (!playing) return;
  playing = false;
  for (const k in keys) keys[k] = false;   // (so you don't come back still running)
  showMenu(true);
}
$('play').onclick = startGame;
// TEST A DISASTER (on the menu): pick one, and it starts in 10 seconds (a countdown, to get ready: the user's
// call). (Online, only the host can: it's their clock)
$('testBtn').onclick = () => {
  const L = $('testList'), open = L.style.display === 'none';
  L.style.display = open ? '' : 'none';
  if (!open) return;
  L.innerHTML = '';
  if (NET.on && !isHost()) { L.innerHTML = '<p>Only the host can start a disaster.</p>'; return; }
  for (const k of Object.keys(DISASTERS)) {
    const b = document.createElement('button'); b.className = 'tiny'; b.textContent = DISASTERS[k].name;
    b.onclick = () => {
      if (!ready) return;
      L.style.display = 'none';
      startGame();
      // (into the calm, 10 seconds from its end, with this one next. Already calm: just the clock moved on)
      const el = Math.max(0, calmLength() - 10);
      if (ROUND.phase === 'calm') { ROUND.next = [k]; ROUND.start = performance.now() - el * 1000; if (NET.on) sendRound(); nextBanner(); }
      else setPhase(ROUND.n, 'calm', [], ROUND.seed, el, [k]);
      ROUND.next = [k]; if (NET.on) sendRound();
    };
    L.appendChild(b);
  }
};
// (letting go of the mouse, with Esc, pauses; and so does Esc or P if the mouse wasn't locked)
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !LOBBY.open) pauseGame(); });   // (not when your locker's open: see lobby.js)
addEventListener('keydown', e => { if ((e.code === 'Escape' || e.code === 'KeyP') && playing && !document.pointerLockElement) pauseGame(); });
addEventListener('blur', pauseGame);

// a rock flying hard into you that nobody threw (blown by the wind, flung by a meteor or a crack): it hurts
function debris(pr) {
  const v = propVel(pr, _dv).length();
  if (v > 6 && !pr.held && (pr.debris > 0 || !pr.lastBy)) hurt(Math.min(35, Math.pow(pr.mass, 0.5) * (v - 5) * 1.6), 'flying debris');
}
const _dv = V3();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  updateTouch();   // (touch controls, on a phone or tablet: see touch.js)
  updateOcean(dt);
  updateDisasterLooks(dt);
  if (ready && !started) {
    // the title screen: the camera drifts slowly round the island
    const t = now / 1000 * 0.06;
    camera.position.set(ISLE_MID.x + Math.cos(t) * 62, 24, ISLE_MID.z + Math.sin(t) * 62);
    camera.lookAt(ISLE_MID.x, -2, ISLE_MID.z);
    updateSun(V3(0, 0, 2));
    updateWorld(dt);
  }
  // (online, the game goes on while your menu's up: your friends are still playing. On your own, it waits)
  const live = ready && (playing || (started && NET.on));
  if (live && FX.stop > 0) {
    // hit-stop: everything freezes for a split second on a hit (the effects and the shake carry on)
    FX.stop -= dt;
    updateFX(dt); if (ME.alive) updateCamera(dt); else spectateCamera(dt); shakeCamera(dt);
    renderer.render(scene, camera);
    return;   // (and the keys pressed this frame are kept for when it unfreezes)
  }
  if (live) {
    updateRound(dt);   // (the rounds, and the disasters: see rounds.js and disasters.js)
    if (ME.alive) {
      updateHands();
      updateBuild(dt);
      updatePlayer(dt);
      if (!body.limp) buildGoals(dt);
      else { body.k = 0; body.damp = 0; body.lift = 0; body.ramp = 0; }
    } else { body.limp = true; body.k = 0; body.damp = 0; body.lift = 0; body.ramp = 0; }
    updateLobby(dt);   // (the bunker, before the first round: see lobby.js)
    updateWind(dt);
    netFrame(dt);   // (everyone else, online: see net.js)
    updateMud(dt);
    P.hitT = (P.hitT || 0) - dt;
    for (const pr of props) if (pr.debris > 0) pr.debris -= dt;
    updateFire(dt); scrapInSea(); updateGadgets(dt);
    acc += dt;
    while (acc >= H) {
      acc -= H;
      stepBody(WIND.dir.x * windPush(body), WIND.dir.z * windPush(body));
      stepProps(); stepPulleys();   // (see pulley.js)
      if (ME.alive) { stepGrip(); stepPunch(); stepKick(); }
      stepFighters();
      stepZombies();   // (see zombies.js)
      if (!ME.alive) continue;
      const slam = slammed(body);   // (knocked into a tree: ouch)
      if (slam) { fxSlam(body, slam); P.dmg += slam * 1.2; P.slammed = true; hurt(slam * 2.5, 'a crash'); }
      const hit = bodyHitsProps(), hitBy = hit && !(hit.thrust > 0 || hit.group) ? hit : null;   // (a rocket going, or a flying build you're riding: it doesn't hurt)
      if (hitBy && !body.limp && !(P.hitT > 0)) {
        const [dm, heft] = propHit(hitBy), dir = propDir(hitBy, body, _t);
        debris(hitBy);
        hurtPlayer(dm * 0.6, dir, 1, 1 + (heft - 1) * 0.5);
      } else if (hitBy && body.limp) debris(hitBy);
    }
    // (shadows are redrawn every other frame: half the work, and you can't tell)
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = (frame.n = (frame.n || 0) + 1) % 2 === 0;
    poseRig(body.pos);
    drawFighters(); drawZombies(); updateGhosts(dt);   // (see ghost.js)
    drawProps(dt);
    if (ME.alive) updateCamera(dt); else spectateCamera(dt);
    updateFX(dt);
    shakeCamera(dt);
    fadeTrees(dt);
    updateSun(cam.target);
    updateWorld(dt);
    updateUI(dt);
  }
  pressed.clear(); mouse.dx = mouse.dy = mouse.wheel = 0;
  if (!live) renderer.shadowMap.autoUpdate = true;
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
