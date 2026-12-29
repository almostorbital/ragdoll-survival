// Sound: made right here, as it's needed, out of noise and simple waves (Web Audio): no sound files. Hits
// (punches, kicks, swung things, slamming into stuff), building (welding, prying, smashing), the gadgets (fuses,
// fans, balloons, thrusters, bombs), the disasters, the buttons, and the music (five songs: see below).
// (Hits on trees, rocks and the ground, and the ground pound, count as hits too.)
// The hits are built like real ones: a sharp snap of skin, a meaty smack, a low thud from the body, a little
// grit, and a touch of echo off the island; panned left or right by where they happen, quieter far away.
// SOUND and MUSIC can each be turned off (buttons on the title / pause screen), and that's remembered.
'use strict';
const SND = Object.assign({ sfx: true, music: true }, JSON.parse(localStorage.getItem('ragdollSound') || '{}'));
let AC = null, sfxOut = null, musicOut = null, noiseBuf = null, brownBuf = null, hitBus = null;

// (browsers only let a page make sound once you've clicked or pressed something: so it all starts then)
function startAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  AC = new C();
  const comp = AC.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6;
  comp.connect(AC.destination);
  const master = AC.createGain(); master.gain.value = 0.8; master.connect(comp);
  sfxOut = AC.createGain(); sfxOut.connect(master);
  musicOut = AC.createGain(); musicOut.connect(master);
  setVolumes();
  // noise: white (hiss), and brown (deep rumble, for the body of a hit)
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  brownBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = noiseBuf.getChannelData(0), br = brownBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; last = (last + 0.02 * d[i]) / 1.02; br[i] = last * 3.5; }
  // hits go through a bit of grit (soft clipping), then out, and a little into a short echo
  const grit = AC.createWaveShaper(), curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); }
  grit.curve = curve;
  hitBus = AC.createGain(); hitBus.gain.value = 2;
  hitBus.connect(grit).connect(sfxOut);
  const room = AC.createConvolver(), ir = AC.createBuffer(2, AC.sampleRate * 0.35, AC.sampleRate);
  for (let c = 0; c < 2; c++) { const r = ir.getChannelData(c); for (let i = 0; i < r.length; i++) r[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / r.length, 4); }
  room.buffer = ir;
  const wet = AC.createGain(); wet.gain.value = 0.14;
  grit.connect(room).connect(wet).connect(sfxOut);
  setInterval(musicTick, 25);
}
addEventListener('pointerdown', startAudio, true);
addEventListener('keydown', startAudio, true);
// (quiet while the game's in another tab)
document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); });

function setVolumes() {
  if (!AC) return;
  sfxOut.gain.setTargetAtTime(SND.sfx ? 1 : 0, AC.currentTime, 0.02);
  musicOut.gain.setTargetAtTime(SND.music ? 0.32 : 0, AC.currentTime, 0.05);
}

