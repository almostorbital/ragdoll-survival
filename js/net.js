// ONLINE: up to 8 of you on the same island, on different computers.
// How it works: one of you HOSTS (gets a room code), the rest JOIN with it; every page then reloads with
// ?room=CODE in the address, which builds everyone's island the same (see ROOM in core.js). Computers connect
// straight to each other (WebRTC, with the PeerJS library: its free public server just introduces them),
// in a star: everyone connects to the host, and the host passes each message on to everyone else.
// Each computer runs its own ragdoll, exactly as normal. Everyone else is shown as a puppet (see fighters.js),
// whose body is put wherever their computer says it is (about 20 times a second, smoothed). When you hit a
// puppet, your computer tells theirs, and theirs hits them for real. The host also runs the rounds (see
// rounds.js): it says when each disaster starts, and which, and keeps the scores.
// If the host leaves, someone else takes over the room.
'use strict';
// (which version of the game this is: from the ?v= on this script in index.html. Everyone in a room has to be
// on the same one, or their islands come out different)
const GAME_V = ((document.currentScript && /[?&]v=(\d+)/.exec(document.currentScript.src)) || [0, '0'])[1];
const NET = {
  on: !!ROOM, ws: null, ready: false, host: false, peers: new Map(), sendT: 0, lookSent: '', status: '', slot: 0,
};
const MAX_PLAYERS = 8;
// everyone's colour, by their place in the room (the host's is the first)
const PLAYER_COLORS = [0x2f7bff, 0xff4a4a, 0x2fcf6a, 0xffb52a, 0xa45cff, 0xff5fb0, 0x22c3e6, 0xf2f2f2];
const myColor = () => LOOK.c != null ? LOOK.c : PLAYER_COLORS[NET.slot % PLAYER_COLORS.length];   // (or the one you picked in your locker: see lobby.js)
const r3 = v => Math.round(v * 1000) / 1000;
// (send a message to everyone: the host sends it to all of them; anyone else sends it to the host, who
// passes it on)
function netSend(m) {
  if (!NET.on || !NET.ws) return;
  m.f = ME.id;
  const s = JSON.stringify(m);
  NET.ws.sendAll(s);
}

// where you start (and come back after a fall): spread out round the middle of the island, by your place in
// the room, so you don't all land on top of each other
function spawnSpot() {
  const a = NET.slot / MAX_PLAYERS * Math.PI * 2 + 0.4;
  for (const d of [3, 2, 4, 1.5, 5, 0]) {
    const x = Math.cos(a) * d, z = 5 + Math.sin(a) * d;
    if (onIsland(x, z, -BEACH - 1)) return [x, z, a + Math.PI / 2];
  }
  const p = islandSpot(-BEACH - 1) || [0, 5];
  return [p[0], p[1], 0];
}

