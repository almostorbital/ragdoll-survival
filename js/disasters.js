// The disasters. Each one has a name, a tip (shown as it starts), how long it lasts (dur, seconds), and make():
// what it does, worked out from a seed (a number), so that online every computer gets exactly the same one.
// What it does to you is worked out on your own computer (see hurt in rounds.js); the same disaster on your
// friends' computers does it to them.
//   TSUNAMI      the sea pulls back... then a towering wave rolls right over the island and floods it. Only
//                the highest ground (and what you've built up high) stays dry. Swept off the island, you're done.
//   METEORS      fireballs, and they're aimed at you. Each one's a huge blast that throws everything near it
//                (you included) a long way, and tears apart what's built. A roof over you takes the worst of it.
//   TORNADO      a twister that hunts you down (it takes turns: everyone gets chased), ripping your shelter
//                apart, sucking you up and flinging you out.
//   LIGHTNING    bolts at whoever's out in the open, the trees, and the tallest things built. Wood catches fire.
//   ZOMBIES      (zombies.js) they climb out of the sea and come for you. They can't climb, but they bash walls.
//   ACID RAIN, NUKE, LAVA FLOW (more-disasters.js)
//   HURRICANE    the sea rises, and great gusts throw anyone out in the open off their feet, toward the cliffs.
// None of them warns you. But in the calm before, everyone's told which one's coming (see rounds.js).
'use strict';
// a seeded random number maker: the same seed, the same numbers (mulberry32)
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// somewhere on the island, at least -pad in from the edge (using the seeded numbers)
function spotWith(r, pad = 0) {
  const I = ISLE;
  for (let k = 0; k < 80; k++) {
    const x = I.x0 + r() * (I.nx - 1) * I.cell, z = I.z0 + r() * (I.nz - 1) * I.cell;
    if (islandD(x, z) < pad) return [x, z];
  }
  return [0, 2];
}
// the middle of the island, and about how big it is
const ISLE_MID = { x: 0, z: 2, r: 20 };
function measureIsland() {
  let sx = 0, sz = 0, n = 0;
  for (const e of ISLE.edge) { sx += e[0]; sz += e[1]; n++; }
  if (!n) return;
  ISLE_MID.x = sx / n; ISLE_MID.z = sz / n;
  ISLE_MID.r = Math.max(...ISLE.edge.map(e => Math.hypot(e[0] - ISLE_MID.x, e[1] - ISLE_MID.z)));
}
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hip = () => body.pos[7];
// (you, if you're still in: is a point within r of you? how far?)
const youNear = (x, y, z, r) => ME.alive && Math.hypot(hip().x - x, hip().y - y, hip().z - z) < r;
// send your ragdoll flying: v is how fast, which way
function fling(v, dmgPct = 0) {
  if (!ME.alive) return;
  releaseHands();
  if (!body.limp) goLimp();
  for (let i = 0; i < 13; i++) body.prev[i].copy(body.pos[i]).addScaledVector(v, -H * (0.85 + Math.random() * 0.3));
  P.dmg += dmgPct;
}
// ...and a rock too
function flingProp(pr, v) {
  if (pr.held || pr.nailed || pr.gone) return;
  wake(pr);
  for (let k = 0; k < pr.pts.length; k++) pr.prev[k].copy(pr.pts[k]).addScaledVector(v, -H);
  pr.lastBy = null; pr.debris = 2;
}

// ---------------------------------------------------------------- things to draw
// a flat shape lying on the ground, following its bumps (a scorch mark, a warning ring, a crack)
function groundShape(geo, color, opacity = 1, lift = 0.04) {
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, Math.max(terrainH(x, z), groundAt(x, 30, z, 0)) + lift); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col(color), transparent: opacity < 1, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.renderOrder = 2;
  scene.add(m);
  return m;
}
function ringAt(x, z, r, color, width = 0.25) {
  const g = new THREE.RingGeometry(Math.max(0.01, r - width), r, 48, 1); g.rotateX(-Math.PI / 2); g.translate(x, 0, z);
  return groundShape(g, color, 0.9);
}
function discAt(x, z, r, color, opacity) {
  const g = new THREE.CircleGeometry(r, 32); g.rotateX(-Math.PI / 2); g.translate(x, 0, z);
  return groundShape(g, color, opacity, 0.03);
}
// (things a disaster leaves lying about: cleared away at the end of the round)
const LITTER = [];
const litter = m => (LITTER.push(m), m);
function clearLitter() { for (const m of LITTER) { scene.remove(m); m.geometry && m.geometry.dispose(); } LITTER.length = 0; clearShards(); }

