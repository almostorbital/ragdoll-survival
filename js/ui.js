// The screens and the HUD: the title screen (and pause screen), your health, the round and its clock, who's
// still in, big pop-up messages ("YOU'RE OUT!"), the gust warning, and the controls card.
'use strict';

// a little cartoon face in a colour (for you and everyone else on the HUD)
const hex = c => '#' + c.toString(16).padStart(6, '0');
const faceHTML = color => `<span class="face" style="--c:${hex(color)}"><i></i><i></i></span>`;
const hpColor = h => h > 60 ? '#7fe05a' : h > 30 ? '#ffd23a' : '#ff4a3a';

const UI = { helpT: 14, lastHp: 100, board: '' };

function buildUI() {
  $('youFace').innerHTML = faceHTML(myColor());
  // (H: show or hide the controls)
  addEventListener('keydown', e => { if (BINDS.help.includes(e.code) && playing) { UI.helpT = $('help').classList.contains('hide') ? 1e9 : 0; } });
}

// pop a big message up in the middle of the screen for a moment
// (one at a time, so they never cover each other: any more wait their turn, a few at most. The same words
// twice in a row only show once)
const BANNER_Q = [];
function banner(text, cls) {
  if (BANNER_Q.some(b => b[0] === text) || (banner.now === text)) return;
  BANNER_Q.push([text, cls]);
  if (BANNER_Q.length > 3) BANNER_Q.splice(0, BANNER_Q.length - 3);   // (too many waiting: the oldest go)
  if (!banner.busy) nextBanner();
}
function nextBanner() {
  const b = BANNER_Q.shift();
  if (!b) { banner.busy = false; banner.now = null; return; }
  banner.busy = true; banner.now = b[0];
  const el = document.createElement('div');
  el.className = 'banner ' + (b[1] || '');
  el.textContent = b[0];
  el.style.top = '0px';
  $('banners').appendChild(el);
  // (a shorter turn if there are more waiting)
  const t = BANNER_Q.length ? 1100 : 1700;
  el.style.animationDuration = t + 'ms';
  setTimeout(() => { el.remove(); nextBanner(); }, t);
}