// ---------------------------------------------------------------- the building blocks
// a tone: a wave sliding from f0 to f1, fading out (vib: wobble, out: where it goes)
function tone(type, f0, f1, dur, vol, at = 0, o = {}) {
  if (!AC) return;
  const t = AC.currentTime + at, osc = AC.createOscillator(), g = AC.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
  if (o.vib) {   // (a wobble)
    const lfo = AC.createOscillator(), lg = AC.createGain();
    lfo.frequency.value = o.vib; lg.gain.value = o.vibAmt || f0 * 0.03;
    lfo.connect(lg).connect(osc.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  const atk = o.attack || 0.005;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + atk);
  if (o.hold) g.gain.setValueAtTime(vol, t + o.hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = osc.connect(g);
  if (o.lp) { const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node = node.connect(f); }
  node.connect(o.out || sfxOut);
  osc.start(t); osc.stop(t + dur + 0.05);
}
// a hiss through a filter sliding from f0 to f1 (a whoosh, a thud's crack, a drum)
function hiss(dur, vol, kind, f0, f1, at = 0, o = {}) {
  if (!AC) return;
  const t = AC.currentTime + at, src = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  src.buffer = o.brown ? brownBuf : noiseBuf; src.loop = true;
  f.type = kind; f.Q.value = o.Q || 1;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const atk = o.attack || 0.003;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(o.out || sfxOut);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}
const wob = (f, a = 0.08) => f * (1 + rand(-a, a));   // (a bit different every time)
// how loud something is from where you are (far-off fights are quieter), and which side it's on
function nearYou(pos) {
  if (!pos || typeof playerBody === 'undefined' || !playerBody.pos[7]) return 1;
  return clamp(1.3 - playerBody.pos[7].distanceTo(pos) / 25, 0.35, 1);
}
const _sndR = new THREE.Vector3(), _sndD = new THREE.Vector3();
function sideOf(pos) {
  if (!pos) return 0;
  _sndR.setFromMatrixColumn(camera.matrixWorld, 0);
  _sndD.subVectors(pos, camera.position);
  const d = _sndD.length();
  return d < 1e-3 ? 0 : clamp(_sndD.dot(_sndR) / d, -1, 1) * 0.7;
}

// ---------------------------------------------------------------- the sounds
// One hit landing (s: how hard, 0.5 a tap to 1.6 a huge one; at: when; v: how loud; pan: -1 left to 1 right).
// There are a few kinds of hit, picked at random (never the same kind twice running), and every one's pitched
// and timed a little differently too, so a fight never sounds like the same sound over and over:
//   jab: tight and snappy · body: a deep, heavy blow to the gut · slap: bright and stinging
//   crunch: gritty, with a crack · thwack: a hollow, woody whack
const HIT_KINDS = {
  jab:    { snap: 1.2, smack: 0.8, smackF: 1600, body: 0.6, bodyLen: 0.7, thud: 0.8, thudF: 115 },
  body:   { snap: 0.5, smack: 0.6, smackF: 900,  body: 1.3, bodyLen: 1.4, thud: 1.2, thudF: 80 },
  slap:   { snap: 1.5, smack: 1.2, smackF: 2200, body: 0.4, bodyLen: 0.6, thud: 0.4, thudF: 140 },
  crunch: { snap: 1.0, smack: 0.9, smackF: 1200, body: 1.0, bodyLen: 1.0, thud: 0.9, thudF: 95, crack: 1 },
  thwack: { snap: 0.8, smack: 0.7, smackF: 1000, body: 0.8, bodyLen: 0.9, thud: 0.9, thudF: 100, knock: 1 },
};
let lastHitKind = '';
function impact(s = 1, at = 0, v = 1, pan = 0, kind) {
  if (!kind) { const ks = Object.keys(HIT_KINDS).filter(k => k !== lastHitKind); kind = ks[Math.floor(Math.random() * ks.length)]; }
  lastHitKind = kind;
  const K = HIT_KINDS[kind], pitch = rand(0.85, 1.18);
  const out = AC.createStereoPanner(); out.pan.value = clamp(pan + rand(-0.08, 0.08), -1, 1); out.connect(hitBus);
  const o = { out };
  // (sometimes two layers land a hair apart, like a glove and then the arm behind it)
  const flam = Math.random() < 0.35 ? rand(0.008, 0.02) : 0;
  hiss(rand(0.01, 0.022), 0.55 * K.snap * v, 'highpass', 2500 * pitch, 1800 * pitch, at, { ...o, attack: 0.001 });                         // the snap
  if (flam) hiss(0.012, 0.3 * K.snap * v, 'highpass', 2200 * pitch, 1600 * pitch, at + flam, { ...o, attack: 0.001 });
  hiss((0.04 + 0.04 * s) * rand(0.8, 1.25), 0.65 * K.smack * v, 'bandpass', wob(K.smackF * pitch, 0.15), wob(K.smackF * 0.55, 0.2), at, { ...o, Q: rand(0.6, 1.2), attack: 0.002 });   // the smack
  hiss((0.08 + 0.12 * s) * K.bodyLen * rand(0.85, 1.2), Math.min(1.2, 0.55 * s * K.body) * v, 'lowpass', wob(700 * pitch, 0.15), 110, at + 0.002 + flam, { ...o, brown: true });   // the body
  tone('sine', K.thudF * pitch * (1.1 - 0.12 * s), 40, (0.07 + 0.14 * s) * rand(0.85, 1.2), Math.min(1, 0.45 * s * K.thud) * v, at + 0.003 + flam, { ...o, attack: 0.003 });   // the thud
  if (K.crack) hiss(rand(0.015, 0.03), 0.45 * v, 'bandpass', rand(2800, 4200), rand(2000, 3000), at + rand(0.004, 0.012), { ...o, Q: 3, attack: 0.001 });   // a crack
  if (K.knock) tone('triangle', rand(180, 260) * pitch, rand(140, 180), rand(0.05, 0.09), 0.35 * v, at + 0.002, o);        // a hollow knock
}
const SFX = {
  // a button: a little plastic click
  click() { hiss(0.006, 0.25, 'highpass', 3500, 3000, 0, { attack: 0.0005 }); hiss(0.01, 0.15, 'bandpass', 1800, 1500, 0.035, { Q: 2, attack: 0.0005 }); },
  // a hit landing: harder hits, heavier sound
  hit(tier, pos) { impact(tier === 'small' ? 0.55 : tier === 'mid' ? 1 : 1.5, 0, nearYou(pos), sideOf(pos)); },
  // slammed into a tree or a boulder: a heavy body hit, and the crunch and knock of whatever they hit
  slam(pos) {
    const v = nearYou(pos), pan = sideOf(pos);
    impact(1.6, 0, v, pan);
    const out = AC.createStereoPanner(); out.pan.value = pan; out.connect(hitBus);
    hiss(0.12, 0.45 * v, 'bandpass', wob(320), 240, 0.01, { out, Q: 3 });                     // the knock
    hiss(0.25, 0.3 * v, 'lowpass', 2500, 300, 0.015, { out });                                // the crunch
  },
  // a punch or a kick on something that isn't a fighter: a tree or boulder (a hard, woody thwack), a rock you
  // can pick up (a duller knock), or the ground (a dull thud and a little dirt)
  thing(what, pos, kick) {
    const v = nearYou(pos), pan = sideOf(pos), out = AC.createStereoPanner(); out.pan.value = pan; out.connect(hitBus);
    if (what === 'ground') {
      tone('sine', wob(90), 38, 0.2, 0.7 * v, 0, { out });
      hiss(0.16, 0.45 * v, 'lowpass', wob(900), 150, 0, { out, brown: true });
      hiss(0.1, 0.12 * v, 'bandpass', 2500, 1500, 0.01, { out, Q: 0.8 });   // (the dirt)
      return;
    }
    impact(kick ? 0.8 : 0.6, 0, v * 0.7, pan, 'thwack');
    const f = what === 'tree' ? rand(230, 320) : rand(380, 520);
    hiss(what === 'tree' ? 0.14 : 0.08, 0.5 * v, 'bandpass', f, f * 0.8, 0.003, { out, Q: what === 'tree' ? 5 : 3 });
    tone('triangle', f * 0.9, f * 0.7, 0.07, 0.3 * v, 0.003, { out });
  },
  // the ground pound landing: a huge thud that shakes the island
  pound() {
    const out = hitBus;
    tone('sine', 85, 28, 0.6, 1, 0, { out });
    hiss(0.5, 0.7, 'lowpass', 1500, 80, 0, { out, brown: true });
    hiss(0.25, 0.3, 'lowpass', 3500, 400, 0.005, { out });
  },
  // a bomb or a grenade going off: a deep boom, a roar of noise, and a crack on top (s: how big)
  boom(pos, s = 1) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    tone('sine', 70, 24, 0.9 * s, 1.1 * v, 0, { out });
    hiss(0.9 * s, 0.9 * v, 'lowpass', 1800, 60, 0, { out, brown: true });
    hiss(0.35, 0.5 * v, 'bandpass', 1200, 300, 0.005, { out, Q: 0.7 });
    hiss(0.03, 0.5 * v, 'highpass', 3000, 2000, 0, { out, attack: 0.001 });
  },
  // the grenade launcher: a hollow FOOMP
  launch(pos) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    tone('sine', 220, 70, 0.16, 0.7 * v, 0, { out });
    hiss(0.12, 0.4 * v, 'lowpass', 1500, 200, 0, { out, brown: true });
  },
  // a fuse lighting: a fizz
  fuse(pos) { const v = nearYou(pos); hiss(0.5, 0.25 * v, 'highpass', 5000, 3500, 0, { out: hitBus }); },
  // a combo: one more, even heavier blow right on top of the hit, and a sharp crack
  combo() { impact(1.6, 0.025, 0.8, 0, Math.random() < 0.5 ? 'body' : 'crunch'); hiss(0.03, 0.4, 'highpass', 3000, 2000, 0.025, { out: hitBus, attack: 0.001 }); },
  // ---- building (see build.js)
  // welded on: a zap and a clank
  weld(pos) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    hiss(0.09, 0.3 * v, 'bandpass', wob(3800), 2600, 0, { out, Q: 4, attack: 0.002 });
    tone('square', wob(1500), 700, 0.07, 0.05 * v, 0, { out, lp: 3000 });
    for (const [f, d, g] of [[wob(560, 0.05), 0.22, 0.32], [1460, 0.12, 0.12], [2310, 0.08, 0.06]]) tone('triangle', f, f * 0.97, d, g * v, 0.05, { out });
    tone('sine', 140, 70, 0.1, 0.35 * v, 0.05, { out });
  },
  // pried off: a creak, and a pop
  pry(pos) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    tone('sawtooth', wob(170), 115, 0.24, 0.12 * v, 0, { out, lp: 900, vib: 28, vibAmt: 9, attack: 0.03 });
    hiss(0.05, 0.4 * v, 'bandpass', 1400, 900, 0.22, { out, Q: 2 });
    tone('sine', 300, 120, 0.08, 0.3 * v, 0.22, { out });
  },
  // a thrown thing smashed to bits: splintering wood, or a crumpling, clanging metal one
  smash(pos, metal) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    tone('sine', 110, 40, 0.25, 0.7 * v, 0, { out });
    hiss(0.3, 0.5 * v, 'lowpass', 2400, 200, 0, { out, brown: true });
    if (metal) for (const [f, g] of [[wob(380), 0.25], [wob(1010), 0.12], [wob(1730), 0.08], [wob(2620), 0.05]]) tone('triangle', f, f * 0.98, rand(0.5, 0.8), g * v, 0.004, { out });
    else for (let i = 0; i < 5; i++) hiss(rand(0.03, 0.07), rand(0.3, 0.5) * v, 'bandpass', rand(1200, 3200), rand(700, 1400), i * rand(0.02, 0.04), { out, Q: rand(2, 5), attack: 0.001 });   // (crack, crack, crunch...)
  },
  // ---- the gadgets (see gadgets.js)
  // a balloon: POP
  pop(pos) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    hiss(0.04, 0.9 * v, 'highpass', 1800, 900, 0, { out, attack: 0.0005 });
    tone('sine', 700, 180, 0.07, 0.5 * v, 0, { out });
    hiss(0.25, 0.08 * v, 'bandpass', 2500, 1200, 0.02, { out, Q: 1 });
  },
  // a balloon blowing up: a rising whoosh and a rubbery squeak
  inflate(pos) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    hiss(0.55, 0.25 * v, 'bandpass', 400, 2200, 0, { out, Q: 2.5, attack: 0.08 });
    tone('sine', wob(420), wob(980), 0.5, 0.1 * v, 0.05, { out, vib: 14, vibAmt: 25, attack: 0.05 });
  },
  // a fan switched on (spinning up) or off (winding down)
  fan(pos, on) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    hiss(0.006, 0.3 * v, 'highpass', 3000, 2500, 0, { out, attack: 0.0005 });
    tone('triangle', on ? 90 : 260, on ? 260 : 70, 0.6, 0.15 * v, 0.01, { out, lp: 1200, attack: 0.05 });
    hiss(0.6, 0.12 * v, 'bandpass', on ? 500 : 1400, on ? 1400 : 400, 0.01, { out, Q: 1.5, attack: 0.1 });
  },
  // a fan that's on: a steady breezy hum
  whirr(pos) {
    const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    hiss(0.55, 0.08 * v, 'bandpass', wob(1100, 0.1), 1000, 0, { out, Q: 1.2, attack: 0.15 });
    tone('triangle', 260, 258, 0.55, 0.04 * v, 0, { out, lp: 900, attack: 0.15 });
  },
  // ---- the disasters (see disasters.js)
  // a disaster's starting: a siren, wailing up and down twice
  alarm() { for (let i = 0; i < 2; i++) { tone('sawtooth', 520, 880, 0.45, 0.16, i * 0.9, { out: hitBus }); tone('sawtooth', 880, 520, 0.45, 0.16, i * 0.9 + 0.45, { out: hitBus }); } },
  // the air-raid siren (the nuke): a long, loud wail rising and falling
  siren() { for (const d of [1, 1.006]) { tone('sawtooth', 300 * d, 760 * d, 0.9, 0.12, 0, { out: hitBus, lp: 2200, attack: 0.15 }); tone('sawtooth', 760 * d, 300 * d, 0.9, 0.12, 0.9, { out: hitBus, lp: 2200 }); } },
  // the last seconds before it starts: a tick
  tick() { tone('square', 1300, 1250, 0.05, 0.12, 0, { out: hitBus }); },
  // you're out: a sad slide down
  dead() { tone('triangle', 520, 130, 0.9, 0.35, 0, { out: hitBus }); tone('triangle', 390, 98, 0.9, 0.2, 0.08, { out: hitBus }); },
  // the roar of a great wave, a twister or a gust (v: how loud: how near it is)
  roar(pos, v = 1) {
    const out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus);
    hiss(0.7, 0.35 * v, 'lowpass', wob(700, 0.2), 300, 0, { out, brown: true, attack: 0.2 });
    hiss(0.6, 0.12 * v, 'bandpass', wob(1600, 0.3), 900, 0.05, { out, Q: 0.6, attack: 0.2 });
  },
  // a meteor screaming down
  whoosh(pos) { const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus); hiss(1.3, 0.35 * v, 'bandpass', 3500, 400, 0, { out, Q: 1.5, attack: 0.9 }); },
  // thunder: a sharp crack close by, a long low rumble further off (d: how far away it struck)
  thunder(pos, d = 10) {
    const out = AC.createStereoPanner(), near = clamp(1 - d / 40, 0.15, 1), delay = Math.min(0.6, d / 80);
    out.pan.value = sideOf(pos); out.connect(hitBus);
    hiss(0.08, 0.9 * near, 'highpass', 2500, 1500, delay, { out, attack: 0.001 });
    hiss(1.8, 0.8 * (0.4 + near * 0.6), 'lowpass', 900, 60, delay + 0.03, { out, brown: true });
    tone('sine', 60, 30, 1.6, 0.5 * near, delay, { out });
  },
  // the ground rumbling (s: how hard it's shaking)
  rumble(s = 1) { if (s < 0.05) return; hiss(0.7, 0.5 * clamp(s, 0, 1), 'lowpass', 160, 60, 0, { out: hitBus, brown: true, attack: 0.15 }); },
  // the ground cracking open
  crack(pos) { const v = nearYou(pos), out = AC.createStereoPanner(); out.pan.value = sideOf(pos); out.connect(hitBus); hiss(0.15, 0.7 * v, 'bandpass', 1400, 600, 0, { out, Q: 1.2, attack: 0.002 }); hiss(0.9, 0.7 * v, 'lowpass', 600, 50, 0.04, { out, brown: true }); tone('sine', 70, 25, 0.8, 0.8 * v, 0, { out }); },
};
// (each sound by name, if sound's on: sfx('hit', 'big', pos))
// (online, the other player hears yours too: hitting trees, rocks and the ground, ground pounds, combos, slams.
// Your hits on each other they hear anyway: each computer makes the sound of a hit landing)
const SHARED_SFX = ['thing', 'slam'];
function sfx(name, ...args) {
  if (typeof NET !== 'undefined' && NET.ready && !sfx.remote && SHARED_SFX.includes(name)) netSend({ t: 'sfx', n: name, a: args.map(a => a && a.isVector3 ? { v: a.toArray().map(r3) } : a) });
  if (AC && SND.sfx && AC.state === 'running') SFX[name](...args);
}