// rain: streaks falling all round you (how hard: 0 to 1)
let rain = null;
function setRain(k, slant) {
  if (!rain) {
    const n = 700, g = new THREE.BufferGeometry(), p = new Float32Array(n * 6);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfe3ff, transparent: true, opacity: 0.55 }));
    rain.frustumCulled = false; rain.userData.d = Array.from({ length: n }, () => [rand(-20, 20), rand(0, 22), rand(-20, 20)]);
    scene.add(rain);
  }
  rain.userData.k = k; rain.userData.slant = slant || V3();
}
function drawRain(dt) {
  if (!rain) return;
  const k = rain.userData.k || 0;
  rain.visible = k > 0.02;
  if (!rain.visible) return;
  const p = rain.geometry.attributes.position.array, c = cam.target, sl = rain.userData.slant, n = Math.floor(rain.userData.d.length * k);
  rain.userData.d.forEach((d, i) => {
    d[1] -= dt * 26; d[0] += sl.x * dt; d[2] += sl.z * dt;
    if (d[1] < -2) { d[1] += 24; d[0] = rand(-20, 20); d[2] = rand(-20, 20); }
    const x = c.x + d[0], y = c.y + d[1], z = c.z + d[2], j = i * 6;
    if (i >= n) { p.fill(0, j, j + 6); return; }
    p[j] = x; p[j + 1] = y; p[j + 2] = z; p[j + 3] = x - sl.x * 0.04; p[j + 4] = y + 0.7; p[j + 5] = z - sl.z * 0.04;
  });
  rain.geometry.attributes.position.needsUpdate = true;
}
// how dark and stormy it is (0 to 1): the sky, the sea and the light
const HEMI = scene.children.find(o => o.isHemisphereLight);
const LIGHT = { dark: 0, want: 0, flash: 0 };
// each disaster's sky: [high up, down by the horizon, how much]
const SKY_LOOKS = {
  tsunami: [0x2e4a66, 0x86a4b4, 0.7],     // (grey-blue, a storm at sea)
  meteors: [0x2a1034, 0xff7a3a, 0.85],    // (a burning red dusk)
  tornado: [0x334234, 0x9cb488, 0.8],     // (that sickly green)
  hurricane: [0x22262e, 0x56606c, 0.85],  // (black storm)
  zombies: [0x1a1238, 0x8a4a8a, 0.85],    // (a purple night)
  acid: [0x283a0e, 0xb0d840, 0.75],       // (acid green)
  nuke: [0x5a3418, 0xffb060, 0.7],        // (a hazy orange)
  lava: [0x380a04, 0xff5a1a, 0.9],
  blizzard: [0x8c98aa, 0xe2e8f0, 0.9],   // (grey and white: a white-out)        // (red, lit from below)
};
const _skyT = col(0x000000), _skyL = col(0x000000), _cloudBase = col(0xffffff), _cloudE = col(0x8a9bb0);
const _snowFog = col(0xe8eef4);
function updateSkyLook(dt) {
  // (the sky turns to this disaster's colours, and back to blue after)
  const kinds = ROUND.phase === 'disaster' ? ROUND.kinds || [] : [], L = kinds.map(k => SKY_LOOKS[k]).find(Boolean);
  const kk = 1 - Math.exp(-1.2 * dt);
  if (L) { _skyT.setHex(L[0]); _skyL.setHex(L[1]); SKY_U.tintTop.value.lerp(_skyT, kk); SKY_U.tintLow.value.lerp(_skyL, kk); }
  SKY_U.tint.value += ((L ? L[2] : 0) - SKY_U.tint.value) * kk;
  const tk = SKY_U.tint.value;
  CLOUD_M.color.copy(_cloudBase).lerp(SKY_U.tintLow.value, tk * 0.6); CLOUD_M.emissive.copy(_cloudE).lerp(SKY_U.tintTop.value, tk * 0.7);
  LIGHT.dark += (LIGHT.want - LIGHT.dark) * (1 - Math.exp(-1.5 * dt));
  LIGHT.flash = Math.max(0, LIGHT.flash - dt * 4);
  SKY_U.dark.value = LIGHT.dark; SKY_U.flash.value = LIGHT.flash * 0.8;
  OCEAN_U.dark.value = Math.max(0, LIGHT.dark - LIGHT.flash);
  sun.intensity = 0.75 * (1 - LIGHT.dark * 0.7) + LIGHT.flash * 1.2;
  HEMI.intensity = 0.55 * (1 - LIGHT.dark * 0.35) + LIGHT.flash;
  scene.fog.color.copy(HORIZON).lerp(SKY_U.tintLow.value, tk * 0.75).lerp(col(0x55606e), LIGHT.dark * 0.8);
  scene.fog.far = 220 - LIGHT.dark * 110;
  if (SNOW.fog > 0) { scene.fog.color.lerp(_snowFog, SNOW.fog * 0.85); scene.fog.far = Math.max(48, scene.fog.far - SNOW.fog * 160); scene.fog.near = Math.min(60, scene.fog.far * 0.1 + 60 * (1 - SNOW.fog)); } else scene.fog.near = 60;   // (the blizzard: a white-out)
  OCEAN_U.fogColor.value = scene.fog.color; OCEAN_U.fogFar.value = scene.fog.far; OCEAN_U.fogNear.value = scene.fog.near;
}

// ---------------------------------------------------------------- the disasters
const DISASTERS = {};
// (which can happen together: two at once)
const DISASTER_PAIRS = {
  meteors: ['tornado', 'tsunami', 'zombies', 'acid'], tornado: ['meteors', 'acid'], zombies: ['meteors', 'hurricane', 'acid'],
  tsunami: ['meteors'], hurricane: ['meteors', 'zombies'], acid: ['tornado', 'zombies'],
};
function startDisaster(kind, seed, el) {
  const D = DISASTERS[kind].make(seeded(seed));
  D.kind = kind;
  return D;
}
function endDisasters() {
  for (const D of ROUND.D) D.end && D.end();
  ROUND.D = [];
  clearLitter();
  // (back to a calm, sunny day)
  SEA.level = SEA.base; SEA.ts = null; SEA.noShore = false; SEA.flow.set(0, 0, 0); SEA.waves = 1;
  WIND.state = 'calm'; WIND.boost = 1; WIND.t = Infinity;
  LIGHT.want = 0; setRain(0);
}
// the push of the disasters on a point (a tornado's winds), added into out (see envAccel in ocean.js)
function disasterAccel(p, v, float, out) {
  for (const D of ROUND.D) if (D.accel) D.accel(p, v, float, out);
}
// everyone still in, and where they are (in the same order on every computer)
function alivePlayers() {
  const list = [];
  if (ME.alive) list.push({ id: ME.id, pos: hip(), me: true });
  for (const [id, p] of NET.peers) if (p.alive !== false && p.F && p.F.rig.root.visible) list.push({ id, pos: p.F.B.pos[7] });
  return list.sort((a, b) => a.id < b.id ? -1 : 1);
}
// a number from 0 to 1 that's the same on every computer for the same i
const hash01 = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hipVel = out => out.subVectors(body.pos[7], body.prev[7]).divideScalar(H);
// how high the top of a box is
const boxTop = s => s.c.y + Math.abs(s.ax.y) * s.h.x + Math.abs(s.ay.y) * s.h.y + Math.abs(s.az.y) * s.h.z;

