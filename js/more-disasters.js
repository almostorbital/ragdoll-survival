// Two more disasters:
//   VOLCANO     the volcano far out at sea blows its top: smoke pouring out, the ground shaking, and lava bombs
//               flying out all over the island (and at you), each one a blast that shatters into hot rocks.
//               A strong roof takes it, like a meteor.
//   ACID RAIN   a green, stinging rain. Out in it, it eats away at you; under a roof you're fine. And it
//               eats away at wood that's out in it (metal doesn't mind).
'use strict';

// ---------------------------------------------------------------- VOLCANO
DISASTERS.volcano = {
  name: 'VOLCANO', dur: 40,
  prep: 'The volcano out at sea is going to blow. Lava bombs land everywhere, and they\'re aimed at you: get under a strong roof, away from it.',
  make(r) {
    const M = VOLCANO, top = VOLCANO.top;   // (the volcano far out at sea: see world.js)
    // the bombs: all over the island, worked out in advance (the same for everyone)...
    const list = [];
    for (let t = 4; t < 37; t += 0.5 + r() * 0.7) { const [x, z] = spotWith(r, 1); list.push({ t, x, z, R: 4 + r() * 1.5, fly: 3.5 + r() * 1.5 }); }
    // ...and every few seconds one at each of you (sent to everyone)
    let mineT = 5, rumbleT = 0;
    const rockM = toonM({ color: col(0x3a2a24), emissive: col(0xff4a08), emissiveIntensity: 1 });
    const _p = V3(), _f = V3();
    const D = {
      incoming(m) { list.push({ t: roundT() + m.at, x: m.x, z: m.z, R: m.R, fly: m.fly }); },
      update(t, dt) {
        // it rumbles, and smokes, and glows; once it's going, it pours fire and smoke out of the top
        FX.shake = Math.max(FX.shake, t > 3 ? 0.04 : 0.02 * t);
        M.erupt = ease(0, 3, t) * (1 - ease(37, 40, t));
        if ((rumbleT -= dt) < 0) { rumbleT = 1.2; sfx('rumble', hip(), 0.6); }   // (it's a long way off, but you feel it)
        // (great bursts of fire out of the top, and rocks thrown high)
        if (t > 3 && Math.random() < dt * 12) fxPart('fire', top.clone().add(V3(rand(-5, 5), rand(0, 4), rand(-5, 5))), { nofog: true, life: rand(1, 2), s0: rand(7, 12), s1: 1, vel: V3(rand(-6, 6), rand(18, 30), rand(-6, 6)), grav: 12, spin: 0, fade: true, color: 0xfff0a0, c1: 0xd02a08 });
        if (t > 3 && Math.random() < dt * 6) fxPart('fire', top, { nofog: true, life: rand(2, 3), fade: true, spin: 0, color: 0xff8a30, c1: 0x5a1a08, vel: V3(rand(-12, 12), rand(25, 40), rand(-12, 12)), grav: 18, s0: rand(4, 7), s1: 3 });
        if (ME.alive && t > 3 && t < 37 && (mineT -= dt) < 0) {
          const roofed = roofOver(body.pos[0]) ? 1.8 : 1;
          mineT = (Math.max(1.4, 3.2 - t * 0.04) + Math.random()) * roofed;
          const fly = 4.2, v = hipVel(_p);
          const x = hip().x + v.x * fly * 0.7 + rand(-1.5, 1.5), z = hip().z + v.z * fly * 0.7 + rand(-1.5, 1.5);
          list.push({ t: t + fly, x, z, R: 5, fly });
          netSend({ t: 'lava', x: r3(x), z: r3(z), R: 5, fly, at: fly });
        }
        for (const B of list) {
          if (B.done) continue;
          const left = B.t - t;
          if (left > B.fly) continue;
          if (!B.rock) { B.rock = litter(outline(new THREE.Mesh(rockGeometry(1.4, 1.2, 1.4), rockM), 0.05)); scene.add(B.rock); }
          // (an arc, up out of the top and down onto where it's going)
          const k = 1 - clamp(left / B.fly, 0, 1), gy = Math.max(terrainH(B.x, B.z), SEA.level);
          _p.set(top.x + (B.x - top.x) * k, top.y + (gy - top.y) * k + Math.sin(k * Math.PI) * (25 + B.fly * 8), top.z + (B.z - top.z) * k);
          B.rock.position.copy(_p); B.rock.rotation.x += dt * 4; B.rock.rotation.y += dt * 3;
          if (Math.random() < dt * 30) fxPart('fire', _p, { life: 0.4, s0: 1.2, s1: 0.2, fade: true, color: 0xffb040, c1: 0xc02a08 });
          // (it hits whatever's in its way: a roof, a wall)
          _f.set(top.x + (B.x - top.x) * (k - 0.03), 0, top.z + (B.z - top.z) * (k - 0.03));
          const hitBuilt = k > 0.6 && firstInWay(_f.setY(_p.y + 0.6), _p);
          if (left <= 0 || hitBuilt) {
            B.done = true; scene.remove(B.rock);
            lavaBlast(hitBuilt ? _p.clone() : V3(B.x, gy + 0.3, B.z), B.R, hitBuilt ? hitBuilt[0] : null, V3(B.x - top.x, 0, B.z - top.z).normalize());
          }
        }
      },
      end() { M.erupt = 0; },
    };
    return D;
  },
};
// a lava bomb landing: a blast, hot rocks everywhere, and everything near it thrown about (like a small meteor)
function lavaBlast(at, R, hitThing, dir) {
  const s = R / 5.5;
  fxExplosion(at, s); zombieBlast(at, R);
  fxShards(at, 0.8, dir.clone().setY(1).normalize());
  if (waterH(at.x, at.z) > at.y - 0.5) fxSplash(at, 3 * s);
  const d = hip().distanceTo(at);
  FX.shake = Math.max(FX.shake, clamp(1 - d / 35, 0, 1) * 0.6);
  sfx('boom', at, 1.1);
  if (ME.alive && d < R) {
    const k = 1 - d / R, shield = firstInWay(at.clone().setY(at.y + 0.5), hip()) ? 0.15 : 1;
    const out = V3(hip().x - at.x, 0, hip().z - at.z); if (out.lengthSq() < 1e-4) out.set(1, 0, 0); out.normalize();
    if (shield === 1) { P.seat = null; fling(out.multiplyScalar(10 + 18 * k).setY(8 + 12 * k), 25 * k); }
    else FX.shake = Math.max(FX.shake, 0.5);
    hurt((14 + 60 * k * k) * shield, 'a lava bomb');
  }
  for (const pr of props) {
    if (!(pr.nailed || pr.group)) continue;
    const pd = pr.c.distanceTo(at);
    if (pd < R * 0.5) batter(pr, 50 * (1 - pd / (R * 0.5)) + (pr === hitThing ? 25 : 0), V3(pr.c.x - at.x, 4, pr.c.z - at.z).normalize().multiplyScalar(7));
  }
  for (const pr of props) {
    const pd = pr.c.distanceTo(at);
    if (pd > R * 1.2) continue;
    const k = 1 - pd / (R * 1.2), o = V3(pr.c.x - at.x, 0, pr.c.z - at.z).normalize(), heavy = Math.sqrt(Math.max(1, pr.mass / 2));
    flingProp(pr, o.multiplyScalar((5 + 14 * k) / heavy).setY((6 + 10 * k) / heavy));
    if (pr.gadget === 'bomb' && pd < R * 0.5) ignite(pr);
  }
}

