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