// ---------------------------------------------------------------- TSUNAMI
DISASTERS.tsunami = {
  name: 'TSUNAMI', dur: 42,
  prep: 'Build up high: a tower on top of a plateau. The flood goes right over even the highest plateau, and it drags you out to sea.',
  make(r) {
    // (the user's call: the flood goes over even the highest plateau, a couple of metres deep, so just getting up
    // there isn't enough. A tower on top of it (3 or 4 m) stays above it all; or hover over it on fans)
    const safe = MESAS.length ? Math.max(...MESAS.map(M => terrainH(M.x, M.z))) : 6;
    const a = r() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), H0 = safe - SEA.base + 2.6 + r() * 0.6, FLOOD = safe - SEA.base + 1.4 + r() * 0.4, salt = Math.floor(r() * 1000);
    let lastS = 1, roarT = 0;
    const passed = new Set();
    return {
      update(t, dt) {
        SEA.noShore = true;   // (no white foam at the land's edge, all through a tsunami: see ocean.js)
        // the sea pulls back...
        if (t < 8) { SEA.level = SEA.base - 2 * ease(0, 6, t); return; }
        SEA.level = SEA.base - 2 * (1 - ease(8, 11, t));
        // ...then the wave: it comes in from far out, rolls right across the island, and the flood behind it
        // slowly drains away, dragging everything back out to sea
        if (!SEA.ts) SEA.ts = { dx, dz, front: 0, h: H0, flood: FLOOD, tail: 1, push: 1, back: 0 };
        const T = SEA.ts;
        // (where its front is: worked out from the clock, so it's in the same place on everyone's screen)
        // (it starts far out, coming in fast, and slows as it nears: it gets to the island when it always did)
        T.front = ISLE_MID.x * dx + ISLE_MID.z * dz - ISLE_MID.r - 42 + 11 * (t - 8) - 95 * (1 - ease(8, 16, t));
        for (const pr of props) if (pr.sleep && pr.c.y < waterH(pr.c.x, pr.c.z)) wake(pr);   // (the flood picks up everything loose)
        T.tail = 1 - ease(28, 38, t); T.back = ease(27, 30, t) * (1 - ease(36, 40, t)); T.push = 1 - ease(25, 28, t);
        // (spray blowing off the white caps on its crest, near you)
        if (T.front > -999 && Math.random() < dt * 40) {
          const pd = rand(-22, 22), hx = hip().x, hz = hip().z, along0 = -hx * dz + hz * dx, al = along0 + pd;
          const x = dx * T.front - dz * al, z = dz * T.front + dx * al, y = waterH(x, z);
          if (y > SEA.base + 1) fxPart('puff', V3(x, y + 0.3, z), { life: rand(0.6, 1.1), vel: V3(dx * rand(4, 8), rand(2, 5), dz * rand(4, 8)), drag: 1.5, s0: rand(1.5, 3), s1: 0.3, spin: 0 });
        }
        if ((roarT -= dt) < 0) { roarT = 0.5; sfx('roar', V3(hip().x - dx * 8, 0, hip().z - dz * 8), Math.max(0.3, 1 - Math.abs(hip().x * dx + hip().z * dz - T.front) / 40)); }
        // (its face batters what's built down low, and tears a lot of it loose)
        props.forEach((pr, i) => {
          if (!pr.nailed || passed.has(i) || pr.c.x * dx + pr.c.z * dz - T.front > 1) return;
          passed.add(i);
          if (pr.c.y < waterH(pr.c.x, pr.c.z) - 0.4) batter(pr, 160 * (0.4 + hash01(i + salt)), V3(dx * 10, 3, dz * 10));   // (wood mostly goes; metal mostly holds)
        });
        // the wave's face reaching you: it smashes you flying (unless you're up above it, or hanging on)
        const s = hip().x * dx + hip().z * dz - T.front;
        if (ME.alive && lastS > 0 && s <= 0 && P.pos.y < waterH(P.pos.x, P.pos.z) - 0.4) {
          if (P.hang) { hurt(10, 'the tsunami'); FX.shake = 0.5; }
          else { fling(V3(dx * 20, 9, dz * 20), 35); hurt(25, 'the tsunami'); fxSplash(hip().clone().setY(waterH(hip().x, hip().z)), 4); FX.shake = 0.6; }
        }
        lastS = s;
      },
    };
  },
};

