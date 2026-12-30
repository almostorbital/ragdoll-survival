// More disasters:
//   ACID RAIN   a green, stinging rain. Out in it, it eats away at you; under a roof you're fine. And it
//               eats away at wood that's out in it (metal doesn't mind).
'use strict';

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

// ---------------------------------------------------------------- GIANT METEOR (called nuke in the code; rare: see
// pickDisasters in rounds.js). A roar from the sky, and a huge burning rock comes down on the island. When it
// lands: a blinding flash, a fireball, a plume of dust, and a shockwave that rolls out across the whole island,
// flinging everything a long way. Out in the open it's the throw that gets you; behind a wall you've built
// you're only knocked down; walls and a roof, and you're safe. (A rock won't do: only what you build.) It
// leaves a red-hot crater for the rest of the round.
DISASTERS.nuke = {
  name: 'GIANT METEOR', dur: 34, rare: 0.75,   // (it was a nuke: the user's call, a giant meteor instead)
  prep: 'A GIANT METEOR: the blast throws everything a long way. Hide in a strong base you\'ve built: walls round you (and a roof) and it can\'t throw you. A rock won\'t save you.',
  make(r) {
    const [gx, gz] = spotWith(r, -6), GZ = V3(gx, terrainH(gx, gz), gz), T0 = 13, WAVE = 38, REACH = 75;
    // the meteor: a huge lumpy rock, glowing hot, coming down at a slant with a trail of fire
    const bomb = new THREE.Group();
    const rockG = new THREE.IcosahedronGeometry(2.6, 2), rp = rockG.attributes.position;
    for (let i = 0; i < rp.count; i++) { const v = V3(rp.getX(i), rp.getY(i), rp.getZ(i)), n = 1 + 0.22 * Math.sin(v.x * 2.1 + 1) * Math.sin(v.y * 1.7 + 2) * Math.sin(v.z * 2.4); v.multiplyScalar(n); rp.setXYZ(i, v.x, v.y, v.z); }
    rockG.computeVertexNormals();
    const rock = outline(new THREE.Mesh(rockG, toonM({ color: col(0x5a4a44), emissive: col(0xff5a10), emissiveIntensity: 0.9 })), 0.12); bomb.add(rock);
    const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 2), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.35, depthWrite: false, fog: false })); bomb.add(halo);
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
    const glow = new THREE.Mesh(new THREE.CircleGeometry(4, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.6, depthWrite: false }));
    glow.position.copy(GZ).add(V3(0, 0.08, 0)); glow.visible = false; scene.add(glow);
    const flash = document.createElement('div'); flash.style.cssText = 'position:fixed;inset:0;background:#fffbe8;pointer-events:none;opacity:0;z-index:7;transition:none';
    document.body.appendChild(flash);
    let boomed = false, hitMe = false, sirenT = 0, burnT = 0;
    const hitProps = new Set(), from = V3(GZ.x + 60, GZ.y + 140, GZ.z - 30);
    return {
      update(t, dt) {
        // (the siren: a rising, falling wail)
        if (t < T0 && (sirenT -= dt) < 0) { sirenT = 1.4; sfx('roar', hip().clone().add(V3(0, 30, 0)), 0.3 + 0.7 * clamp(t / T0, 0, 1)); }   // (a roar from the sky, louder as it comes)
        if (t < T0) {
          // the bomb, falling: you can see it coming, and where (its shadow grows on the ground)
          const k = clamp((t - (T0 - 6)) / 6, 0, 1);
          bomb.visible = k > 0;
          if (k > 0) {
            bomb.position.lerpVectors(from, GZ, k * k); bomb.position.y += 2.5;
            bomb.rotation.x += dt * 0.7; bomb.rotation.z += dt * 0.4;   // (tumbling)
            if (Math.random() < dt * 40) fxPart('fire', bomb.position.clone().add(V3(rand(-2, 2), rand(-2, 2), rand(-2, 2))), { life: rand(0.6, 1), s0: rand(2, 3.5), s1: 0.5, fade: true, vel: V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)), spin: 0, color: 0xffd040, c1: 0xff4a00 });
            if (Math.random() < dt * 30) fxPart('smoke', bomb.position, { life: 2.5, s0: 2, s1: 5, vel: V3(0, 0.5, 0), drag: 1, spin: 0, color: 0x6a5a50, c1: 0x9a8a80, fade: true });
          }
          return;
        }
        const tb = t - T0;
        if (!boomed) {
          boomed = true; bomb.visible = false;
          // (the same blast as a meteor in the shower, only far bigger: the user's call)
          LIGHT.flash = 2.5;
          FX.shake = Math.max(FX.shake, 2);
          fxExplosion(GZ.clone().setY(GZ.y + 0.5), 4.5);
          fxShards(GZ.clone().setY(GZ.y + 0.5), 5, V3(-0.4, 2, 0.2).normalize());
          if (waterH(GZ.x, GZ.z) > GZ.y - 0.5) fxSplash(GZ, 14);
          for (const pr of props) if (!pr.gone && pr.scrap && !pr.scrap.metal && pr.c.distanceTo(GZ) < 22) ignite(pr);   // (wood close in: on fire)
          sfx('boom', hip(), 2.5); setTimeout(() => sfx('boom', hip(), 2), 200); setTimeout(() => sfx('boom', hip(), 1.6), 450); setTimeout(() => sfx('thunder', hip(), 4), 120); setTimeout(() => sfx('rumble', hip(), 1), 600);
          zombieBlast(GZ, 40);
          scorch.visible = true;   // (a crater left behind)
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
        const g = ease(0, 9, tb), H = 6 + 30 * g, cs = 6 + 18 * g;   // (a great plume of dust and rock thrown up)
        stem.scale.set(0.6 + 0.6 * g, H, 0.6 + 0.6 * g); stem.position.y = H / 2;
        for (const C of capB) { const a = C.a + tb * 0.15; C.b.position.set(Math.cos(a) * cs * C.d, H + C.y * cs * 0.6 + Math.sin(tb * 0.8 + C.a * 3) * 0.6, Math.sin(a) * cs * C.d); C.b.scale.setScalar(cs * C.s * (1 + 0.06 * Math.sin(tb * 1.3 + C.a * 5))); }
        for (const m of hot) m.emissiveIntensity = Math.max(0.1, 1 - tb / 8);
        // the shockwave, rolling out
        const rw = tb * WAVE;
        // (more explosions going off along the front of the shockwave as it rolls out)
        if (rw < REACH + 10) {
          wave.scale.setScalar(Math.max(0.1, rw)); wave.material.opacity = 0.85 * (1 - rw / (REACH + 10));
        } else wave.visible = false;
        // (it reaches you)
        if (!hitMe && ME.alive) {
          const d = Math.hypot(hip().x - GZ.x, hip().z - GZ.z);
          if (d < rw) {
            hitMe = true;
            if (d < REACH) {
              const k = 1 - d / REACH, wall = firstInWay(GZ.clone().setY(GZ.y + 1.5), hip(), false),   // (only what you've built: a rock won't save you, the user's call)
                 cover = wall && roofOver(body.pos[0]) ? 0 : wall ? 0.3 : 1;   // (in a bunker: safe. Just behind a wall: hurt, knocked down)
              const out = V3(hip().x - GZ.x, 0, hip().z - GZ.z); if (out.lengthSq() < 1e-4) out.set(1, 0, 0); out.normalize();
              FX.shake = Math.max(FX.shake, 0.6 + 1 * k);
              if (cover === 1) { P.seat = null; fling(out.multiplyScalar(18 + 40 * k).setY(10 + 18 * k), 50 * k); }
              else if (cover > 0) { P.seat = null; fling(out.multiplyScalar(5 + 8 * k).setY(4 + 4 * k), 10 * k); }   // (behind a wall: knocked off your feet, not thrown)
              if (cover === 0) banner('SAFE IN YOUR BUNKER!', 'good');
              hurt((10 + 35 * k) * cover, 'the meteor');   // (at most 45: it's the knockback that gets you)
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

      },
      end() { for (const o of [bomb, cloud, wave, scorch, glow, fire, fire2]) scene.remove(o); flash.remove(); },
    };
  },
};