// every button clicks
addEventListener('click', e => { if (e.target.closest && e.target.closest('button')) sfx('click'); }, true);

// ---------------------------------------------------------------- the music
// Five songs, all written out here as notes and played live (nothing's recorded). Sunny island music:
//   MENU    on the title screen: slow and dreamy, a marimba rippling up and down
//   SUNNY   C major, a calypso bounce: ukulele strums, a steel drum tune, shakers
//   BREEZE  F major, laid back: off-beat strums, a lazy bass
//   PICNIC  G major, quick and happy: a skipping strum, woodblocks
//   STORM   while a disaster's going on: D minor, fast: stabbing strings, big toms, a brass tune
// The three sunny ones take turns, a new one each round. Pause and the drums and the tune drop out till you're back.
// Each song: bpm; chords (each bar's: [root note, 'M' major / 'm' minor]; 60 is middle C); strum (the ukulele in a
// bar: x a strum, a down-up 'u'); bass ('r' the root, 'f' the fifth, 'o' the octave); kick / rim / shake (the
// drums); tune (each bar: [step, note, how many steps long]); tuneEvery (every time round, or every other);
// inst: what plays the tune ('steel', 'marimba' or 'brass').
const SONGS = {
  menu: { bpm: 92, chords: [[48, 'M'], [45, 'm'], [41, 'M'], [43, 'M']], arp: true, bass: 'r.......f.......', kick: '................', rim: '................', shake: '..x...x...x...x.', inst: 'steel', tuneEvery: 2,
    tune: [[[0, 76, 6], [6, 74, 2], [8, 72, 8]], [[0, 72, 6], [6, 76, 2], [8, 81, 8]], [[0, 81, 6], [6, 79, 2], [8, 77, 8]], [[0, 74, 8], [8, 79, 8]]] },
  sunny: { bpm: 112, chords: [[48, 'M'], [41, 'M'], [43, 'M'], [48, 'M'], [45, 'm'], [41, 'M'], [43, 'M'], [43, 'M']], strum: 'x..x..x.x.u.x.u.', bass: 'r..f..r.r..f..o.',
    kick: 'x.......x.......', rim: '....x.......x...', shake: 'x.xxx.xxx.xxx.xx', inst: 'steel', tuneEvery: 1,
    tune: [[[0, 72, 2], [2, 76, 2], [4, 79, 4], [8, 76, 2], [10, 79, 2], [12, 81, 4]], [[0, 81, 2], [2, 79, 2], [4, 77, 2], [6, 76, 2], [8, 77, 4], [12, 72, 4]],
      [[0, 74, 2], [2, 76, 2], [4, 79, 2], [6, 83, 2], [8, 81, 4], [12, 79, 4]], [[0, 76, 4], [4, 74, 2], [6, 72, 2], [8, 72, 8]],
      [[0, 76, 2], [2, 72, 2], [4, 69, 4], [8, 72, 2], [10, 76, 2], [12, 81, 4]], [[0, 79, 2], [2, 77, 2], [4, 76, 2], [6, 74, 2], [8, 72, 4], [12, 69, 4]],
      [[0, 71, 2], [2, 74, 2], [4, 79, 4], [8, 77, 2], [10, 74, 2], [12, 71, 4]], [[0, 74, 8], [8, 79, 8]]] },
  breeze: { bpm: 100, chords: [[41, 'M'], [46, 'M'], [48, 'M'], [41, 'M'], [50, 'm'], [46, 'M'], [48, 'M'], [48, 'M']], strum: '..x...x...x...x.', bass: 'r.....f.r...o...',
    kick: 'x.......x.......', rim: '....x.......x...', shake: '..x...x...x...x.', inst: 'marimba', tuneEvery: 2,
    tune: [[[0, 69, 3], [3, 72, 3], [6, 77, 2], [8, 76, 2], [10, 74, 2], [12, 72, 4]], [[0, 74, 4], [4, 72, 2], [6, 70, 2], [8, 69, 4], [12, 67, 4]],
      [[0, 67, 2], [2, 69, 2], [4, 72, 4], [8, 76, 4], [12, 74, 4]], [[0, 72, 6], [6, 69, 2], [8, 65, 8]],
      [[0, 69, 2], [2, 72, 2], [4, 74, 4], [8, 77, 4], [12, 74, 4]], [[0, 77, 3], [3, 74, 3], [6, 70, 2], [8, 72, 4], [12, 74, 4]],
      [[0, 76, 2], [2, 74, 2], [4, 72, 2], [6, 70, 2], [8, 67, 4], [12, 72, 4]], [[0, 72, 8], [8, 76, 8]]] },
  picnic: { bpm: 124, chords: [[43, 'M'], [48, 'M'], [50, 'M'], [43, 'M'], [40, 'm'], [48, 'M'], [50, 'M'], [50, 'M']], strum: 'x.u.x.u.x.u.x.u.', bass: 'r...f...r...f.o.',
    kick: 'x...x...x...x...', rim: '....x.......x..x', shake: 'xxxxxxxxxxxxxxxx', block: '..x.....x.x.....', inst: 'steel', tuneEvery: 1,
    tune: [[[0, 79, 2], [2, 78, 1], [3, 79, 1], [4, 74, 4], [8, 71, 2], [10, 74, 2], [12, 79, 4]], [[0, 76, 2], [2, 79, 2], [4, 76, 2], [6, 72, 2], [8, 76, 4], [12, 74, 4]],
      [[0, 74, 2], [2, 78, 2], [4, 81, 4], [8, 78, 2], [10, 74, 2], [12, 69, 4]], [[0, 71, 4], [4, 74, 4], [8, 79, 8]],
      [[0, 76, 2], [2, 74, 2], [4, 71, 4], [8, 67, 2], [10, 71, 2], [12, 76, 4]], [[0, 72, 3], [3, 76, 3], [6, 79, 2], [8, 76, 4], [12, 72, 4]],
      [[0, 74, 2], [2, 76, 2], [4, 78, 2], [6, 81, 2], [8, 78, 4], [12, 74, 4]], [[0, 78, 8], [8, 74, 8]]] },
  storm: { bpm: 138, chords: [[50, 'm'], [50, 'm'], [46, 'M'], [45, 'M'], [50, 'm'], [41, 'M'], [43, 'm'], [45, 'M']], strings: true, bass: 'r.r.r.r.r.r.f.f.',
    kick: 'x..x..x...x.x...', rim: '....x.......x...', fill: '....x.......xxxx', shake: 'x.x.x.x.x.x.x.x.', toms: true, inst: 'brass', tuneEvery: 1,
    tune: [[[0, 74, 4], [4, 77, 4], [8, 81, 6], [14, 79, 2]], [[0, 77, 4], [4, 76, 4], [8, 74, 8]], [[0, 70, 4], [4, 74, 4], [8, 77, 4], [12, 74, 4]], [[0, 73, 4], [4, 76, 4], [8, 81, 8]],
      [[0, 81, 2], [2, 79, 2], [4, 77, 2], [6, 76, 2], [8, 74, 4], [12, 77, 4]], [[0, 72, 4], [4, 77, 4], [8, 81, 4], [12, 84, 4]], [[0, 82, 4], [4, 81, 2], [6, 79, 2], [8, 77, 4], [12, 74, 4]], [[0, 73, 8], [8, 76, 4], [12, 73, 4]]] },
};
const ISLAND_SONGS = ['sunny', 'breeze', 'picnic'];
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
const MUS = { song: 'menu', step: 0, next: 0 };
// which song should be on right now
function wantSong() {
  if (typeof started === 'undefined' || !started) return 'menu';
  if (ROUND.phase === 'disaster') return 'storm';   // (a disaster: the fast, stormy one. See disasters.js)
  return ISLAND_SONGS[ROUND.n % ISLAND_SONGS.length];
}
function musicTick() {
  if (!AC || AC.state !== 'running') return;
  if (!SND.music) { MUS.next = 0; return; }
  if (MUS.next < AC.currentTime) MUS.next = AC.currentTime + 0.05;
  while (MUS.next < AC.currentTime + 0.15) {
    // (a new song starts at the top of a bar)
    if (MUS.step % 16 === 0) { const w = wantSong(); if (w !== MUS.song) { MUS.song = w; MUS.step = 0; } }
    const T = SONGS[MUS.song];
    playStep(T, MUS.step, MUS.next - AC.currentTime, typeof playing === 'undefined' || playing || MUS.song === 'menu');
    MUS.step++; MUS.next += 60 / T.bpm / 4;
  }
}
// the chord's notes, up in the ukulele's range
function chordNotes(root, q) {
  const out = [];
  for (const iv of [0, q === 'm' ? 3 : 4, 7, 12]) { let n = root + iv; while (n < 60) n += 12; while (n > 72) n -= 12; out.push(n); }
  return out.sort((a, b) => a - b);
}
// the instruments
const _mo = () => ({ out: musicOut });
function uke(notes, at, up, v = 1) {   // (a strum: the strings one after another, down or up)
  const ns = up ? [...notes].reverse() : notes;
  ns.forEach((n, k) => { tone('triangle', midi(n), midi(n), 0.32, 0.07 * v, at + k * 0.012, { ..._mo(), lp: 2600, attack: 0.002 }); tone('sine', midi(n) * 2, midi(n) * 2, 0.08, 0.02 * v, at + k * 0.012, _mo()); });
}
function marimba(n, at, len, v = 1) {
  tone('sine', midi(n), midi(n), Math.min(0.6, len + 0.25), 0.22 * v, at, { ..._mo(), attack: 0.002 });
  tone('sine', midi(n) * 4, midi(n) * 4, 0.05, 0.05 * v, at, { ..._mo(), attack: 0.001 });   // (the mallet's knock)
}
function steel(n, at, len, v = 1) {   // (a steel drum: a bright, ringing ping with a wobbly overtone)
  const d = Math.min(0.9, len + 0.3), f = midi(n);
  tone('sine', f, f, d, 0.16 * v, at, { ..._mo(), attack: 0.003 });
  tone('sine', f * 2.005, f * 2.005, d * 0.6, 0.07 * v, at, { ..._mo(), attack: 0.003 });
  tone('triangle', f * 3.01, f * 3.01, 0.12, 0.03 * v, at, { ..._mo(), attack: 0.002 });
}
function brass(n, at, len) {
  const d = len * 0.95, f = midi(n);
  tone('sawtooth', f, f, d, 0.07, at, { ..._mo(), lp: 1800, attack: 0.03, hold: d * 0.7, vib: 5, vibAmt: 3 });
  tone('sawtooth', f * 1.005, f * 1.005, d, 0.05, at, { ..._mo(), lp: 1400, attack: 0.04, hold: d * 0.7 });
}
// one sixteenth of a song (full: drums and the tune too)
function playStep(T, s, at, full) {
  const o = _mo(), STEP = 60 / T.bpm / 4, nb = T.chords.length;
  const bar = Math.floor(s / 16) % nb, i = s % 16, [root, q] = T.chords[bar], fourth = bar % 4 === 3, notes = chordNotes(root, q);
  // the chords: strummed, rippled up and down on a marimba, or stabbed out on strings
  if (T.strum && T.strum[i] !== '.') uke(notes, at, T.strum[i] === 'u', T.strum[i] === 'u' ? 0.7 : 1);
  if (T.arp && i % 2 === 0) { const k = i / 2 % 6, idx = k < 4 ? k : 6 - k; marimba(notes[idx] + 12, at, STEP * 2, 0.7); }
  if (T.strings) { const n = notes[[0, 0, 2, 0, 1, 0, 2, 3][i % 8]] - 12; tone('sawtooth', midi(n), midi(n), STEP * 0.7, 0.05, at, { ...o, lp: 1500, attack: 0.004 }); tone('sawtooth', midi(n + 12) * 1.003, midi(n + 12) * 1.003, STEP * 0.6, 0.025, at, { ...o, lp: 2000, attack: 0.004 }); }
  // the bass: round and soft
  const b = T.bass[i];
  if (b !== '.') { const n = root - 12 + (b === 'f' ? 7 : b === 'o' ? 12 : 0); tone('triangle', midi(n), midi(n), STEP * 1.8, 0.3, at, { ...o, lp: 700, attack: 0.004, hold: STEP }); }
  // shakers
  if (T.shake[i] === 'x') hiss(0.04, i % 4 === 2 ? 0.07 : 0.035, 'highpass', 7000, 6500, at, { ...o, attack: 0.004 });
  if (!full) return;
  // drums: a soft kick, a rim click (or a snare and toms, in the storm), woodblocks
  if (T.kick[i] === 'x') { tone('sine', T.toms ? 120 : 105, 48, T.toms ? 0.3 : 0.16, T.toms ? 0.8 : 0.55, at, o); }
  if ((fourth && T.fill || T.rim)[i] === 'x') {
    if (T.toms) { hiss(0.14, 0.3, 'highpass', 1800, 1300, at, { ...o, attack: 0.001 }); tone('triangle', 190, 160, 0.08, 0.3, at, o); if (fourth && i >= 12) tone('sine', 220 - (i - 12) * 30, 90, 0.2, 0.5, at, o); }
    else { hiss(0.03, 0.22, 'bandpass', 1900, 1700, at, { ...o, Q: 4, attack: 0.001 }); tone('triangle', 820, 780, 0.025, 0.12, at, o); }
  }
  if (T.block && T.block[i] === 'x') tone('sine', 1250, 1180, 0.05, 0.16, at, { ...o, attack: 0.001 });
  if (T.toms && s % (nb * 16) === 0) hiss(1.4, 0.14, 'highpass', 5000, 4000, at, { ...o, attack: 0.002 });   // (a crash at the top)
  // the tune
  if (Math.floor(s / (nb * 16)) % T.tuneEvery === T.tuneEvery - 1) for (const [st, n, len] of T.tune[bar % T.tune.length]) if (st === i) {
    if (T.inst === 'brass') brass(n, at, STEP * len); else if (T.inst === 'marimba') marimba(n, at, STEP * len); else steel(n, at, STEP * len);
  }
}

// ---------------------------------------------------------------- the SOUND and MUSIC buttons
function showSoundBtns() {
  $('sfxBtn').textContent = SND.sfx ? 'SOUND ON' : 'SOUND OFF';
  $('musicBtn').textContent = SND.music ? 'MUSIC ON' : 'MUSIC OFF';
  $('sfxBtn').classList.toggle('off', !SND.sfx); $('musicBtn').classList.toggle('off', !SND.music);
}
function toggleSound(k) {
  SND[k] = !SND[k];
  localStorage.setItem('ragdollSound', JSON.stringify(SND));
  setVolumes(); showSoundBtns();
}
$('sfxBtn').onclick = () => toggleSound('sfx');
$('musicBtn').onclick = () => toggleSound('music');
showSoundBtns();