// ---------------------------------------------------------------- METEORS
DISASTERS.meteors = {
  name: 'METEOR SHOWER', dur: 40,
  prep: 'They\'re aimed at YOU. Get under a strong roof (metal\'s best) with walls round you, or keep moving!',
  make(r) {
    // a shower all over the island, worked out in advance...
    const list = [];
    for (let t = 3; t < 37; t += 0.9 + r() * 1.1) { const [x, z] = spotWith(r, 1); list.push({ t, x, z, R: 4.5 + r() * 1.5, a: r() * Math.PI * 2 }); }
    // ...and every few seconds, one for each of you: aimed where you're going (online, yours are sent to everyone)
    let mineT = 3, bigT = 10 + Math.random() * 4;
    const rockM = toonM({ color: col(0x5a4a44), emissive: col(0xff5a10), emissiveIntensity: 0.8 });
    const _v = V3(), _s0 = V3(), _g = V3();
    const D = {
      incoming(m) { list.push({ t: roundT() + m.at, x: m.x, z: m.z, R: m.R, a: m.a, big: !!m.big }); },
      update(t, dt) {
        if (ME.alive && t > 2 && t < 37) {
          mineT -= dt; bigT -= dt;
          if (mineT < 0 || bigT < 0) {
            const big = bigT < 0;
            const roofed = roofOver(body.pos[0]) ? 1.8 : 1;   // (under a roof, they have a harder time finding you)
            if (big) bigT = (8 + Math.random() * 5) * roofed; else mineT = (Math.max(0.9, 2.4 - t * 0.035) + Math.random() * 0.8) * roofed;
            const at = 1.5, v = hipVel(_v);
            const x = hip().x + v.x * at * 0.8 + rand(-1.2, 1.2), z = hip().z + v.z * at * 0.8 + rand(-1.2, 1.2);
            const M = { t: t + at, x, z, R: big ? 12 : 6.5, a: Math.random() * Math.PI * 2, big };
            list.push(M);
            netSend({ t: 'met', x: r3(x), z: r3(z), R: M.R, a: r3(M.a), big: big ? 1 : undefined, at });
          }
        }
        for (const M of list) {
          if (M.done) continue;
          const left = M.t - t;
          // the rock itself, falling at a slant, trailing fire
          if (left < 1.5 && !M.rock) {
            const z = M.big ? 2.6 : 1;
            M.rock = litter(outline(new THREE.Mesh(rockGeometry(z, z * 0.9, z), rockM), 0.05)); scene.add(M.rock);
            if (youNear(M.x, hip().y, M.z, 40)) sfx('whoosh', V3(M.x, 0, M.z));
          }
          if (!M.rock) continue;
          const k = clamp(left / 1.5, 0, 1), gy = Math.max(terrainH(M.x, M.z), SEA.level);
          _g.set(M.x, gy, M.z); _s0.set(M.x + Math.cos(M.a) * 30, gy + 60, M.z + Math.sin(M.a) * 30);
          M.rock.position.lerpVectors(_g, _s0, k);
          M.rock.rotation.x += dt * 5; M.rock.rotation.z += dt * 3;
          if (Math.random() < dt * 40) fxPart('fire', M.rock.position, { life: 0.5, s0: M.big ? 3.5 : 1.4, s1: 0.3, fade: true, color: Math.random() < 0.5 ? 0xff8a1a : 0xffd23a });
          // (it hits whatever's in its way first: a roof, a wall, a boulder)
          const inWay = firstInWay(_s0, _g);
          if (left <= 0 || (inWay && 1 - k >= inWay[1])) {
            M.done = true; scene.remove(M.rock);
            const hitIt = inWay && 1 - k >= inWay[1];
            boom(M, hitIt ? _s0.clone().lerp(_g, inWay[1]) : V3(M.x, gy + 0.3, M.z), hitIt ? inWay[0] : null);
          }
        }
      },
    };
    return D;
    // it lands: a huge blast (fire, rocks and dirt everywhere), and everything near it goes flying
    function boom(M, at, hitThing) {
      const R = M.R, s = R / 5;
      fxExplosion(at, s); zombieBlast(at, R);
      // (and the rock itself shatters: chunks of it everywhere, glowing hot)
      fxShards(at, M.big ? 2.2 : 1, V3(Math.cos(M.a), 2, Math.sin(M.a)).normalize());
      if (waterH(at.x, at.z) > at.y - 0.5) fxSplash(at, 4 * s);
      const d = hip().distanceTo(at);
      FX.shake = Math.max(FX.shake, clamp(1 - d / 50, 0, 1) * 0.8 * s);
      sfx('boom', at, M.big ? 2 : 1.3);
      // you: blown away, and hurt (a direct hit's the end of you). Something solid between you and the blast
      // takes most of it
      // (looked at from just above where it hit, on the side it came from: is there something in the way?)
      const from = at.clone().addScaledVector(V3(Math.cos(M.a) * 30, 60, Math.sin(M.a) * 30).normalize(), 0.45);
      if (ME.alive && d < R) {
        const k = 1 - d / R, shield = firstInWay(from, hip()) ? (M.big ? 0.35 : 0.12) : 1;
        const out = V3(hip().x - at.x, 0, hip().z - at.z); if (out.lengthSq() < 1e-4) out.set(1, 0, 0); out.normalize();
        // (sheltered from it: it shakes you up, but you stay on your feet)
        if (shield === 1) { P.seat = null; fling(out.multiplyScalar((12 + 26 * k) * shield).setY((10 + 18 * k) * shield), 40 * k * shield); }
        else FX.shake = Math.max(FX.shake, 0.6);
        hurt(d < 1.4 && shield === 1 ? 100 : (18 + 90 * k * k) * shield, 'a meteor');
      }
      // what's built nearby: battered (what it hit, worst), and loose bits torn off; everything loose goes flying
      for (const pr of props) {
        if (!(pr.nailed || pr.group)) continue;
        const pd = pr.c.distanceTo(at);
        if (pd < R * 0.5) batter(pr, (M.big ? 150 : 45) * (1 - pd / (R * 0.5)) + (pr === hitThing ? (M.big ? 60 : 25) : 0), V3(pr.c.x - at.x, 4, pr.c.z - at.z).normalize().multiplyScalar(8));
      }
      for (const pr of props) {
        const pd = pr.c.distanceTo(at);
        if (pd > R * 1.3) continue;
        const k = 1 - pd / (R * 1.3), o = V3(pr.c.x - at.x, 0, pr.c.z - at.z).normalize(), heavy = Math.sqrt(Math.max(1, pr.mass / 2));
        flingProp(pr, o.multiplyScalar((6 + 18 * k) / heavy).setY((7 + 14 * k) / heavy));
        if (pd < R * 0.35) ignite(pr);
      }
      for (const T of TREES) if (Math.hypot(T.x - at.x, T.z - at.z) < R * 0.4) ignite(T);
    }
  },
};