// ---------------------------------------------------------------- connecting (PeerJS)
function netConnect() {
  setNetStatus('Connecting…');
  if (typeof Peer !== 'undefined') return peerStart();
  const sc = document.createElement('script');
  sc.src = 'js/lib/peerjs.min.js';
  sc.onload = peerStart;
  sc.onerror = () => setNetStatus('Could not load the online bits. Check your internet.', true);
  document.head.appendChild(sc);
}
function peerStart() {
  const hostId = 'ragdollsurvival-' + ROOM;
  // (what the rest of this file talks to)
  const link = {
    peer: null, conns: new Map(), heard: new Map(), host: false,
    sendAll(s, except) { for (const [id, c] of this.conns) if (id !== except && c.open) try { c.send(s); } catch (e) {} },
  };
  NET.ws = link;
  const trouble = err => setNetStatus('Online trouble (' + (err && err.type || 'unknown') + '). Try again in a moment.', true);

  // the first one in: the host. Everyone else connects to it; it gives each a place in the room, and passes
  // everyone's messages on to everyone else
  function beHost() {
    const peer = link.peer = new Peer(hostId);
    link.host = true; NET.host = true;
    peer.on('open', () => {
      NET.ready = true; ME.id = 'H'; NET.slot = 0;
      setNetStatus(`You're hosting! Friends join at <b>${shareLink()}</b> (or with the code <b>${ROOM}</b>)`);
      sendRound(); NET.lookSent = '';
    });
    peer.on('connection', conn => {
      conn.on('open', () => {
        if (link.conns.size >= MAX_PLAYERS - 1) { conn.send(JSON.stringify({ t: 'full' })); setTimeout(() => conn.close(), 500); return; }
        // (the lowest place that's free)
        const used = new Set([0, ...[...NET.peers.values()].map(p => p.slot)]);
        let slot = 1; while (used.has(slot)) slot++;
        const id = 'P' + Math.random().toString(36).slice(2, 7);
        link.conns.set(id, conn); link.heard.set(id, performance.now());
        conn.peerName = id;
        conn.send(JSON.stringify({ t: 'welcome', id, slot, v: GAME_V }));
        addPeer(id, slot);
        // (tell the newcomer about everyone already here, and the round, and the scores)
        for (const [pid, p] of NET.peers) if (pid !== id) conn.send(JSON.stringify({ t: 'look', f: pid, name: p.name, slot: p.slot, c: p.lookC, h: p.hat, p: p.paint, pa: p.pa }));
        NET.lookSent = '';
        sendRound(); boardChanged();
        banner((NET.peers.get(id).name || 'SOMEONE') + ' JOINED!', 'good');
      });
      conn.on('data', d => {
        const id = conn.peerName; if (!id) return;
        link.heard.set(id, performance.now());
        let m; try { m = JSON.parse(d); } catch (e) { return; }
        if (m.t === 'ping') return;
        m.f = id;   // (who it's really from: the host says so)
        link.sendAll(JSON.stringify(m), id);   // (pass it on)
        netMessage(m);
      });
      conn.on('close', () => dropPeer(conn.peerName));
      conn.on('error', () => {});
    });
    peer.on('error', err => {
      if (err.type === 'unavailable-id') { peer.destroy(); beGuest(); }   // (someone's hosting it already: join them)
      else trouble(err);
    });
  }
  function dropPeer(id) {
    if (!id || !link.conns.has(id)) return;
    link.conns.delete(id);
    link.sendAll(JSON.stringify({ t: 'left', f: id }));
    netMessage({ t: 'left', f: id });
  }
  // everyone else: connect to the host
  function beGuest() {
    const peer = link.peer = new Peer();
    link.host = false; NET.host = false;
    peer.on('open', () => {
      const conn = peer.connect(hostId, { reliable: true });
      conn.on('open', () => { link.conns.set('H', conn); link.heard.set('H', performance.now()); });
      conn.on('data', d => { link.heard.set('H', performance.now()); let m; try { m = JSON.parse(d); } catch (e) { return; } if (m.t !== 'ping') netMessage(m); });
      conn.on('close', hostGone);
      conn.on('error', () => {});
    });
    peer.on('error', err => {
      if (err.type === 'peer-unavailable') { peer.destroy(); setTimeout(beHost, 300 + Math.random() * 600); }   // (no host: you're it)
      else trouble(err);
    });
  }
  // the host's gone: everyone starts again, and whoever's quickest becomes the new host
  function hostGone() {
    if (link.host || !link.conns.has('H')) return;
    link.conns.delete('H');
    NET.ready = false;
    for (const id of [...NET.peers.keys()]) removePeer(id);
    banner('THE HOST LEFT', 'bad');
    setNetStatus('The host left. Reconnecting…');
    try { link.peer.destroy(); } catch (e) {}
    setTimeout(beHost, 400 + Math.random() * 1200);
  }
  beHost();
  // (every couple of seconds, a hello; heard nothing from someone for a while: they've gone)
  setInterval(() => {
    link.sendAll(JSON.stringify({ t: 'ping' }));
    const now = performance.now();
    for (const [id, at] of link.heard) if (link.conns.has(id) && now - at > 9000) { if (link.host) dropPeer(id); else hostGone(); }
  }, 2000);
}