// ---------------------------------------------------------------- ACID RAIN
DISASTERS.acid = {
  name: 'ACID RAIN', dur: 40,
  prep: 'Green rain that burns. Get under a roof and stay there. It eats through wood that\'s out in it: put metal on top.',
  make(r) {
    const slant = V3(r() * 4 - 2, 0, r() * 4 - 2);
    let eatT = 0, sizzleT = 0;
    return {
      update(t, dt) {
        const k = ease(0, 5, t) * (1 - ease(36, 40, t));
        setRain(k, slant); if (rain) rain.material.color.set(0xb4ff4a);
        LIGHT.want = 0.45 * k;
        // you, out in it: it stings, and keeps stinging
        if (ME.alive && k > 0.3 && !roofOver(body.pos[0]) && !(P.swim && hip().y < waterH(hip().x, hip().z))) {
          hurt(5 * k * dt, 'acid rain');
          if ((sizzleT -= dt) < 0) { sizzleT = 0.25; fxPart('puff', body.pos[Math.floor(Math.random() * 13)], { life: 0.5, vel: V3(0, 1.2, 0), s0: 0.35, s1: 0.1, color: 0xb4ff4a }); }
        }
        // wood that's out in it (nothing over its top) is slowly eaten away (the host decides)
        if (isHost() && k > 0.3 && (eatT -= dt) < 0) {
          eatT = 0.5;
          for (const pr of props) {
            if (!(pr.nailed || pr.group) || !woody(pr)) continue;
            if (roofOver(V3(pr.c.x, boxTop(pr) + 0.05, pr.c.z))) continue;
            batter(pr, 4.5 * k, null);
          }
        }
      },
      end() { if (rain) rain.material.color.set(0xcfe3ff); },
    };
  },
};