// ---------------------------------------------------------------- TORNADO
DISASTERS.tornado = {
  name: 'TORNADO', dur: 42,
  prep: 'It hunts you down and rips buildings apart. Build thick walls (metal holds best)... or be ready to run.',
  make(r) {
    // either one huge twister, or three smaller, quicker ones at once (the same for everyone: it's from r)
    const big = r() < 0.5, n = big ? 1 : 3, scale = big ? 1.75 : 0.7;
    const T = []; for (let i = 0; i < n; i++) T.push(makeTwister(r, scale, i));
    return {
      update(t, dt) { for (const w of T) w.update(t, dt); },
      accel(p, v, float, out) { for (const w of T) w.accel(p, v, float, out); },
    };
  },
};
// (a colour part way from a to b, mixed as it looks, not as light adds up: so half way looks half way)
function shadeHex(a, b, k) {
  let o = 0;
  for (const s of [16, 8, 0]) o |= Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s;
  return o;
}
// one twister (S: how big; 1 is the usual)
function makeTwister(r, S, idx) {
  const from = r() * Math.PI * 2, salt = r() * 100 + idx * 37;
  const C = V3(ISLE_MID.x + Math.cos(from) * (ISLE_MID.r + 30), 0, ISLE_MID.z + Math.sin(from) * (ISLE_MID.r + 30));
  const _o = V3(), _v = V3();
  // the twister: a cartoon funnel, bending and swaying, its bands of wind spiralling up it. Two shells (an
  // outer pale one, an inner dark one), a dark storm cloud on top with lightning in it, a skirt of dust whirling
  // round its foot, and wreckage flying round it. (The bend: the same in the shader and here, so the cloud and
  // the wreckage follow it)
  const TW_H = 36, twister = new THREE.Group();
  const bend = (y, t, o) => { const k = Math.pow(y / TW_H, 1.5) * 4.5; return o.set(Math.sin(y * 0.09 + t * 0.7 + salt) * k, 0, Math.cos(y * 0.07 + t * 0.5 + salt) * k); };
  const twU = { time: { value: 0 }, salt: { value: salt } };
  const twMat = (c1, c2, op, spd, n) => new THREE.ShaderMaterial({
    uniforms: { time: twU.time, salt: twU.salt, c1: { value: col(c1) }, c2: { value: col(c2) }, op: { value: op }, spd: { value: spd }, n: { value: n } },
    vertexShader: `uniform float time, salt; varying vec2 vUv; varying float vSide;
      void main() { vUv = uv; vec3 p = position; float k = pow(max(p.y, 0.0) / ${TW_H.toFixed(1)}, 1.5) * 4.5;
        p.x += sin(p.y * 0.09 + time * 0.7 + salt) * k; p.z += cos(p.y * 0.07 + time * 0.5 + salt) * k;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vSide = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 c1, c2; uniform float op, spd, n, time; varying vec2 vUv; varying float vSide;
      void main() {
        float s = fract(vUv.x * n + vUv.y * 2.5 - time * spd), band = step(0.45, s) * (1.0 - step(0.8, s));
        float s2 = fract(vUv.x * n * 2.0 - vUv.y * 1.5 - time * spd * 1.7), band2 = step(0.7, s2) * (1.0 - step(0.85, s2));   // (thin streaks the other way)
        float rim = 1.0 - vSide;   // (its edges, seen side on: darker and thicker, like an outline)
        vec3 c = mix(c1, c2, band * 0.7 + rim * 0.3 + (1.0 - vUv.y) * 0.15);
        c = mix(c, vec3(1.0), band2 * 0.25);
        gl_FragColor = vec4(c, 1.0); }`,
    side: THREE.DoubleSide,   // (solid, not see-through: the user's call, a cartoon twister)
  });
  // (its outline: a dark shell just outside it, only its inside drawn, like everything else's outline)
  const twLine = new THREE.ShaderMaterial({
    uniforms: { time: twU.time, salt: twU.salt },
    vertexShader: `uniform float time, salt;
      void main() { vec3 p = position; float k = pow(max(p.y, 0.0) / ${TW_H.toFixed(1)}, 1.5) * 4.5;
        p.x += sin(p.y * 0.09 + time * 0.7 + salt) * k; p.z += cos(p.y * 0.07 + time * 0.5 + salt) * k;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `void main() { gl_FragColor = vec4(0.12, 0.12, 0.15, 1.0); }`,
    side: THREE.BackSide,
  });
  // [colour, its stripes, how solid, how fast its stripes go up, how many, its radius at the foot, how much it widens]
  // (the funnel: a stack of grey rings, one over another, wide at the top and smaller and smaller down to the
  // ground: the user's call. Each spins round (its light and dark stripes show it), tilts and sways a little,
  // and follows the funnel's bend. Outlined, like everything)
  const rOf = y => 0.9 + Math.pow(y / TW_H, 1.6) * 12.5;
  const RINGS = [];
  const NR = 24, gap = (TW_H - 2) / (NR - 1);
  for (let i = 0; i < NR; i++) {
    const y = 0.8 + i * gap, R0 = rOf(y), tube = Math.max(gap * 0.6, 0.3 + R0 * 0.1);   // (fat enough that each one touches the next: no gaps)
    const g = new THREE.TorusGeometry(R0, tube, 10, Math.max(24, Math.round(R0 * 8))).rotateX(Math.PI / 2);
    // (stripes round it, light and dark, so you can see it spin)
    const pc = g.attributes.position, cc = new Float32Array(pc.count * 3);
    for (let v = 0; v < pc.count; v++) { const a = Math.atan2(pc.getZ(v), pc.getX(v)), k = Math.sin(a * 6) > 0 ? 1 : 0.8; cc[v * 3] = k; cc[v * 3 + 1] = k; cc[v * 3 + 2] = k * 1.03; }
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const sh = i / (NR - 1), m = outline(new THREE.Mesh(g, toonM({ color: col(shadeHex(0x2a2c33, 0xeef0f4, Math.pow(sh, 1.3))), vertexColors: true })), 0.12 + tube * 0.12);   // (dark at the bottom, lighter and lighter up to the top)
    m.material.fog = false;   // (the haze far off would wash its dark bottom out pale)
    m.castShadow = true; m.frustumCulled = false; twister.add(m);
    RINGS.push({ m, y, sp: (3.2 - i / (NR - 1) * 1.6) * (i % 2 ? 1 : 1.15), wob: rand(0, 6.28) });
  }
  const _pb = V3();
  function swirlPuffs(t, dt) {
    for (const R of RINGS) {
      bend(R.y, t, _pb);
      R.m.position.set(_pb.x, R.y, _pb.z);
      R.m.rotation.set(Math.sin(t * 1.4 + R.y * 0.2) * 0.02, R.m.rotation.y + dt * R.sp, Math.cos(t * 1.2 + R.y * 0.2) * 0.02, 'YXZ');   // (the slightest tilt: together, so they stay touching)
    }
  }
  const skirt = new THREE.Group();   // (no skirt any more: kept so the rest still turns it)
  // (the storm cloud it hangs from: dark, flattened lumps, lightning flickering in it)
  const cap = new THREE.Group(), capM = toonM({ color: col(0x3e3a46), emissive: col(0xbfd8ff), emissiveIntensity: 0 });
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, d = i ? rand(8, 17) : 0, b = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(6, 10), 1), capM); b.position.set(Math.cos(a) * d, rand(-1.5, 2), Math.sin(a) * d); b.scale.y = 0.45; cap.add(b); }
  cap.position.y = TW_H; cap.visible = false; twister.add(cap);   // (no clouds on it: the user's call)
  const junk = [];   // (no wreckage whirling round it: the user's call)
  twister.scale.setScalar(S);
  const _bo = V3();
  scene.add(litter(twister));
  // (where it touches down on the sea: the water churned into a whirlpool round its foot, spinning, so it's in the
  // water rather than sitting on top of it. The user's call)
  const poolU = { t: { value: 0 } };
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: poolU, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; varying vec2 vP;
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x);
        float sp = sin(a * 3.0 + r * 13.0 - t * 9.0) + 0.5 * sin(a * 5.0 - r * 7.0 - t * 6.0);
        vec3 c = mix(vec3(0.05, 0.3, 0.55), vec3(0.9, 0.96, 1.0), step(0.95, sp));   // (dark churned water, white streaks spiralling in)
        c = mix(c, vec3(0.9, 0.96, 1.0), 1.0 - smoothstep(0.0, 0.2, r));              // (white water right at its foot)
        gl_FragColor = vec4(c, (1.0 - smoothstep(0.55, 1.0, r)) * 0.9);
      }`,
  }));
  pool.renderOrder = 2; pool.frustumCulled = false; scene.add(litter(pool));
  const _tg = V3();
  let roarT = 0, target = null, win = -1, boltT = rand(1, 3);
  const R = Math.max(11, 14 * S), GRAB = Math.max(3.6, 4.2 * S), HIT = 7 * S, pace = S > 1 ? 0.85 : 1.15;
  return {
    update(t, dt) {
      // who it's after: everyone still in takes a turn of 11 seconds (the same on every computer)
      const live = alivePlayers(), w = Math.floor(t / 11);
      if (w !== win || !live.some(p => p.id === target)) { win = w; target = live.length ? live[Math.floor(hash01(w + salt) * live.length) % live.length].id : null; }
      const tp = live.find(p => p.id === target);
      // (it gets faster: by the end, as fast as you can run. And at the end it goes back out to sea. The small
      // ones weave about, so they don't all end up on the same spot)
      // (the small ones keep a bit apart while they're a way off, then come straight at you: before, they kept 5 m
      // off you and never got you)
      const dT = tp ? Math.hypot(tp.pos.x - C.x, tp.pos.z - C.z) : 99, off = S < 1 ? 5 * clamp((dT - 6) / 10, 0, 1) : 0, oa = idx * 2.1 + t * 0.4;
      const want = t > 37 || !tp ? _o.set(ISLE_MID.x + Math.cos(from + 2) * 90, 0, ISLE_MID.z + Math.sin(from + 2) * 90) : _o.set(tp.pos.x + Math.cos(oa) * off, 0, tp.pos.z + Math.sin(oa) * off);
      const speed = (3.6 + 3.2 * ease(6, 34, t)) * pace + (t > 37 ? 6 : 0);
      _v.set(want.x - C.x, 0, want.z - C.z);
      const dist = _v.length();
      if (dist > 0.2) C.addScaledVector(_v, Math.min(dist, speed * dt) / dist);
      C.x += Math.sin(t * 1.3 + salt) * dt * 2; C.z += Math.cos(t * 1.1 + salt) * dt * 2;
      const gy = terrainH(C.x, C.z);
      const wet = gy < SEA.level - 0.2;
      twister.position.set(C.x, Math.max(SEA.level, gy) - (wet ? 0.9 : 0.4) * S, C.z);   // (its foot down in the water, or the dirt)
      pool.visible = wet; poolU.t.value = t;
      if (wet) { pool.position.set(C.x, waterH(C.x, C.z) + 0.06, C.z); pool.scale.setScalar(5.5 * S); }
      // (and stuff thrown up round its foot as it spins: spray off the sea, dirt and grass off the land)
      if (Math.random() < dt * (wet ? 45 : 18)) {
        const a = rand(0, 6.28), rr = rand(0.6, 1.6) * S, x = C.x + Math.cos(a) * rr, z = C.z + Math.sin(a) * rr;
        _tg.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(rand(5, 9) * S).add(V3(Math.cos(a) * 2, rand(3, 7), Math.sin(a) * 2));
        fxPart(wet ? 'drop' : 'chunk', V3(x, (wet ? waterH(x, z) : gy) + 0.2, z), { life: rand(0.6, 1.1), vel: _tg.clone(), grav: 9, s0: wet ? rand(1, 1.8) : rand(0.6, 1.2), s1: 0.2 });
      }
      twU.time.value = t;
      bend(TW_H, t, _bo); cap.position.set(_bo.x, TW_H, _bo.z); cap.rotation.y += dt * 0.4;
      skirt.rotation.y += dt * 3; swirlPuffs(t, dt);
      // (lightning, flickering in the cloud)
      if ((boltT -= dt) < 0) { boltT = rand(1.5, 4); }   // (no cloud, so no lightning in it)
      capM.emissiveIntensity = Math.max(0, capM.emissiveIntensity - dt * 5);
      for (const J of junk) {
        J.y += dt * J.sp * 0.6; if (J.y > TW_H * 0.8) J.y = 0.5; J.a += dt * (3.4 - J.y / TW_H * 1.5);
        const rr = 1.6 + Math.pow(J.y / TW_H, 1.8) * 13 + 1.2; bend(J.y, t, _bo);
        J.m.position.set(_bo.x + Math.cos(J.a) * rr, J.y, _bo.z + Math.sin(J.a) * rr);
        J.m.rotation.x += J.spin.x * dt; J.m.rotation.y += J.spin.y * dt; J.m.rotation.z += J.spin.z * dt;
      }
      // (dust kicked up round its foot, spinning)
      if ((roarT -= dt) < 0) { roarT = 0.45; sfx('roar', C, clamp(1 - hip().distanceTo(V3(C.x, hip().y, C.z)) / (40 * S), 0.08, 1) * Math.min(1, S)); }
      // you, on your feet: dragged in, and once it's close, it's got you (under a roof, it pulls less)
      if (ME.alive && !body.limp) {
        const d = Math.hypot(P.pos.x - C.x, P.pos.z - C.z), cover = roofOver(body.pos[0]) ? 0.15 : 1;
        if (d < R && !P.seat) { _v.set(C.x - P.pos.x, 0, C.z - P.pos.z).normalize(); P.pos.addScaledVector(_v, (0.35 + (1 - d / R)) * 7 * cover * dt); }   // (hard to walk away from: nearly as fast as you can run, close in)
        if (cover === 1 && d < GRAB && !P.hang) { P.seat = null; goLimp(); releaseHands(); }
      }
      if (ME.alive && body.limp && Math.hypot(hip().x - C.x, hip().z - C.z) < GRAB) hurt(6 * dt * Math.max(1, S), 'the tornado');
      // it rips apart what's built (the host decides what comes loose, and tells everyone)
      if (isHost()) for (const pr of props) {
        if (!(pr.nailed || pr.group)) continue;
        const d = Math.hypot(pr.c.x - C.x, pr.c.z - C.z);
        if (d < HIT) batter(pr, 28 * S * (1 - d / HIT) * dt, V3(-(pr.c.z - C.z), 5, pr.c.x - C.x).normalize().multiplyScalar(9));
      }
      for (const pr of props) if (pr.sleep && Math.hypot(pr.c.x - C.x, pr.c.z - C.z) < R * 0.65) wake(pr);
    },
    // its winds: round and round, inward, and up the middle; high up, out it throws you
    accel(p, v, float, out) {
      const ox = p.x - C.x, oz = p.z - C.z, d = Math.hypot(ox, oz);
      if (d > R || d < 1e-3) return;
      const f = 1 - d / R, y = (p.y - terrainH(C.x, C.z)) / S;
      const tan = 40 * Math.min(1, d / (3 * S)) * Math.sqrt(f),   // (caught in it, you whirl round it fast)
        inn = y > 11 ? -16 : 9 * f, up = d < GRAB ? 13 * (1 - y / 18) : 2.5 * f;
      _v.set((-oz / d) * tan - (ox / d) * inn, up, (ox / d) * tan - (oz / d) * inn);
      const k = float > 0.5 ? 2.6 : 0.3;   // (limp: it takes you. On your feet: it tugs)
      out.x += (_v.x - v.x) * k * f; out.y += (_v.y - v.y) * k * f + (float > 0.5 && d < GRAB ? G * 0.6 : 0); out.z += (_v.z - v.z) * k * f;
    },
  };
}