// ---------------------------------------------------------------- everyone else
function addPeer(id, slot) {
  if (NET.peers.has(id)) { const p = NET.peers.get(id); if (slot != null) setSlot(p, slot); return p; }
  const p = { id, slot: slot != null ? slot : 1, name: '', score: 0, alive: true, F: null, target: null, lastS: 0 };
  NET.peers.set(id, p);
  setSlot(p, p.slot);
  return p;
}
function setSlot(p, slot) {
  p.slot = slot; p.color = p.lookC != null ? p.lookC : PLAYER_COLORS[slot % PLAYER_COLORS.length];
  if (p.F) p.F.rig.mesh.material.color.copy(col(p.color));
}
function removePeer(id) {
  const p = NET.peers.get(id);
  if (!p) return;
  if (p.F) takeOff(p.F);
  NET.peers.delete(id);
}
// their puppet (made when their first message about where they are arrives)
function puppetOf(p) {
  if (!p.F) { p.F = bringOn(p.color); if (p.F) { p.F.id = p.id; wearPeerLook(p); } p.lastS = 0; }
  return p.F;
}

function netMessage(m) {
  const from = m.f;
  if (m.t === 'welcome') {
    if (m.v != null && String(m.v) !== GAME_V) {
      // (a different version from the host's: the islands won't match. Both of you need the newest one)
      setNetStatus(`You and the host have different versions of the game, so your islands won't match. Both of you: refresh the page (the host too), then join again.`, true);
      banner('REFRESH THE PAGE!', 'bad');
      try { NET.ws.sendAll(JSON.stringify({ t: 'oldver', v: GAME_V })); } catch (e) {}
      setTimeout(() => { try { NET.ws.peer.destroy(); } catch (e) {} }, 400);   // (and out of the room)
      return;
    }
    ME.id = m.id; NET.slot = m.slot; NET.ready = true; NET.lookSent = '';
    if (playerRig) { wearLook(); respawn(); }   // (not loaded yet: it'll be this colour when it is)
    if ($('youFace')) $('youFace').innerHTML = faceHTML(myColor());
    setNetStatus(`Connected to room <b>${ROOM}</b>! More friends can join at <b>${shareLink()}</b>`);
    banner('JOINED THE ISLAND!', 'good');
    return;
  }
  if (m.t === 'full') { setNetStatus(`Room ${ROOM} is full (${MAX_PLAYERS} players).`, true); return; }
  if (!from || from === ME.id) return;
  if (m.t === 'oldver') { banner('A FRIEND HAS A DIFFERENT VERSION: EVERYONE REFRESH!', 'bad'); return; }
  if (m.t === 'round') { if (!isHost()) setPhase(m.n, m.ph, m.k, m.s, m.el, m.x); return; }
  if (m.t === 'board') { for (const [id, sc] of m.b) { if (id === ME.id) ME.score = sc; else if (NET.peers.has(id)) NET.peers.get(id).score = sc; } return; }
  if (m.t === 'left') {
    const p = NET.peers.get(from);
    if (p) banner((p.name || 'SOMEONE') + ' LEFT', 'bad');
    removePeer(from);
    return;
  }
  const p = addPeer(from, m.slot);
  if (m.t === 'look') { p.name = cleanName(m.name) || 'PLAYER'; p.lookC = typeof m.c === 'number' ? m.c : null; p.hat = HATS[m.h] ? m.h : 'none'; p.paint = typeof m.p === 'number' ? m.p : null; p.pa = Array.isArray(m.pa) ? m.pa : null; setSlot(p, m.slot != null ? m.slot : p.slot); wearPeerLook(p); }
  else if (m.t === 'lobbyfx') lobbyFx(m.k, false);
  else if (m.t === 's') netState(p, m);
  else if (m.t === 'hit') {
    if (m.to !== ME.id || !ME.alive) return;
    hurtPlayer(m.d, V3(m.x, m.y, m.z), m.k, m.h);
  } else if (m.t === 'dead') {
    p.alive = false;
    if (m.c && m.c !== 'late') banner(`${p.name || 'SOMEONE'} IS OUT${m.c ? ' (' + m.c.toUpperCase() + ')' : ''}`, 'bad');
  } else if (m.t === 'nail') netNail(m);
  else if (m.t === 'pop') netPop(m);
  else if (m.t === 'store') netStore(m);
  else if (m.t === 'smash') { const pr = props[m.i]; if (pr && !pr.gone) smashProp(pr, false); }
  else if (m.t === 'unnail') netUnnail(m);
  else if (m.t === 'trig') netTrig(m);
  else if (m.t === 'ghost') netGhost(p, m);
  else if (m.t === 'ready') p.ready = !!m.on;
  else if (m.t === 'fuse') netFuse(m);
  else if (m.t === 'boom') netBoom(m);
  else if (m.t === 'hook') netHook(m);
  else if (m.t === 'putout') { const pr = props[m.i]; if (pr && (pr.fire > 0 || pr.lt === 2)) fireOut(pr); }   // (the wind blew a fire out: see blizzard.js)
  else if (m.t === 'zom') { if (ROUND.D.some(D => D.kind === 'zombies')) netZombies(m); }
  else if (m.t === 'zpunch') netZombiePunch(m);
  else if (m.t === 'met') {
    const M = ROUND.D.find(D => D.kind === 'meteors');
    if (M) M.incoming(m);
  } else if (m.t === 'bolt') {
    const L = ROUND.D.find(D => D.kind === 'lightning');
    if (L) L.strikes.push({ x: m.x, y: m.y, z: m.z, at: m.at, mine: true });
  } else if (m.t === 'sfx') {
    sfx.remote = true; try { sfx(m.n, ...(m.a || []).map(a => a && a.v ? V3(...a.v) : a)); } finally { sfx.remote = false; }
  }
}
function shareLink() { return `${location.origin}${location.pathname}?room=${ROOM}`; }