// ---------------------------------------------------------------- NUKE (rare: see pickDisasters in rounds.js)
// A siren, and a bomb drops out of the sky onto the island. When it lands: a blinding flash, a fireball, a
// mushroom cloud, and a shockwave that rolls out across the whole island, flinging everything. Close in, out in
// the open, it's the end of you; further off it hurts and throws you; behind something solid, it's much less.
// It leaves its landing spot glowing and burning hot for the rest of the round.
DISASTERS.nuke = {
  name: 'NUKE', dur: 34, rare: 0.75,
  prep: '',
  make(r) {
    const [gx, gz] = spotWith(r, -6), GZ = V3(gx, terrainH(gx, gz), gz), T0 = 13, WAVE = 38, REACH = 75;
    // the bomb: an original cartoon bomb, fat and finned, yellow and black, falling nose first
    const bomb = new THREE.Group(), bm = (c) => toonM({ color: col(c) });
    const add = (geo, c, y, th = 0.08) => { const m = outline(new THREE.Mesh(geo, bm(c)), th); m.position.y = y; bomb.add(m); return m; };
    add(new THREE.CylinderGeometry(1.1, 1.1, 3.2, 20), 0xf2c83a, 0);
    add(new THREE.CylinderGeometry(1.13, 1.13, 0.4, 20), 0x2a2a30, 0.6, 0.04);
    add(new THREE.CylinderGeometry(1.13, 1.13, 0.4, 20), 0x2a2a30, -0.6, 0.04);
    add(new THREE.SphereGeometry(1.1, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0xf2c83a, -1.6);   // (its nose, down)
    add(new THREE.CylinderGeometry(0.6, 1.1, 0.9, 20), 0x6a6a72, 2.05);
    for (let i = 0; i < 4; i++) { const f = add(new THREE.BoxGeometry(0.12, 1.5, 1.3), 0x2a2a30, 2.4, 0.04); f.rotation.y = i * Math.PI / 2; f.position.x = Math.sin(i * Math.PI / 2) * 0.9; f.position.z = Math.cos(i * Math.PI / 2) * 0.9; f.rotation.y += Math.PI / 2; }
    bomb.scale.setScalar(1.7);   // (big: you can see it coming from anywhere)
    scene.add(bomb); bomb.visible = false;
    // (the fireball: a ball of fire swelling up out of the ground, then burning out)
    const fireM = new THREE.MeshBasicMaterial({ color: 0xffe07a, transparent: true, opacity: 1, depthWrite: false, fog: false });
    const fire = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), fireM); fire.position.copy(GZ); fire.visible = false; scene.add(fire);
    const fire2M = new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.7, depthWrite: false, fog: false });
    const fire2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), fire2M); fire2.position.copy(GZ); fire2.visible = false; scene.add(fire2);
    // (the mushroom cloud: a column, and a great rolling cap)
    const cloud = new THREE.Group(), hot = [];
    const stemM = toonM({ color: col(0x8a7a6a), emissive: col(0xff6a1a), emissiveIntensity: 1 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(3, 6, 1, 14), stemM); stem.position.y = 0.5; cloud.add(stem); hot.push(stemM);
    const capB = [];
    for (let i = 0; i < 14; i++) {
      const m = toonM({ color: col(i % 2 ? 0x9a8a7a : 0x7a6a5e), emissive: col(i % 3 ? 0xff7a1a : 0xffb03a), emissiveIntensity: 1 }); hot.push(m);
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), m), a = i / 14 * Math.PI * 2, ring = i < 9;
      capB.push({ b, a, d: ring ? 1 : 0.35, y: ring ? 0 : 0.5, s: ring ? 0.55 : 0.7 }); cloud.add(b);
    }
    cloud.position.copy(GZ); cloud.visible = false; scene.add(cloud);
    // (the shockwave: a ring along the ground; and the scorched, glowing spot it leaves)
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff2d8, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    wave.position.copy(GZ).add(V3(0, 0.4, 0)); wave.visible = false; scene.add(wave);
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a2418, transparent: true, opacity: 0.85, depthWrite: false }));
    scorch.position.copy(GZ).add(V3(0, 0.06, 0)); scorch.visible = false; scene.add(scorch);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(4, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9aff4a, transparent: true, opacity: 0.6, depthWrite: false }));
    glow.position.copy(GZ).add(V3(0, 0.08, 0)); glow.visible = false; scene.add(glow);
    const flash = document.createElement('div'); flash.style.cssText = 'position:fixed;inset:0;background:#fffbe8;pointer-events:none;opacity:0;z-index:7;transition:none';
    document.body.appendChild(flash);
    let boomed = false, hitMe = false, sirenT = 0, burnT = 0;
    const hitProps = new Set(), from = V3(GZ.x + 60, GZ.y + 140, GZ.z - 30);
    return {
      update(t, dt) {
        // (the siren: a rising, falling wail)
        if (t < T0 && (sirenT -= dt) < 0) { sirenT = 1.8; sfx('siren'); }
        if (t < T0) {
          // the bomb, falling: you can see it coming, and where (its shadow grows on the ground)
          const k = clamp((t - (T0 - 6)) / 6, 0, 1);
          bomb.visible = k > 0;
          if (k > 0) {
            bomb.position.lerpVectors(from, GZ, k * k); bomb.position.y += 2.5;
            bomb.lookAt(bomb.position.clone().add(V3().subVectors(GZ, from).normalize())); bomb.rotateX(-Math.PI / 2);
            if (Math.random() < dt * 30) fxPart('smoke', bomb.position, { life: 1.5, s0: 0.8, s1: 2.5, vel: V3(0, 0.5, 0), drag: 1, spin: 0, color: 0xe0e0e0, c1: 0xb8b8b8, fade: true });
          }
          return;
        }
        const tb = t - T0;
        if (!boomed) {
          boomed = true; bomb.visible = false;
          flash.style.opacity = '1'; LIGHT.flash = 4;
          FX.shake = Math.max(FX.shake, 2);
          for (let i = 0; i < 16; i++) setTimeout(() => fxExplosion(GZ.clone().add(V3(rand(-9, 9), rand(1, 12), rand(-9, 9))), rand(3, 5)), i * 70);
          fire.visible = fire2.visible = true;
          // (the ground at ground zero thrown up: chunks of earth and rock flying out everywhere)
          for (let i = 0; i < 70; i++) fxPart('chunk', GZ.clone().add(V3(rand(-3, 3), 1, rand(-3, 3))), { life: rand(1.5, 3), vel: V3(rand(-1, 1), rand(0.8, 2.2), rand(-1, 1)).multiplyScalar(rand(10, 26)), grav: 18, s0: rand(0.6, 1.4), s1: 0.3, color: i % 3 ? 0x6a5040 : 0x8a8a92 });
          for (const pr of props) if (!pr.gone && pr.scrap && !pr.scrap.metal && pr.c.distanceTo(GZ) < 22) ignite(pr);   // (wood close in: on fire)
          sfx('boom', hip(), 2.5); setTimeout(() => sfx('boom', hip(), 2), 200); setTimeout(() => sfx('boom', hip(), 1.6), 450); setTimeout(() => sfx('thunder', hip(), 4), 120); setTimeout(() => sfx('rumble', hip(), 1), 600);
          zombieBlast(GZ, 40);
          cloud.visible = wave.visible = scorch.visible = glow.visible = true;
          for (const pr of props) if (pr.gadget === 'bomb' && !pr.gone && pr.c.distanceTo(GZ) < 30) ignite(pr);
          for (const pr of props) if (pr.gadget === 'balloon' && !pr.gone && pr.c.distanceTo(GZ) < 50) popBalloon(pr, false);
        }
        // the flash fading; the cloud rising, growing, cooling
        flash.style.opacity = String(clamp(1 - tb / 2.6, 0, 1) ** 2);
        if (fire.visible) {   // (the fireball: up to 22 m across in a second, then burning out over 3 more)
          const fs = 22 * ease(0, 1, tb) + 4 * tb, fo = clamp(1 - (tb - 1) / 3, 0, 1);
          fire.scale.setScalar(fs * 0.8); fire2.scale.setScalar(fs); fire.position.y = fire2.position.y = GZ.y + fs * 0.35 + tb * 3;
          fireM.opacity = fo; fire2M.opacity = 0.7 * fo; fireM.color.setHex(tb < 0.6 ? 0xfff6d0 : 0xffd060);
          if (fo <= 0) fire.visible = fire2.visible = false;
        }
        const g = ease(0, 9, tb), H = 8 + 54 * g, cs = 6 + 21 * g;   // (huge: it towers over the whole island)
        stem.scale.set(0.6 + 0.6 * g, H, 0.6 + 0.6 * g); stem.position.y = H / 2;
        for (const C of capB) { const a = C.a + tb * 0.15; C.b.position.set(Math.cos(a) * cs * C.d, H + C.y * cs * 0.6 + Math.sin(tb * 0.8 + C.a * 3) * 0.6, Math.sin(a) * cs * C.d); C.b.scale.setScalar(cs * C.s * (1 + 0.06 * Math.sin(tb * 1.3 + C.a * 5))); }
        for (const m of hot) m.emissiveIntensity = Math.max(0.1, 1 - tb / 8);
        if (tb < 6 && Math.random() < dt * 30) fxPart('smoke', GZ.clone().add(V3(rand(-7, 7), rand(0, 3), rand(-7, 7))), { life: rand(2, 3), s0: rand(2, 4), s1: rand(6, 10), vel: V3(rand(-4, 4), rand(1, 3), rand(-4, 4)), drag: 0.5, spin: 0, color: 0x8a7a6a, c1: 0xb0a698, fade: true });
        // the shockwave, rolling out
        const rw = tb * WAVE;
        // (more explosions going off along the front of the shockwave as it rolls out)
        if (rw < REACH && Math.random() < dt * 14) { const a = rand(0, 6.28), x = GZ.x + Math.cos(a) * rw, z = GZ.z + Math.sin(a) * rw; if (onIsland(x, z)) { fxExplosion(V3(x, terrainH(x, z) + 0.8, z), rand(1.2, 2.2) * (1 - rw / REACH * 0.6)); if (Math.random() < 0.3) sfx('boom', V3(x, 0, z), 0.8); } }
        if (rw < REACH + 10) {
          wave.scale.setScalar(Math.max(0.1, rw)); wave.material.opacity = 0.85 * (1 - rw / (REACH + 10));
          if (Math.random() < dt * 60) { const a = rand(0, 6.28), x = GZ.x + Math.cos(a) * rw, z = GZ.z + Math.sin(a) * rw; if (onIsland(x, z)) fxPart('smoke', V3(x, terrainH(x, z) + 0.5, z), { life: 1, s0: 1.2, s1: 3, vel: V3(Math.cos(a) * 8, 2, Math.sin(a) * 8), drag: 1.5, spin: 0, color: 0xc8b8a0, c1: 0xe0d8cc, fade: true }); }
        } else wave.visible = false;
        // (it reaches you)
        if (!hitMe && ME.alive) {
          const d = Math.hypot(hip().x - GZ.x, hip().z - GZ.z);
          if (d < rw) {
            hitMe = true;
            if (d < REACH) {
              const k = 1 - d / REACH, cover = firstInWay(GZ.clone().setY(GZ.y + 1.5), hip()) ? 0.2 : 1;
              const out = V3(hip().x - GZ.x, 0, hip().z - GZ.z); if (out.lengthSq() < 1e-4) out.set(1, 0, 0); out.normalize();
              FX.shake = Math.max(FX.shake, 0.6 + 1 * k);
              if (cover === 1) { P.seat = null; fling(out.multiplyScalar(16 + 38 * k).setY(9 + 18 * k), 50 * k); }
              hurt((130 * k * k + 10 * k) * cover, 'the nuke');
            }
          }
        }
        // (and what's built: battered as it passes, hardest close in. Loose things thrown)
        for (const pr of props) {
          if (pr.gone || hitProps.has(pr)) continue;
          const d = Math.hypot(pr.c.x - GZ.x, pr.c.z - GZ.z); if (d > rw) continue;
          hitProps.add(pr); if (d > REACH) continue;
          const k = 1 - d / REACH, o = V3(pr.c.x - GZ.x, 0, pr.c.z - GZ.z).normalize();
          if (pr.nailed || pr.group) batter(pr, 280 * k * k + 25 * k, o.clone().multiplyScalar(9 + 20 * k).setY(7 + 12 * k));
          else { const heavy = Math.sqrt(Math.max(1, pr.mass / 2)); flingProp(pr, o.multiplyScalar((9 + 30 * k) / heavy).setY((7 + 18 * k) / heavy)); }
        }
        // (ground zero: still glowing, and it burns you to stand on it)
        glow.material.opacity = 0.45 + 0.15 * Math.sin(t * 3);
        if (ME.alive && (burnT -= dt) < 0 && Math.hypot(hip().x - GZ.x, hip().z - GZ.z) < 6) { burnT = 0.25; hurt(4, 'the nuke'); }
        if (Math.random() < dt * 3) fxPart('ember', GZ.clone().add(V3(rand(-3, 3), 0.3, rand(-3, 3))), { life: 1.2, vel: V3(0, rand(1, 2), 0), grav: -1, s0: 0.3, s1: 0.1, color: 0xb8ff6a });
      },
      end() { for (const o of [bomb, cloud, wave, scorch, glow, fire, fire2]) scene.remove(o); flash.remove(); },
    };
  },
};