// ---------------------------------------------------------------- LAVA FLOW
// The sea turns to lava, and it rises: up the cliffs, over the shore, flooding the island higher and higher,
// like a tsunami's flood that won't go down. It glows and lights everything orange: get up high (the cliff, or
// something you've built) and keep out of it. Near the end it cools to black rock, and it's gone.
// (The same for everyone: it all goes by the clock.)
const LAVA_VS = `
  attribute float inside, edgeD;
  uniform float level, seaY;
  varying vec3 vW; varying float vFog, vEdge;
  void main() {
    vEdge = edgeD;
    vec3 p = position; p.y = mix(seaY, level, inside);   // (on the island: the lava's level; off it, down the cliffs to the sea)
    vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
    vec4 mv = viewMatrix * w; vFog = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const LAVA_FS = `
  uniform float time, front, inward, cool, fogNear, fogFar; uniform vec2 from, dir; uniform vec3 fogColor; uniform float wNear, wFar, dIsle;
  varying vec3 vW; varying float vFog, vEdge;
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 q = vW.xz - from; float along = dot(q, dir), across = dot(q, vec2(-dir.y, dir.x));
    float wob = (vn(vec2(across * 0.15, time * 0.6)) - 0.5) * 6.0;
    // (here yet? the river from the volcano, spreading out over the island; and from every shore, creeping in)
    float w = mix(wNear, wFar, smoothstep(dIsle - 70.0, dIsle - 20.0, along));
    bool river = along < front + wob && abs(across) < w + wob;
    bool shore = vEdge < inward + wob * 0.5 && vEdge > -2.5;   // (just the island, and down its edges to the sea)
    if (!river && !shore) discard;
    // (cartoon lava: dark crusty plates drifting along, with glowing orange and yellow cracks between)
    vec2 uv = vec2(along - time * 1.6, across) * 0.2;
    float n = vn(uv) * 0.6 + vn(uv * 2.3 + 7.0) * 0.4;
    float crack = 1.0 - smoothstep(0.015, 0.05, abs(n - 0.5));
    vec3 crust = vec3(0.55, 0.1, 0.02), hot = vec3(1.0, 0.45, 0.04), white = vec3(1.0, 0.95, 0.55);   // (glowing more: the user's call)
    vec3 c = mix(crust, hot, smoothstep(0.42, 0.62, n));
    c = mix(c, white, crack);
    c += vec3(0.25, 0.08, 0.0) * smoothstep(0.5, 0.7, n);   // (the hottest patches burn brighter still)
    float edge = max(river ? 1.0 - smoothstep(0.0, 3.5, front + wob - along) : 0.0, shore ? 1.0 - smoothstep(0.0, 3.0, inward + wob * 0.5 - vEdge) : 0.0);
    c = mix(c, white, edge * 0.5);   // (its front glows brightest)
    c *= 1.05 + 0.2 * sin(time * 2.5 + n * 9.0);   // (glowing, throbbing)
    c = mix(c, mix(vec3(0.13, 0.12, 0.12), vec3(0.5, 0.12, 0.04), crack * 0.6), cool);   // (cooled: black rock, a few cracks still glowing)
    gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogNear, fogFar, vFog) * 0.3 * (0.3 + cool)), 1.0);   // (it glows through the haze)
  }`;
const LAVA_GLOW = col(0xff6a1a);
DISASTERS.lava = {
  name: 'LAVA FLOW', dur: 44,
  prep: '',
  make(r) {
    const base = SEA.base + 0.3, high = 1.5;   // (from the sea's surface up to well over the island's ground)
    const levelAt = t => base + (high - base) * (0.55 * ease(1, 12, t) + 0.45 * ease(12, 34, t)) - (high - base + 1) * ease(39, 44, t);   // (up the cliffs fast, then over the island slower; then draining away)
    const U = {
      time: { value: 0 }, front: { value: 0 }, inward: { value: -9 }, cool: { value: 0 }, level: { value: 0 }, seaY: { value: SEA.level + 0.25 },
      from: { value: new THREE.Vector2(0, 0) }, dir: { value: new THREE.Vector2(1, 0) }, wNear: { value: 0 }, wFar: { value: 0 }, dIsle: { value: 0 },
      fogColor: { value: scene.fog.color }, fogNear: { value: scene.fog.near }, fogFar: { value: scene.fog.far },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: LAVA_VS, fragmentShader: LAVA_FS, side: THREE.DoubleSide });
    const parts = [];
    // (one flat sheet of it, over everything: the sea and the island)
    const ig = new THREE.CircleGeometry(320, 64).rotateX(-Math.PI / 2).translate(ISLE_MID.x, 0, ISLE_MID.z), n = ig.attributes.position.count;
    ig.setAttribute('inside', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
    ig.setAttribute('edgeD', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    const sheet = new THREE.Mesh(ig, mat); sheet.renderOrder = 1; parts.push(sheet);
    for (const m of parts) { m.frustumCulled = false; scene.add(m); }
    const lava = new THREE.PointLight(0xff6a1a, 0, 30, 1.5); scene.add(lava);
    let rumbleT = 0, burnT = 0, hopT = 0, fireT = 0;
    const hemiGround = HEMI.groundColor.clone();
    const inLava = (x, z, y, t) => {
      return y < levelAt(t) + 0.05 && terrainH(x, z) < levelAt(t);
    };
    return {
      update(t, dt) {
        const lvl = levelAt(t);
        U.time.value = t; U.front.value = -1e9; U.inward.value = 1e4; U.level.value = lvl; U.seaY.value = SEA.level + 0.25;
        U.cool.value = ease(37, 42, t);
        // (the sky goes dark with smoke, and everything's lit up orange from below by the glow)
        const glowK = ease(0, 6, t) * (1 - U.cool.value);
        LIGHT.want = 0.6 * glowK; HEMI.groundColor.copy(hemiGround).lerp(LAVA_GLOW, glowK);
        FX.shake = Math.max(FX.shake, t < 34 ? 0.03 : 0);
        if ((rumbleT -= dt) < 0) { rumbleT = 1.4; sfx('rumble', 0.5); }
        // (it lights up the island near you)
        const h = hip(); lava.position.set(h.x, lvl + 1.5, h.z); lava.intensity = 4.5 * glowK; lava.distance = 50;
        // (bubbling, spitting)
        if (U.cool.value < 0.8 && (fireT -= dt) < 0) {
          fireT = 0.02;
          const a = rand(0, 6.28), d = rand(1, 18), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
          if (inLava(x, z, -99, t)) fxPart(Math.random() < 0.5 ? 'ember' : 'fire', V3(x, lvl + 0.1, z), { life: rand(0.4, 0.8), s0: rand(0.3, 0.7), s1: 0.05, vel: V3(rand(-1, 1), rand(2, 5), rand(-1, 1)), fade: true, spin: 0, color: 0xffd040, c1: 0xff3a00 });
        }
        if (U.cool.value > 0.9) return;
        // you: standing in it burns, a lot (and you hop about: hot hot hot)
        if (ME.alive && inLava(P.pos.x, P.pos.z, P.pos.y, t)) {
          if ((burnT -= dt) < 0) { burnT = 0.25; hurt(9, 'the lava'); fxPart('fire', P.pos.clone().setY(lvl + 0.2), { life: 0.5, s0: 0.8, s1: 0.1, vel: V3(0, 3, 0), fade: true, spin: 0, color: 0xffe060, c1: 0xff3a00 }); }
          if (P.onGround && (hopT -= dt) < 0) { hopT = 0.35; P.vel.y = Math.max(P.vel.y, 6.5); P.onGround = false; }
        }
        // what's built and lying about: wood in it catches fire
        if (Math.random() < dt * 4) for (const pr of props) if (!pr.gone && pr.scrap && !pr.scrap.metal && pr.c.y - (pr.h ? pr.h.y : 0.3) < lvl && inLava(pr.c.x, pr.c.z, pr.c.y - 1, t)) ignite(pr);
      },
      end() { for (const m of parts) scene.remove(m); scene.remove(lava); mat.dispose(); LIGHT.want = 0; HEMI.groundColor.copy(hemiGround); },
    };
  },
};