// ---------------------------------------------------------------- slanted banners
// A big stripe across the screen at an angle, for the big moments: TSUNAMI!, YOU SURVIVED!
// (kind: round, win or lose; for how long, in seconds)
function slashBanner(main, sub, kind, t = 2) {
  const el = $('slash');
  clearTimeout(slashBanner.t1); clearTimeout(slashBanner.t2);
  el.className = kind || '';
  el.innerHTML = `<div class="band"><div class="main">${main}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  el.style.display = 'block';
  $('banners').style.visibility = 'hidden';   // (the small messages keep out of its way)
  slashBanner.t1 = setTimeout(() => el.classList.add('out'), t * 1000);
  slashBanner.t2 = setTimeout(() => { el.style.display = 'none'; $('banners').style.visibility = ''; }, t * 1000 + 400);
}

// make a HUD bit jump (restarting its animation)
function bump(el, cls = 'bump') { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

const clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function updateUI(dt) {
  // your health
  const hp = Math.ceil(ME.hp);
  if (hp !== UI.lastHp) {
    $('hp').textContent = hp;
    $('hpFill').style.width = hp + '%';
    $('hpFill').style.background = hpColor(hp);
    UI.lastHp = hp;
  }
  $('hpWrap').classList.toggle('hurt', ME.hurtT > 0);
  $('hpWrap').classList.toggle('dead', !ME.alive);
  // your damage % (how far a punch sends you)
  const d = Math.round(P.dmg);
  $('dmg').textContent = d + '%';
  $('dmgfill').style.width = Math.min(100, d / 1.5) + '%';

  // the round: what's going on, and how long it's got left
  const t = roundT(), ph = ROUND.phase;
  const left = ph === 'calm' ? calmLength() - t : ph === 'disaster' ? roundLength(ROUND.kinds) - t : PHASE_T.end - t;
  const what = ph === 'lobby' ? 'IN THE LOBBY' : ph === 'calm' ? (ROUND.next.length ? 'NEXT: ' + ROUND.next.map(k => DISASTERS[k].name).join(' + ') : 'NEXT DISASTER IN') : ph === 'disaster' ? ROUND.kinds.map(k => DISASTERS[k].name).join(' + ') : 'ROUND OVER';
  $('roundName').textContent = what;
  const tip = '';   // (no tips on what's coming: you find out. The user's call)
  if ($('roundTip').textContent !== tip) $('roundTip').textContent = tip;
  $('roundClock').textContent = ph === 'lobby' ? '' : clock(left);
  $('roundNum').textContent = ph === 'lobby' ? 'BEFORE ROUND 1' : 'ROUND ' + (ph === 'calm' ? ROUND.n + 1 : ROUND.n);
  $('round').className = ph;
  // (a few seconds before it starts: big numbers)
  const el = $('countdown'), n = ph === 'calm' && left <= 3.5 && left > 0 ? String(Math.ceil(left)) : '';
  if (el.textContent !== n) { el.textContent = n; el.className = 'num'; if (n) { bump(el, 'num'); sfx('tick'); } }

  // ready? (how many have said so: top left, while you're building)
  $('readyBtn').style.display = ph === 'calm' || ph === 'lobby' ? 'block' : 'none';
  if (ph === 'calm' || ph === 'lobby') {
    const all0 = everyone(), nr = all0.filter(p => p.ready).length, rb = $('readyBtn');
    const txt = ME.ready ? `READY ✔ (${nr}/${all0.length})` : `READY? PRESS ${'V'}` + (all0.length > 1 ? ` (${nr}/${all0.length})` : '');
    if (rb.textContent !== txt) rb.textContent = txt;
    rb.classList.toggle('on', !!ME.ready);
  }
  // a lit bomb: the seconds left on its fuse, over it
  bombTags();
  // everyone: their face, name and score, and whether they're still in
  const all = everyone(), key = all.map(p => p.id + p.name + p.score + p.alive + p.color + p.ready).join('|');
  if (key !== UI.board) {
    UI.board = key;
    $('players').innerHTML = all.sort((a, b) => b.score - a.score).map(p => `<div class="pl ${p.alive ? '' : 'out'} ${p.me ? 'me' : ''} ${(ph === 'calm' || ph === 'lobby') && p.ready ? 'ready' : ''}">${faceHTML(p.color)}<span class="nm">${p.name}${p.me ? ' (YOU)' : ''}</span><b>${p.score}</b></div>`).join('');
  }

  // out: what got you, and who you're watching
  const dm = $('deadMsg');
  dm.style.display = 'none';   // (no card when you're out: the user's call)
  if (!ME.alive) dm.innerHTML = `<b>${ME.cause === 'late' ? 'YOU JOINED MID-DISASTER' : 'YOU\'RE OUT' + (ME.cause ? ': ' + ME.cause.toUpperCase() : '')}</b><span>${ME.cause === 'late' ? 'You\'re in from the next round' : 'Back in next round'}  ·  Free camera: mouse to look, WASD to fly, Space / C up and down, Shift faster</span>`;

  // what to do right now (and a warning when someone's dragging you)
  const dragged = body.limp && fighters.some(F => F.grab);
  const msg = !ME.alive ? '' : dragged ? 'Someone\'s dragging you! Press a key to get up!' : body.limp ? (held('flop') ? 'Floppy! Let go of ' + keyName(BINDS.flop[0]) + ' to get up' : '') : P.swim ? 'Swimming! ' + keyName(BINDS.jump[0]) + ': kick up out of the water' : P.hint;
  const pr = $('prompt');
  if (pr.textContent !== (msg || '')) pr.textContent = msg || '';
  pr.classList.toggle('show', !!msg);
  pr.classList.toggle('danger', dragged);

  // the controls card tucks itself away after a while (H brings it back)
  UI.helpT -= dt;
  $('help').classList.toggle('hide', UI.helpT <= 0);
}

const _bt = V3();
function bombTags() {
  const box = $('bombTags'), lit = props.filter(pr => pr.gadget === 'bomb' && pr.fuse > 0 && !pr.gone);
  while (box.children.length < lit.length) box.appendChild(document.createElement('b'));
  [...box.children].forEach((el, i) => {
    const pr = lit[i];
    if (!pr) { el.style.display = 'none'; return; }
    _bt.copy(pr.c); _bt.y += pr.rad + 0.35; _bt.project(camera);
    if (_bt.z > 1 || Math.abs(_bt.x) > 1.2 || Math.abs(_bt.y) > 1.2) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.style.left = ((_bt.x + 1) / 2 * innerWidth).toFixed(0) + 'px'; el.style.top = ((1 - _bt.y) / 2 * innerHeight).toFixed(0) + 'px';
    const n = String(Math.ceil(pr.fuse));
    if (el.textContent !== n) el.textContent = n;
    el.classList.toggle('soon', pr.fuse < 1);
  });
}
// the title screen, or the pause screen
// (every menu is the same size, MENU_W by MENU_H, all zoomed the same to fit the window: see style.css)
const MENU_W = 600, MENU_H = 700;
function fitTitle() {
  $('overlay').style.setProperty('--mz', Math.min((innerHeight - 40) / (MENU_H + 14), innerWidth * 0.56 / MENU_W, 2.2).toFixed(3));
}
addEventListener('resize', fitTitle);
// (and again whenever what's in it changes size: the buttons appearing once it's loaded, the font arriving)
document.fonts && document.fonts.ready.then(fitTitle);
new ResizeObserver(() => { clearTimeout(fitTitle.t); fitTitle.t = setTimeout(fitTitle, 50); }).observe(document.querySelector('#overlay .box'));
function showMenu(paused) {
  $('overlay').style.display = 'flex';
  $('overlay').classList.toggle('paused', paused);
  $('play').textContent = paused ? 'RESUME' : 'PLAY';
  $('hud').classList.add('hidden');
  if (paused) $('pauseScore').textContent = `Round ${ROUND.n}  ·  You've survived ${ME.score}` + (NET.on ? '  ·  (the game goes on without you!)' : '');
  fitTitle();
}
function hideMenu() {
  $('overlay').style.display = 'none';
  $('hud').classList.remove('hidden');
}