// ---------------------------------------------------------------- LIGHTNING
DISASTERS.lightning = {
  name: 'LIGHTNING STORM', dur: 40,
  prep: 'It strikes whoever\'s out in the open and the tallest things built, and wood catches fire. Get under a metal roof: it takes the hit for you.',
  make(r) {
    // strikes all over, in advance: the trees, the tallest thing anyone's built, the sea, anywhere
    const strikes = [];
    for (let t = 2.5; t < 37; t += 0.5 + r() * 0.9) {
      const q = r();
      if (q < 0.5 && TREES.length) { const T = TREES[Math.floor(r() * TREES.length)]; strikes.push({ t, x: T.x, y: T.top, z: T.z }); }
      else if (q < 0.65) strikes.push({ t, tall: true });
      else if (q < 0.8) { const a = r() * 6.28, d = ISLE_MID.r + 3 + r() * 10; strikes.push({ t, x: ISLE_MID.x + Math.cos(a) * d, y: null, z: ISLE_MID.z + Math.sin(a) * d }); }
      else { const [x, z] = spotWith(r, 0.5); strikes.push({ t, x, y: null, z }); }
    }
    let mineT = 3, rumbleT = 0;
    const _a = V3();
    return {
      strikes,
      update(t, dt) {
        LIGHT.want = 0.85; setRain(1, V3(2, 0, 1));
        if ((rumbleT -= dt) < 0) { rumbleT = rand(2, 5); sfx('rumble', 0.5); }
        // every couple of seconds, one comes for you: the roof over you, the tree you're under, or you, out in
        // the open (up high, almost always you). Your friends see it too
        mineT -= dt;
        if (mineT < 0 && t > 3 && t < 37) {
          mineT = 1.8 + Math.random() * 1.4;
          if (ME.alive) {
            const head = body.pos[0], roof = roofOver(head), high = P.pos.y - terrainH(P.pos.x, P.pos.z) > 1.2;
            let S = null;
            if (roof) { _a.set(head.x, head.y + 14, head.z); const k = segBox(roof, _a, head); S = { x: head.x, y: _a.y + (head.y - _a.y) * Math.max(0, k), z: head.z }; }
            else {
              const T = TREES.filter(T => !T.burnt && T.top > head.y + 0.5 && Math.hypot(T.x - head.x, T.z - head.z) < 4)[0];
              if (T && Math.random() < 0.6) S = { x: T.x, y: T.top, z: T.z };
              else if (Math.random() < (high ? 0.9 : 0.6)) S = { x: hip().x, y: head.y + 0.3, z: hip().z };
            }
            if (S) { S.t = t + 0.25; strikes.push(S); netSend({ t: 'bolt', x: r3(S.x), y: r3(S.y), z: r3(S.z), at: 0.25 }); }
          }
        }
        for (const S of strikes) {
          if (S.done) continue;
          if (S.at != null) { S.t = t + S.at; S.at = null; }   // (one of a friend's: from now)
          if (t < S.t) continue;
          S.done = true;
          if (S.tall) {
            // (the tallest thing built: a lightning rod, whether you meant it or not)
            let best = null;
            for (const pr of props) if (pr.nailed && (!best || boxTop(pr) > boxTop(best))) best = pr;
            if (!best) continue;
            S.x = best.c.x; S.y = boxTop(best); S.z = best.c.z;
          }
          if (S.y == null) S.y = Math.max(terrainH(S.x, S.z), SEA.level);
          bolt(S);
        }
      },
      end() { LIGHT.want = 0; setRain(0); },
    };
    // the bolt: a crooked white line down from the sky, a flash, a crack of thunder
    function bolt(S) {
      const at = V3(S.x, S.y, S.z), pts = [];
      for (let y = 60, x = S.x + rand(-6, 6), z = S.z + rand(-6, 6); y > S.y; y -= rand(3, 6)) { pts.push(V3(x, y, z)); const k = (y - S.y) / 60; x += (S.x - x) * 0.25 + rand(-2, 2) * k; z += (S.z - z) * 0.25 + rand(-2, 2) * k; }
      pts.push(at);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), pts.length * 3, 0.14, 5), new THREE.MeshBasicMaterial({ color: 0xf2fbff }));
      const glowT = new THREE.Mesh(tube.geometry, new THREE.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.35, depthWrite: false }));
      tube.add(glowT); scene.add(litter(tube));
      setTimeout(() => { tube.visible = false; }, 140); setTimeout(() => { tube.visible = true; }, 200); setTimeout(() => { scene.remove(tube); }, 320);
      LIGHT.flash = 1;
      fxPart('burst', at, { life: 0.25, s0: 1.5, s1: 6, color: 0xdff4ff, fade: true });
      for (let i = 0; i < 14; i++) fxPart('ember', at, { life: rand(0.3, 0.7), vel: V3(rand(-1, 1), rand(0.5, 1.5), rand(-1, 1)).normalize().multiplyScalar(rand(5, 11)), grav: 14, s0: 0.8, s1: 0.2, color: 0xbfe8ff });
      // (whatever it hits catches fire: trees, and anything wooden)
      for (const T of TREES) if (Math.hypot(T.x - S.x, T.z - S.z) < 1.8 && S.y > T.top - 3) ignite(T);
      // (is it grounded through something between it and you? Worked out before it damages anything)
      const covered = ME.alive && firstInWay(_a.set(S.x, S.y + 0.35, S.z), hip());
      for (const pr of props) if (!pr.gone && Math.abs(pr.c.x - S.x) < pr.rad + 1 && obbContact(pr, at, 0.6) > 0) { ignite(pr); if (woody(pr)) batter(pr, 30); }   // (metal just takes it)
      const d = hip().distanceTo(at);
      sfx('thunder', at, d);
      FX.shake = Math.max(FX.shake, clamp(1 - d / 25, 0, 1) * 0.5);
      if (!ME.alive) return;
      // (it hit your roof, or the wall in front of you: it's grounded through that, not you)
      if (covered) return;
      const out = V3(hip().x - S.x, 0, hip().z - S.z); if (out.lengthSq() < 1e-4) out.set(1, 0, 0); out.normalize();
      if (d < 2) { fling(out.multiplyScalar(7).setY(12), 30); hurt(80, 'lightning'); fxWord('ZAP!', hip(), 'ouch', 1.4); }
      else if (d < 4.5) { fling(out.multiplyScalar(6).setY(6), 15); hurt(30, 'lightning'); }
      // (it hit the water: everyone in the water near it gets a shock)
      else if (S.y <= waterH(S.x, S.z) + 0.3 && d < 10 && (P.swim || P.wade || (body.limp && hip().y < waterH(hip().x, hip().z)))) { if (!body.limp) goLimp(); hurt(25, 'lightning in the water'); fxWord('BZZT!', hip(), 'ouch', 1.2); }
    }
  },
};