// where they are now
function netState(p, m) {
  const F = puppetOf(p);
  if (!F) return;
  p.target = p.target || Array.from({ length: 13 }, () => V3());
  for (let i = 0; i < 13; i++) p.target[i].set(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]);
  const jump = F.B.pos[7].distanceTo(p.target[7]) > 3 || !p.lastS;   // (just appeared, or came back: go straight there)
  if (jump) for (let i = 0; i < 13; i++) { F.B.pos[i].copy(p.target[i]); F.B.prev[i].copy(p.target[i]); }
  F.grab = m.g && m.g[4] === ME.id ? { i: m.g[0], hand: 0, at: V3(m.g[1], m.g[2], m.g[3]) } : null;   // (holding you: see remoteRocks)
  if (m.m) { F.mud = m.m[0]; F.rig.mudU.value = m.m[0]; for (let i = 0; i < 13; i++) F.rig.ptMud[i] = m.m[i + 1] || 0; }
  F.yaw = m.y; F.B.limp = !!m.l; F.dmg = m.d; F.punch = m.u ? true : null;
  // (gone: hidden. Back next round)
  p.alive = !m.x; F.rig.root.visible = !m.x || !m.gone;
  p.lastS = performance.now();
  // their rocks (the ones they're holding or have just thrown)
  if (m.r) for (const [i, ...pts] of m.r) {
    const pr = props[i];
    if (!pr || pr.heldBy === playerBody || pr.nailed || pr.gone) continue;
    const dtS = clamp((performance.now() - (pr.netAt || 0)) / 1000, 1 / 60, 0.2);
    for (let k = 0; k < pr.pts.length; k++) {
      const q = pr.pts[k], x = pts[k * 3], y = pts[k * 3 + 1], z = pts[k * 3 + 2];
      // (keep its speed, so it flies on smoothly if the messages stop: it's moving (new - old) per message)
      const vx = (x - q.x) / dtS * H, vy = (y - q.y) / dtS * H, vz = (z - q.z) / dtS * H;
      q.set(x, y, z); pr.prev[k].set(x - vx, y - vy, z - vz);
    }
    pr.netAt = performance.now(); pr.netT = 0.25; pr.sleep = false; pr.lastBy = F.B;
    if (pr.type === 'box') boxFrame(pr);
  }
}

