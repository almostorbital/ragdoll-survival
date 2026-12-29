'use strict';
// Random junk washed up and lying about the island: barrels, oil drums, tyres, doors, ladders, crates, road
// signs, bits of fence, a bathtub, mattresses, giant rubber ducks. To the physics each one's a box like any other
// piece (see SCRAP_KINDS in build.js: the kinds with a look); here's what it looks like, made right here out of
// simple shapes, sized to its box (w x h x d, its middle at 0).
const JUNK_KINDS = [
  { name: 'barrel', look: 'barrel', w: 0.62, h: 0.86, d: 0.62, mass: 2.2, color: 0x9a6232, n: 5, hp: 200 },
  { name: 'oil drum', look: 'drum', w: 0.6, h: 0.9, d: 0.6, mass: 3, color: 0xd0402e, n: 4, metal: true, hp: 380 },
  { name: 'tyre', look: 'tyre', w: 0.78, h: 0.28, d: 0.78, mass: 1.6, color: 0x2a2a2e, n: 5, hp: 450 },
  { name: 'door', look: 'door', w: 0.9, h: 2.0, d: 0.09, mass: 2.6, color: 0x4f86c6, n: 3, hp: 170 },
  { name: 'ladder', look: 'ladder', w: 0.5, h: 2.4, d: 0.08, mass: 1.4, color: 0xc89a5a, n: 3, hp: 140 },
  { name: 'crate', look: 'crate', w: 0.8, h: 0.8, d: 0.8, mass: 2, color: 0xc8924a, n: 5, hp: 150 },
  { name: 'road sign', look: 'sign', w: 0.62, h: 1.8, d: 0.1, mass: 1.6, color: 0xf2c230, n: 3, metal: true, hp: 260 },
  { name: 'fence', look: 'fence', w: 2.0, h: 1.0, d: 0.08, mass: 1.8, color: 0xf2efe6, n: 4, hp: 140 },
  { name: 'bathtub', look: 'tub', w: 1.6, h: 0.6, d: 0.78, mass: 7, color: 0xf4f6f8, n: 1, metal: true, hp: 500 },
  { name: 'mattress', look: 'mattress', w: 1.9, h: 0.22, d: 0.95, mass: 1.6, color: 0xe8e4f4, n: 2, hp: 120 },
  { name: 'rubber duck', look: 'duck', w: 0.55, h: 0.55, d: 0.62, mass: 0.5, color: 0xffd23a, n: 2, hp: 90 },
];