delete DISASTERS.lightning;   // (no lightning storm: it's out of the game)

// ---------------------------------------------------------------- HURRICANE
DISASTERS.hurricane = {
  name: 'HURRICANE', dur: 40,
  prep: 'Build solid walls to hide behind, well away from the cliffs. Out in the open, the gusts throw you into the sea.',
  make(r) {
    const a0 = r() * Math.PI * 2, spin = (r() < 0.5 ? -1 : 1) * (0.05 + r() * 0.05);
    // the gusts, in advance (no warning: they just hit)
    const gusts = [];
    for (let t = 3; t < 37; ) { const g = 4 + r() * 4; gusts.push([t, t + g]); t += g + 0.8 + r() * 1.5; }   // (long gusts, hardly a breath between)
    const _w = V3();
    let hurlT = 0, batT = 0;
    return {
      update(t, dt) {
        LIGHT.want = 0.8;
        const k = ease(0, 5, t) * (1 - ease(37, 40, t));
        SEA.level = SEA.base + 3.2 * k; SEA.waves = 1 + 5 * k;   // (the storm surge: waves crashing up the cliffs)
        const a = a0 + spin * t;
        const g = gusts.find(G => t >= G[0] && t < G[1]);
        WIND.state = g ? 'gust' : 'calm';
        WIND.dir.set(Math.cos(a), 0, Math.sin(a)); WIND.boost = g ? 2.7 : 1.5; WIND.t = Infinity;
        SEA.flow.copy(WIND.dir).multiplyScalar(0.8 * k);
        if (WIND.state !== this.was && WIND.state === 'gust') {
          wakeLightProps(); sfx('roar', hip().clone().addScaledVector(WIND.dir, -10), 1); FX.shake = Math.max(FX.shake, 0.25);
          // out in the open, on your feet: it'll most likely pick you up and throw you
          if (ME.alive && !body.limp && !P.hang && (playerBody.shelter || 0) < 0.5 && Math.random() < 0.8) fling(_w.copy(WIND.dir).multiplyScalar(17).setY(7), 22);
          // and what's built takes a battering (the host keeps count, and says what comes loose)
          if (isHost()) for (const pr of props) if (pr.nailed) batter(pr, 25 + Math.random() * 45, _w.copy(WIND.dir).multiplyScalar(12).setY(4).clone());
        }
        this.was = WIND.state;
        if (g) {
          // (all through a gust, it keeps tearing at what's built)
          if (isHost() && (batT -= dt) < 0) { batT = 0.5; for (const pr of props) if (pr.nailed && Math.random() < 0.5) batter(pr, 4 + Math.random() * 8, _w.copy(WIND.dir).multiplyScalar(12).setY(4).clone()); }
          // (and it picks up loose junk from upwind and hurls it at you)
          if (ME.alive && (hurlT -= dt) < 0) {
            hurlT = rand(0.5, 1.2);
            const h = hip(), loose = props.filter(pr => !pr.gone && !pr.nailed && !pr.group && !pr.held && pr.mass < 4 && pr.c.distanceTo(h) < 25 && (pr.c.x - h.x) * WIND.dir.x + (pr.c.z - h.z) * WIND.dir.z < 0);
            const pr = loose[Math.floor(Math.random() * loose.length)];
            if (pr) { const v = V3().subVectors(h, pr.c); const d = v.length(); v.multiplyScalar(Math.min(22, 8 + d) / d).setY(4 + d * 0.15).addScaledVector(WIND.dir, 4); flingProp(pr, v); pr.debris = 2; }
          }
          // (lightning, now and then)
          if (Math.random() < dt * 0.25) LIGHT.flash = 1;
        }
        setRain(0.6 + 0.4 * k * (g ? 1 : 0.7), WIND.dir.clone().multiplyScalar(g ? 22 : 9));
        // flying debris: everything light blown about hurts (see debris in main.js)
        if (g) for (const pr of props) if (pr.mass < 5 && !pr.nailed) pr.debris = 1;
      },
      end() { WIND.state = 'calm'; WIND.boost = 1; LIGHT.want = 0; setRain(0); },
    };
  },
};

// ---------------------------------------------------------------- every frame
function updateDisasterLooks(dt) {
  updateSkyLook(dt);
  drawRain(dt);
  updateBlizzard(dt);
}