// ---------------------------------------------------------------- every frame
function netFrame(dt) {
  nameTags();
  if (!NET.on) return;
  // glide everyone's puppet toward where they are
  const k = 1 - Math.exp(-22 * dt);
  for (const [, p] of NET.peers) {
    const F = p.F;
    if (!F || !p.target) continue;
    F.hitT -= dt;
    for (let i = 0; i < 13; i++) { F.B.pos[i].lerp(p.target[i], k); F.B.prev[i].copy(F.B.pos[i]); }
    hipMid(F.B.pos, F.pos);
  }
  if (!NET.ready) return;
  // tell everyone where you are (20 times a second), and your name (when it changes)
  NET.sendT -= dt;
  if (NET.sendT <= 0) {
    NET.sendT = 1 / 20;
    const pts = [];
    for (let i = 0; i < 13; i++) pts.push(r3(playerBody.pos[i].x), r3(playerBody.pos[i].y), r3(playerBody.pos[i].z));
    const r = [];
    props.forEach((pr, i) => {
      if (pr.heldBy === playerBody && pr.held) pr.mineT = 1.5;
      else if (pr.mineT > 0) pr.mineT -= 1 / 20;
      if (pr.mineT > 0 && !pr.sleep) r.push([i, ...pr.pts.flatMap(q => [r3(q.x), r3(q.y), r3(q.z)])]);
    });
    const h = hands.find(h => h.fb), hp = h && playerBody.pos[5 + hands.indexOf(h)];
    netSend({ t: 's', g: h && h.fb.id ? [h.fi, r3(hp.x), r3(hp.y), r3(hp.z), h.fb.id] : undefined, p: pts, y: r3(P.yaw), l: playerBody.limp ? 1 : 0, d: Math.round(P.dmg), u: P.punch || P.kick ? 1 : 0,
      m: [P.mud || 0, ...playerRig.ptMud].map(v => Math.round(v * 100) / 100), r: r.length ? r : undefined,
      x: ME.alive ? undefined : 1, gone: playerRig.root.visible ? undefined : 1 });
  }
  const L = { name: myName(), slot: NET.slot, c: LOOK.c, h: LOOK.h, p: LOOK.p, pa: LOOK.pa.map(v => Math.round(v * 10) / 10) }, look = JSON.stringify(L);
  if (look !== NET.lookSent) { netSend(Object.assign({ t: 'look' }, L)); NET.lookSent = look; }
}

// you hit someone: tell their computer (and show it here straight away)
function netHit(F, dmg, dir, k, heft) {
  if (F.hitT > 0 || !F.id) return;
  F.hitT = 0.3;
  netSend({ t: 'hit', to: F.id, d: r3(dmg), x: r3(dir.x), y: r3(dir.y), z: r3(dir.z), k, h: r3(heft) });
  fxHit(F.B, F.B.pos[k], dmg, false);
}

