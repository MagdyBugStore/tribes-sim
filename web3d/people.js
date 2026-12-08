// Places the villagers from /api/schedules, picks their animation and level of detail, and handles picking.
import * as THREE from 'three';
import { createCrowd } from './characters.js';
import { VILLAGE_ANIM, CARRYING } from './anim_map.js';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const hash = (id, salt) => { let h = Math.imul(id + 1, 2654435761) ^ Math.imul(salt + 7, 40503); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const PALETTE = {
  man: [[0xf2efe6, 0xece4cf, 0xd8c9a8, 0x8a6a48, 0x77726a, 0x46526b], [0xf4f1ea, 0xa8342c, 0xf4f1ea, 0xd9cfb4, 0x3a3a3a]],
  woman: [[0x26232e, 0x5a1f2a, 0x24406a, 0x23564f, 0x543566, 0x7a4426], [0x1b1820, 0x45222f, 0x2b4568, 0x75634e, 0xded4c2]],
  child: [[0xe8e0cc, 0x2f7f7a, 0xb85c38, 0x6a5aa0, 0x4f7f3a, 0xc08a2a], [0xf4f1ea, 0xc9546a, 0xe0b040, 0x4a7ab0]],
};
const TRIBE = [0xd8553a, 0x3a6fd8, 0x2f9a50, 0xd4a017, 0x8a4ac0, 0x1f9f9f];
const SCATTER = new Set(['field', 'pasture', 'salt_pan', 'grove', 'gate']);
const NEAR = 30, FAR = 320, MAX_NEAR = 260; // camera distance in scene units
const HEIGHT = 0.5 / 1.74; // scene units per metre: an adult is 0.5 units, the scale the buildings were normalised to

// path(a, b) -> {pts, cum, L} in map metres (road walking from world.html); boost(d) = distance enlargement factor
export function createVillagePeople({ scene, camera, sch, anim, buildings, S, groundH, path, walkSpeed, boost }) {
  const P = sch.people, N = P.length, ACT = sch.acts.map((a) => a[0]);
  const actAt = (p, h) => ACT[ALPHA.indexOf(p[7][h])] || '';
  const type = P.map((p) => {
    const female = p[2] === 1, age = p[3], role = sch.roles[p[4]]?.[0];
    if (age < 13) return female ? 'girl' : 'boy';
    if (age >= 60) return female ? 'elderF' : 'elderM';
    if (female) return 'woman';
    return ['GrandSheikh', 'Sheikh', 'Imam', 'Qadi'].includes(role) ? 'sheikh' : 'man';
  });
  const colors = P.map((p, i) => {
    const pal = PALETTE[/boy|girl/.test(type[i]) ? 'child' : p[2] === 1 ? 'woman' : 'man'], pick = (a, s) => new THREE.Color(a[Math.floor(hash(p[0], s) * a.length)]);
    return [pick(pal[0], 1), pick(pal[1], 2), new THREE.Color(TRIBE[p[1] % TRIBE.length])];
  });
  // hours in which the congregation prays: the imam and muezzin keep their activity label all day
  const prayerHour = Array.from({ length: 24 }, (_, h) => P.some((p) => actAt(p, h) === 'pray_mosque'));
  const counts = {}; type.forEach((t) => counts[t] = (counts[t] || 0) + 1);
  const crowd = createCrowd(scene, anim, counts);

  // building footprints, hashed on a coarse grid
  const CELL = 6, grid = new Map(), box = new THREE.Box3(), size = new THREE.Vector3();
  for (const g of buildings) {
    g.updateMatrixWorld(true); box.setFromObject(g).getSize(size);
    const b = { kind: g.userData.o[0], x: g.position.x, z: g.position.z, r: Math.max(size.x, size.z) * 0.5 };
    const k = Math.floor(b.x / CELL) + ',' + Math.floor(b.z / CELL); (grid.get(k) || grid.set(k, []).get(k)).push(b);
  }
  const anchor = (x, z) => {
    let best = null, bd = 1e9; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of grid.get((cx + i) + ',' + (cz + j)) || []) { const d = Math.hypot(b.x - x, b.z - z) - b.r; if (d < bd) { bd = d; best = b; } }
    return bd < 1.5 ? best : null;
  };

  // how deep point (x, z) is inside any building other than `own` and the flat ground kinds (0 = free)
  const blocked = (x, z, own) => {
    let worst = 0; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of grid.get((cx + i) + ',' + (cz + j)) || []) if (b !== own && b.kind !== 'pasture' && b.kind !== 'grove') worst = Math.max(worst, b.r * 0.9 - Math.hypot(b.x - x, b.z - z));
    return worst;
  };
  // one prayer direction for the whole map: the one whose rows behind the mosque fall on the most open ground
  const qibla = new THREE.Vector2(1, 0), mosque = [...grid.values()].flat().find((b) => b.kind === 'mosque');
  if (mosque) {
    let best = 1e9;
    for (let k = 0; k < 16; k++) {
      const q = new THREE.Vector2(Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)); let bad = 0;
      for (let row = 1; row <= 16; row++) for (let col = -8; col <= 8; col++) { const back = mosque.r + 0.8 + row, side = col; if (blocked(mosque.x - q.x * back - q.y * side, mosque.z - q.y * back + q.x * side, mosque) > 0) bad++; }
      if (bad < best) { best = bad; qibla.copy(q); }
    }
  }

  // where everybody stands during hour h: [x, z, heading] per person (computed once per hour of the day)
  const spots = [];
  function spotsAt(h) {
    if (spots[h]) return spots[h];
    const out = new Float32Array(N * 3), rows = new Map(), crowded = new Map();
    const stop = P.map((p) => { const k = ALPHA.indexOf(p[6][h]); return [p[5][k * 2] * S, p[5][k * 2 + 1] * S]; });
    const at = stop.map(([x, z]) => anchor(x, z));
    at.forEach((b) => b && crowded.set(b, (crowded.get(b) || 0) + 1));
    P.forEach((p, i) => {
      const b = at[i], a = actAt(p, h), u = hash(p[0], 3), v = hash(p[0], 4);
      let [x, z] = stop[i], face = hash(p[0], 5) * 6.283;
      if (b && b.kind === 'mosque' && /pray|call_prayer/.test(a)) {
        // rows facing the qibla: imam alone in front, then men and boys, women and girls further back
        const imam = a === 'lead_prayer', group = p[2] === 1 ? 1 : 0, key = b.x + ',' + b.z + ',' + group;
        const n = imam ? 0 : rows.get(key) || 0; if (!imam) rows.set(key, n + 1);
        const col = imam ? 0 : ((n % 24) % 2 ? 1 : -1) * Math.ceil((n % 24) / 2), row = imam ? 0 : 1 + Math.floor(n / 24) + (group ? 9 : 0);
        const back = b.r + 0.6 + row * 0.75, side = col * 0.45;
        x = b.x - qibla.x * back - qibla.y * side; z = b.z - qibla.y * back + qibla.x * side;
        face = Math.atan2(qibla.x, qibla.y);
      } else if (b) {
        const n = crowded.get(b), flat = SCATTER.has(b.kind);
        // try a few places round the building and keep the first that is not inside a neighbouring tent or house
        let bestDepth = 1e9;
        for (let tries = 0; tries < 8 && bestDepth > 0; tries++) {
          const ang = (u + tries * 0.381966) * 6.283, w = (v + tries * 0.17) % 1;
          const rad = flat ? Math.sqrt(w) * b.r * 0.95 : b.r * 0.9 + 0.1 + w * Math.min(3.5, 0.45 + Math.sqrt(n) * 0.18);
          const cx = b.x + Math.sin(ang) * rad, cz = b.z + Math.cos(ang) * rad, depth = flat ? 0 : blocked(cx, cz, b);
          if (depth < bestDepth) { bestDepth = depth; x = cx; z = cz; if (!flat) face = ang + Math.PI + (hash(p[0], 6) - 0.5); }
        }
      } else { x += (u - 0.5) * 2.4; z += (v - 0.5) * 2.4; }
      if (/pray/.test(a)) face = Math.atan2(qibla.x, qibla.y);
      out.set([x, z, face], i * 3);
    });
    return (spots[h] = out);
  }

  // distant view: one tribe-coloured dot per person, as before
  const dots = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.25, 0.8, 2, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), N);
  dots.frustumCulled = false; scene.add(dots);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 10; ring.visible = false; scene.add(ring);

  const pos = new Float32Array(N * 2), ys = new Float32Array(N), shown = new Uint8Array(N); // 0 not drawn, 1 character, 2 dot
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), sphere = new THREE.Sphere(), m = new THREE.Matrix4(), tmp = new THREE.Vector3();
  const grown = new Float32Array(N), paths = new Array(N), here = [0, 0, 0, false];
  let stats = { near: 0, mid: 0, dots: 0, tris: 0 };

  // where person i is during hour h, f of the hour gone: walking from last hour's spot at walkSpeed, then standing
  function walk(i, h, f, from, to) {
    const k = i * 3, x0 = from[k], z0 = from[k + 1], x1 = to[k], z1 = to[k + 1];
    here[0] = x1; here[1] = z1; here[2] = to[k + 2]; here[3] = false;
    if (Math.abs(x1 - x0) + Math.abs(z1 - z0) < 0.35) return here;
    if (!paths[i] || paths[i].h !== h) { paths[i] = path([x0 / S, z0 / S], [x1 / S, z1 / S]); paths[i].h = h; }
    const { pts, cum, L } = paths[i], s = f * walkSpeed; if (s >= L) return here;
    let j = 1; while (j < cum.length - 1 && cum[j] < s) j++;
    const a = pts[j - 1], b = pts[j], u = (s - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    here[0] = (a[0] + (b[0] - a[0]) * u) * S; here[1] = (a[1] + (b[1] - a[1]) * u) * S; here[2] = Math.atan2(b[0] - a[0], b[1] - a[1]); here[3] = true;
    return here;
  }

  return {
    count: N, crowd,
    position: (i, v = new THREE.Vector3()) => v.set(pos[i * 2], ys[i], pos[i * 2 + 1]),
    stats: () => stats,
    // filter(p, activityKey) -> true if hidden by the top bar; showSleepers: sleepers are listed on purpose
    update(simHour, time, filter, showSleepers, followed) {
      const h = Math.floor(simHour) % 24, f = simHour - Math.floor(simHour);
      const from = spotsAt((h + 23) % 24), to = spotsAt(h);
      camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      crowd.begin(time); let nd = 0, near = 0, mid = 0; ring.visible = false;
      for (let i = 0; i < N; i++) {
        const p = P[i], [x, z, heading, moving] = walk(i, h, f, from, to), y = groundH(x / S, z / S);
        pos[i * 2] = x; pos[i * 2 + 1] = z; ys[i] = y; shown[i] = 0;
        const a = actAt(p, h);
        if (filter(p, a)) continue;
        sphere.center.set(x, y + 0.8, z); sphere.radius = 2.5;
        const d = camera.position.distanceTo(sphere.center), unit = HEIGHT * boost(d); grown[i] = unit;
        if (followed === i) { ring.visible = true; ring.position.set(x, y + 0.12, z); ring.scale.setScalar(unit * 1.9); }
        if (!frustum.intersectsSphere(sphere)) continue;
        const asleep = a === 'sleep_home' && !moving;
        if (d > FAR || (asleep && showSleepers)) {
          m.makeScale(2.2, 2.2, 2.2).setPosition(x, y + 0.6, z); dots.setMatrixAt(nd, m); dots.setColorAt(nd, colors[i][2]); nd++; shown[i] = 2; continue;
        }
        if (asleep) continue; // indoors
        const child = type[i] === 'boy' || type[i] === 'girl';
        const list = (a === 'lead_prayer' || a === 'call_prayer') && !prayerHour[h] ? ['idle2'] : VILLAGE_ANIM[a] || ['idle', 'idle2'];
        const clip = moving ? (child && a === 'play' ? 'run' : CARRYING.has(a) ? 'carry' : 'walk') : list[Math.floor(hash(p[0], 8) * list.length)];
        const isNear = d < NEAR && near < MAX_NEAR; if (isNear) near++; else mid++;
        crowd.add(type[i], isNear, x, y, z, heading, unit, clip, hash(p[0], 9), colors[i]); shown[i] = 1;
      }
      dots.count = nd; dots.instanceMatrix.needsUpdate = true; if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
      stats = { near, mid, dots: nd, tris: crowd.end() };
    },
    // screen position of person i (chest), or null if not drawn
    screen(i) {
      if (!shown[i]) return null;
      tmp.set(pos[i * 2], ys[i] + (shown[i] === 2 ? 0.8 : grown[i] * 0.95), pos[i * 2 + 1]).project(camera);
      return tmp.z > 1 ? null : { x: (tmp.x + 1) / 2 * innerWidth, y: (1 - tmp.y) / 2 * innerHeight };
    },
    pick(cx, cy) {
      let best = null, bd = 1e9; const pxPerUnit = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
      for (let i = 0; i < N; i++) {
        const s = this.screen(i); if (!s) continue;
        const reach = Math.max(8, grown[i] * 0.8 * pxPerUnit / camera.position.distanceTo(tmp.set(pos[i * 2], ys[i], pos[i * 2 + 1]))), d = Math.hypot(s.x - cx, s.y - cy);
        if (d < reach && d < bd) { bd = d; best = i; }
      }
      return best;
    },
  };
}