function junkMesh(K) {
  const g = new THREE.Group(), w = K.w, h = K.h, d = K.d;
  const add = (geo, color, x = 0, y = 0, z = 0, th = 0.02, parent = g) => {
    const m = outline(new THREE.Mesh(geo, toonM({ color: col(color) })), th); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const C = K.color;
  switch (K.look) {
    case 'barrel': {
      const r = w / 2;
      add(new THREE.CylinderGeometry(r * 0.88, r * 0.88, h, 16).translate(0, 0, 0), C);
      add(new THREE.CylinderGeometry(r * 0.97, r * 0.97, h * 0.5, 16), C, 0, 0, 0, 0.01);   // (bulging in the middle)
      for (const y of [-0.36, -0.12, 0.12, 0.36]) add(new THREE.CylinderGeometry(r * (Math.abs(y) > 0.3 ? 0.9 : 0.99), r * (Math.abs(y) > 0.3 ? 0.9 : 0.99), 0.04, 16), 0x4a4a52, 0, y * h, 0, 0.005);   // (iron hoops)
      add(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.02, 16), 0x7a4a22, 0, h / 2, 0, 0.005);
      break;
    }
    case 'drum': {
      const r = w / 2;
      add(new THREE.CylinderGeometry(r, r, h, 18), C);
      for (const y of [-0.3, 0, 0.3]) add(new THREE.TorusGeometry(r, 0.018, 6, 24).rotateX(Math.PI / 2), 0x8a2a20, 0, y * h, 0, 0.004);   // (ridges)
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), 0x5a5a62, r * 0.5, h / 2 + 0.01, 0, 0.005);   // (the cap)
      add(new THREE.PlaneGeometry(w * 0.5, h * 0.3).translate(0, 0, r + 0.003), 0xffe45a, 0, 0, 0, 0);   // (a yellow label)
      break;
    }
    case 'tyre': {
      const R = w / 2 - h / 2;
      const t = add(new THREE.TorusGeometry(R, h / 2, 10, 24).rotateX(Math.PI / 2), C, 0, 0, 0, 0.02);
      add(new THREE.CylinderGeometry(R * 0.72, R * 0.72, h * 0.5, 18), 0xa8a8b0, 0, 0, 0, 0.01);   // (the hubcap)
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(new THREE.BoxGeometry(0.06, h * 0.9, 0.04), 0x1a1a1e, Math.cos(a) * (R + h * 0.42), 0, Math.sin(a) * (R + h * 0.42), 0).rotation.y = -a; }   // (tread)
      break;
    }
    case 'door': {
      add(new THREE.BoxGeometry(w, h, d), C);
      for (const y of [0.25, -0.22]) add(new THREE.BoxGeometry(w * 0.66, h * 0.32, 0.02), 0x3a6aa8, 0, y * h, d / 2, 0.006);   // (panels)
      add(new THREE.SphereGeometry(0.045, 10, 8), 0xf2c84a, w * 0.36, -0.02 * h, d / 2 + 0.03, 0.006);   // (the knob)
      add(new THREE.SphereGeometry(0.045, 10, 8), 0xf2c84a, w * 0.36, -0.02 * h, -d / 2 - 0.03, 0.006);
      break;
    }
    case 'ladder': {
      for (const x of [-1, 1]) add(new THREE.BoxGeometry(0.07, h, d), C, x * (w / 2 - 0.035), 0, 0, 0.01);
      for (let i = 0; i < 7; i++) add(new THREE.CylinderGeometry(0.025, 0.025, w - 0.08, 6).rotateZ(Math.PI / 2), 0xb08850, 0, -h / 2 + 0.25 + i * (h - 0.5) / 6, 0, 0.005);
      break;
    }
    case 'crate': {
      add(new THREE.BoxGeometry(w * 0.94, h * 0.94, d * 0.94), 0xb07a3a, 0, 0, 0, 0.015);
      // (slats round its edges, and a cross on each side)
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.BoxGeometry(0.1, h, 0.1), C, x * (w / 2 - 0.05), 0, z * (d / 2 - 0.05), 0.005);
      for (const y of [-1, 1]) for (const [sx, sz, x, z] of [[w, 0.1, 0, -1], [w, 0.1, 0, 1], [0.1, d, -1, 0], [0.1, d, 1, 0]]) add(new THREE.BoxGeometry(sx, 0.1, sz), C, x * (w / 2 - 0.05), y * (h / 2 - 0.05), z * (d / 2 - 0.05), 0.005);
      for (const s of [-1, 1]) { const b = add(new THREE.BoxGeometry(w * 1.2, 0.09, 0.03), C, 0, 0, s * d / 2, 0.005); b.rotation.z = Math.PI / 4; const c = add(new THREE.BoxGeometry(0.03, 0.09, d * 1.2), C, s * w / 2, 0, 0, 0.005); c.rotation.x = Math.PI / 4; }
      break;
    }
    case 'sign': {
      add(new THREE.CylinderGeometry(0.03, 0.03, h, 8), 0x9aa4ac, 0, 0, 0, 0.01);   // (the post)
      const tri = new THREE.Shape(); const R = w / 2;
      tri.moveTo(0, R); tri.lineTo(R * 0.95, -R * 0.65); tri.lineTo(-R * 0.95, -R * 0.65); tri.closePath();
      add(new THREE.ExtrudeGeometry(tri, { depth: 0.03, bevelEnabled: false }).translate(0, 0, 0.02), 0xd83a30, 0, h / 2 - R, 0, 0.012);
      const inner = new THREE.Shape(); inner.moveTo(0, R * 0.7); inner.lineTo(R * 0.68, -R * 0.48); inner.lineTo(-R * 0.68, -R * 0.48); inner.closePath();
      add(new THREE.ShapeGeometry(inner).translate(0, 0, 0.055), C, 0, h / 2 - R, 0, 0);
      add(new THREE.BoxGeometry(0.05, R * 0.55, 0.01), 0x1a1a1a, 0, h / 2 - R + R * 0.08, 0.062, 0);   // (a "!")
      add(new THREE.BoxGeometry(0.05, 0.05, 0.01), 0x1a1a1a, 0, h / 2 - R - R * 0.33, 0.062, 0);
      break;
    }
    case 'fence': {
      for (const y of [0.22, -0.22]) add(new THREE.BoxGeometry(w, 0.08, 0.04), C, 0, y * h, -0.02, 0.006);
      for (let i = 0; i < 7; i++) {
        const x = -w / 2 + 0.1 + i * (w - 0.2) / 6;
        add(new THREE.BoxGeometry(0.12, h * 0.86, 0.04), C, x, -h * 0.07, 0.02, 0.006);
        add(new THREE.ConeGeometry(0.085, h * 0.14, 4).rotateY(Math.PI / 4), C, x, h * 0.43, 0.02, 0.006);   // (pointy tops)
      }
      break;
    }
    case 'tub': {
      const shape = new THREE.Shape(); const hw = w / 2, hd = d / 2, r = hd * 0.95;
      shape.moveTo(-hw + r, -hd); shape.lineTo(hw - r, -hd); shape.absarc(hw - r, 0, hd, -Math.PI / 2, Math.PI / 2); shape.lineTo(-hw + r, hd); shape.absarc(-hw + r, 0, hd, Math.PI / 2, Math.PI * 1.5);
      const hole = new THREE.Path(); const ir = hd * 0.78, ihw = hw - 0.09;
      hole.moveTo(-ihw + ir, -ir); hole.lineTo(ihw - ir, -ir); hole.absarc(ihw - ir, 0, ir, -Math.PI / 2, Math.PI / 2); hole.lineTo(-ihw + ir, ir); hole.absarc(-ihw + ir, 0, ir, Math.PI / 2, Math.PI * 1.5);
      shape.holes.push(hole);
      add(new THREE.ExtrudeGeometry(shape, { depth: h * 0.78, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, -h / 2 + 0.1, 0), C, 0, 0, 0, 0.02);
      add(new THREE.BoxGeometry(w - 0.2, 0.06, d - 0.2), 0xdfe6ea, 0, -h / 2 + 0.13, 0, 0.005);   // (its bottom, inside)
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.SphereGeometry(0.06, 8, 6), 0xd8b040, x * (hw - 0.2), -h / 2 + 0.06, z * (hd - 0.15), 0.006);   // (clawed feet)
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), 0xc8ccd2, hw - 0.15, h / 2 - 0.02, 0, 0.006);   // (the tap)
      break;
    }
    case 'mattress': {
      add(new THREE.BoxGeometry(w, h, d), C);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) add(new THREE.SphereGeometry(0.03, 6, 4), 0xb8b0d8, -w / 2 + w * (i + 0.5) / 4, h / 2, -d / 4 + k * d / 2, 0);   // (buttons)
      for (const y of [-1, 1]) add(new THREE.BoxGeometry(w + 0.01, 0.03, d + 0.01), 0x9a90c8, 0, y * h * 0.35, 0, 0);   // (piping)
      break;
    }
    case 'duck': {
      add(new THREE.SphereGeometry(0.27, 16, 12).scale(1, 0.75, 1.15), C, 0, -0.08, 0.0, 0.02);           // (its body)
      add(new THREE.SphereGeometry(0.16, 14, 10), C, 0, 0.13, 0.15, 0.02);                                  // (its head)
      add(new THREE.SphereGeometry(0.08, 10, 8).scale(1.1, 0.5, 1.4), 0xff8a1a, 0, 0.1, 0.31, 0.01);        // (its beak)
      for (const x of [-1, 1]) add(new THREE.SphereGeometry(0.028, 8, 6), 0x1a1a1a, x * 0.08, 0.19, 0.27, 0);   // (eyes)
      add(new THREE.ConeGeometry(0.08, 0.16, 8).rotateX(-Math.PI / 3), C, 0, 0.0, -0.3, 0.012);             // (its tail)
      break;
    }
  }
  return g;
}