// ---------------------------------------------------------------- the ONLINE page, and the status line
function setNetStatus(html, bad) {
  const el = $('netStatus');
  el.style.display = '';
  el.innerHTML = `<b>ONLINE ROOM ${ROOM}</b> · ${html}`;
  el.classList.toggle('bad', !!bad);
  if (typeof fitTitle === 'function') fitTitle();
}
const newCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(trueRandom() * 24)]).join('');
function goToRoom(code) { location.href = location.pathname + '?room=' + code; }
// ---------------------------------------------------------------- name tags
// Online, everyone's name floats over their head (in their colour).
const cleanName = s => String(s || '').replace(/[^\w .!?'-]/g, '').trim().slice(0, 12).toUpperCase();
const myName = () => cleanName(localStorage.getItem('ragdollName')) || 'PLAYER';
const _nt = V3();
function nameTags() {
  const box = $('nametags');
  const on = NET.on && started && NET.peers.size > 0;
  box.style.display = on ? '' : 'none';
  if (!on) return;
  const tags = [[playerBody, myName(), myColor(), playerRig], ...[...NET.peers.values()].filter(p => p.F).map(p => [p.F.B, p.name || 'PLAYER', p.color, p.F.rig])];
  while (box.children.length < tags.length) box.appendChild(document.createElement('div'));
  [...box.children].forEach((el, i) => {
    const t = tags[i];
    if (!t) { el.style.display = 'none'; return; }
    const [B, name, color, rig] = t;
    el.className = 'nt';
    if (el.textContent !== name) el.textContent = name;
    el.style.background = '#' + color.toString(16).padStart(6, '0');
    el.style.color = color === 0xf2f2f2 || color === 0xffb52a ? '#1c1a2e' : '#fff';
    if (!B.pos[0]) { el.style.display = 'none'; return; }
    _nt.copy(B.pos[0]); _nt.y += 0.55;
    _nt.project(camera);
    const hide = _nt.z > 1 || (rig && !rig.root.visible);
    el.style.display = hide ? 'none' : '';
    el.style.left = ((_nt.x + 1) / 2 * innerWidth).toFixed(1) + 'px';
    el.style.top = ((1 - _nt.y) / 2 * innerHeight).toFixed(1) + 'px';
  });
}

function buildOnline() {
  const el = $('onlinePanel');
  el.innerHTML = `<h2>PLAY ONLINE</h2>
    <p class="note">Survive the disasters with your friends! One of you hosts a game, and everyone else joins
      it with the code. Up to ${MAX_PLAYERS} players.</p>
    <div class="list">
      <label class="nameRow"><span>YOUR NAME</span><input id="myName" maxlength="12" placeholder="PLAYER" autocomplete="off" spellcheck="false"></label>
      <button id="hostBtn" class="small">HOST A GAME</button>
      <div class="join"><input id="joinCode" maxlength="6" placeholder="CODE" autocomplete="off" spellcheck="false"><button id="joinBtn" class="small">JOIN</button></div>
      <p class="note small">Works anywhere: your friends just need this game's address and the code.</p>
    </div>
    <button id="onlineDone">DONE</button>`;
  // (your name: shown over your head on everyone's screens. Remembered)
  $('myName').value = myName();
  $('myName').onkeydown = e => e.stopPropagation();
  $('myName').oninput = () => { localStorage.setItem('ragdollName', cleanName($('myName').value)); };
  $('hostBtn').onclick = () => goToRoom(newCode());
  const join = () => { const c = $('joinCode').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length >= 3) goToRoom(c); else $('joinCode').focus(); };
  $('joinBtn').onclick = join;
  $('joinCode').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') join(); };
  $('onlineDone').onclick = closeOnline;
  $('onlineBtn').onclick = openOnline;
  if (NET.on) {
    $('onlineBtn').textContent = 'LEAVE ONLINE';
    $('onlineBtn').onclick = () => { location.href = location.pathname; };
    $('modeTag').textContent = 'Online: survive the disasters with your friends!';
    netConnect();
  }
}
function openOnline() { $('overlay').classList.add('online'); setTimeout(() => $('joinCode').focus(), 50); }
function closeOnline() { $('overlay').classList.remove('online'); fitTitle(); }
