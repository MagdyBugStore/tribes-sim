// Village people: robed characters generated in code and skinned to the 20-bone rig in rig.js.
// Motion comes from assets/anim.json (tools/bake_anims.mjs) plus a few poses authored here (floor sitting, prayer).
// Rendering: one InstancedMesh per body type and level of detail; skinning runs in the vertex shader from a
// bone-matrix texture, so 1000 animated people cost 14 draw calls and no per-person skeleton on the CPU.
import * as THREE from 'three';
import { BONES, PARENT } from './rig.js';

const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- body types
// H = height in metres; colours that vary per person (robe, head cloth, tribe sash) are chosen in people.js.
export const TYPES = {
  man:    { H: 1.74, head: 0.066, beard: 0x241a12, dress: 'ghutra' },
  sheikh: { H: 1.76, head: 0.066, beard: 0x1c140e, dress: 'ghutra', bisht: 0x3a2616 },
  elderM: { H: 1.68, head: 0.068, beard: 0xe8e4dc, dress: 'ghutra', bisht: 0x6a5236, stoop: 0.22 },
  woman:  { H: 1.62, head: 0.067, dress: 'hijab' },
  elderF: { H: 1.55, head: 0.069, dress: 'hijab', stoop: 0.24 },
  boy:    { H: 1.18, head: 0.086, dress: 'cap' },
  girl:   { H: 1.16, head: 0.086, dress: 'scarf' },
};

function skeleton(T) {
  const H = T.H, s = (x, y, z = 0) => V(x * H, y * H, z * H);
  const j = [s(0, .53), s(0, .585), s(0, .65), s(0, .715), s(0, .83), s(0, .865)];
  for (const d of [1, -1]) j.push(s(d * .035, .79), s(d * .105, .795), s(d * .255, .795), s(d * .39, .795));
  for (const d of [1, -1]) j.push(s(d * .055, .50), s(d * .055, .28), s(d * .055, .05));
  return j;
}

// ---------------------------------------------------------------- geometry
// part: 0 = fixed vertex colour, 1 = robe tint, 2 = head cloth tint, 3 = tribe sash tint
class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.part = []; this.si = []; this.sw = []; this.idx = []; }
  vert(p, color, part, weights) {
    const w = weights.filter((e) => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, e) => a + e[1], 0);
    this.p.push(p.x, p.y, p.z); const c = new THREE.Color(color); this.c.push(c.r, c.g, c.b); this.part.push(part);
    for (let i = 0; i < 4; i++) { this.si.push(w[i] ? w[i][0] : 0); this.sw.push(w[i] ? w[i][1] / sum : 0); }
    return this.p.length / 3 - 1;
  }
  // grid of points f(u in 0..1 around, v index along) -> quads
  sheet(cols, rows, f, color, part, weight, closed = true, flip = false) {
    const base = this.p.length / 3, n = closed ? cols : cols + 1;
    for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) { const p = f(k / cols, r); this.vert(p, color, part, weight(p, r)); }
    for (let r = 0; r < rows - 1; r++) for (let k = 0; k < cols; k++) {
      const a = base + r * n + k, b = base + r * n + (k + 1) % n, c = a + n, d = b + n;
      if (flip) this.idx.push(a, c, b, b, c, d); else this.idx.push(a, b, c, b, d, c);
    }
  }
  ball(center, rx, ry, rz, color, part, bone, seg = 8, rings = 6, keep = null) {
    const base = this.p.length / 3, dirs = [];
    for (let r = 0; r <= rings; r++) for (let k = 0; k <= seg; k++) {
      const th = Math.PI * r / rings, ph = 2 * Math.PI * k / seg, d = V(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
      dirs.push(d); this.vert(V(center.x + d.x * rx, center.y + d.y * ry, center.z + d.z * rz), color, part, [[bone, 1]]);
    }
    for (let r = 0; r < rings; r++) for (let k = 0; k < seg; k++) {
      const a = r * (seg + 1) + k, b = a + 1, c = a + seg + 1, d = c + 1;
      for (const t of [[a, c, b], [b, c, d]]) {
        if (keep && !keep(V(0, 0, 0).add(dirs[t[0]]).add(dirs[t[1]]).add(dirs[t[2]]).normalize())) continue;
        this.idx.push(base + t[0], base + t[1], base + t[2]);
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('part', F(this.part, 1));
    g.setAttribute('sIdx', F(this.si, 4)); g.setAttribute('sWgt', F(this.sw, 4)); g.setIndex(this.idx); g.computeVertexNormals();
    return g;
  }
}

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// weights for anything hanging from the shoulders to the ankles (robe, cloak)
function robeWeights(H) {
  return (p) => {
    const y = p.y / H;
    if (y >= .53) {
      const chain = [[.53, B.Hips], [.60, B.Spine], [.67, B.Spine1], [.74, B.Spine2]];
      let i = 0; while (i < 2 && y > chain[i + 1][0]) i++;
      const t = smooth(chain[i][0], chain[i + 1][0], y);
      return [[chain[i][1], 1 - t], [chain[i + 1][1], t]];
    }
    const left = smooth(-.07, .07, p.x / H), leg = smooth(.53, .40, y) * 0.92, shin = smooth(.33, .22, y);
    return [[B.Hips, 1 - leg], [B.LeftUpLeg, leg * (1 - shin) * left], [B.RightUpLeg, leg * (1 - shin) * (1 - left)],
      [B.LeftLeg, leg * shin * left], [B.RightLeg, leg * shin * (1 - left)]];
  };
}

function buildGeometry(name, hi) {
  const T = TYPES[name], H = T.H, J = skeleton(T), m = new Mesher();
  const female = name === 'woman' || name === 'elderF' || name === 'girl';
  const seg = hi ? 14 : 6, skin = 0xb9825a, dark = 0x1a1210;
  // robe: [height, half width, half depth] as fractions of H
  const prof = female
    ? [[.03, .145, .125], [.16, .128, .108], [.30, .110, .090], [.42, .100, .078], [.52, .098, .072], [.60, .082, .062], [.70, .092, .072], [.775, .108, .064], [.815, .090, .052], [.84, .036, .036]]
    : [[.045, .118, .098], [.16, .108, .088], [.30, .098, .078], [.42, .092, .070], [.52, .088, .066], [.60, .084, .062], [.70, .104, .070], [.775, .122, .064], [.815, .100, .052], [.84, .034, .034]];
  const rows = hi ? prof : prof.filter((_, i) => [0, 2, 4, 7, 9].includes(i));
  const ring = (R, grow, a0 = 0, a1 = 2 * Math.PI) => (u, r) => { const a = a0 + (a1 - a0) * u; return V(Math.sin(a) * R[r][1] * grow * H, R[r][0] * H, Math.cos(a) * R[r][2] * grow * H); };
  const rw = robeWeights(H);
  m.sheet(seg, rows.length, ring(rows, 1), 0xffffff, 1, rw);
  // sash in the tribe colour
  m.sheet(seg, 2, ring([[.575, .090, .068], [.615, .088, .067]], 1), 0xffffff, 3, rw);
  // outer cloak (bisht), open at the front, gold edge
  if (T.bisht !== undefined) {
    const cl = prof.filter((r) => r[0] > .1 && r[0] < .83), a0 = 0.5, a1 = 2 * Math.PI - 0.5;
    m.sheet(seg, cl.length, ring(cl, 1.17, a0, a1), T.bisht, 0, rw, false);
    for (const a of [a0, a1]) m.sheet(1, cl.length, ring(cl, 1.19, a - .07, a + .07), 0xc9a13b, 0, rw, false);
  }
  // arms: sleeve tube, hand
  for (const side of [1, -1]) {
    const [Sh, Ar, Fo, Ha] = side > 0 ? [B.LeftShoulder, B.LeftArm, B.LeftForeArm, B.LeftHand] : [B.RightShoulder, B.RightArm, B.RightForeArm, B.RightHand];
    const wrist = female ? .042 : .030, xs = hi ? [[.07, .050], [.14, .046], [.22, .038], [.255, .036], [.29, .036], [.385, wrist]] : [[.07, .050], [.255, .036], [.385, wrist]];
    const cloak = T.bisht !== undefined;
    m.sheet(hi ? 8 : 4, xs.length, (u, r) => { const a = u * 2 * Math.PI, rad = xs[r][1] * H * (cloak ? 1.12 : 1); return V(side * xs[r][0] * H, J[Ar].y + Math.cos(a) * rad, Math.sin(a) * rad); },
      cloak ? T.bisht : 0xffffff, cloak ? 0 : 1, (p) => {
        const x = Math.abs(p.x) / H, sh = 1 - smooth(.07, .15, x), el = smooth(.225, .285, x);
        return [[B.Spine2, sh * .6], [Sh, sh * .4], [Ar, (1 - sh) * (1 - el)], [Fo, el]];
      }, true, side < 0);
    m.ball(V(side * .412 * H, J[Ha].y, 0), .028 * H, .014 * H, .022 * H, skin, 0, Ha, hi ? 6 : 4, hi ? 4 : 2);
  }
  // legs (seen only when the robe lifts) and sandals
  for (const side of [1, -1]) {
    const [Up, Lo, Ft] = side > 0 ? [B.LeftUpLeg, B.LeftLeg, B.LeftFoot] : [B.RightUpLeg, B.RightLeg, B.RightFoot];
    if (hi) m.sheet(6, 3, (u, r) => { const a = u * 2 * Math.PI, y = [.50, .28, .04][r], rad = [.036, .028, .02][r] * H; return V(J[Up].x + Math.sin(a) * rad, y * H, Math.cos(a) * rad); },
      female ? 0x2b2230 : 0xd9d2c3, 0, (p, r) => r === 0 ? [[Up, 1]] : r === 1 ? [[Up, .5], [Lo, .5]] : [[Lo, 1]], true, true);
    m.ball(V(J[Ft].x, .022 * H, .028 * H), .030 * H, .022 * H, .062 * H, 0x5a3a22, 0, Ft, hi ? 8 : 4, hi ? 4 : 2);
  }
  // head
  const hr = T.head * H, hc = V(0, .865 * H + hr * 0.85, 0.004 * H), hd = B.Head;
  m.ball(hc, hr * .92, hr * 1.08, hr, skin, 0, hd, hi ? 12 : 6, hi ? 9 : 4);
  const at = (x, y, z) => V(hc.x + x * hr, hc.y + y * hr, hc.z + z * hr);
  if (hi) {
    for (const x of [-.34, .34]) { m.ball(at(x, .10, .91), hr * .11, hr * .09, hr * .07, dark, 0, hd, 5, 4); m.ball(at(x, .30, .90), hr * .20, hr * .045, hr * .07, 0x2a1c12, 0, hd, 5, 3); }
    m.ball(at(0, -.10, .98), hr * .11, hr * .20, hr * .14, 0xad7650, 0, hd, 5, 4);
    m.ball(at(0, -.43, .90), hr * .22, hr * .055, hr * .06, 0x8a4a3c, 0, hd, 5, 3);
  }
  if (T.beard !== undefined) {
    m.ball(at(0, -.42, .12), hr * .97, hr * .82, hr * .93, T.beard, 0, hd, hi ? 12 : 6, hi ? 8 : 4, (d) => d.z > .1 && d.y < .05);
    if (hi) m.ball(at(0, -.30, .94), hr * .40, hr * .09, hr * .10, T.beard, 0, hd, 6, 3);
  }
  // ---- head wear
  const drapeW = (p) => { const t = smooth(.865 * H, .79 * H, p.y); return [[hd, 1 - t], [B.Spine2, t]]; };
  // cloth shell round the head with an opening for the face
  const shell = (scale, color, part, faceZ, faceLow) => m.ball(at(0, .06, -.04), hr * .92 * scale, hr * 1.08 * scale, hr * scale, color, part, hd, hi ? 16 : 8, hi ? 12 : 6,
    (d) => !(d.z > faceZ && d.y < .45 && d.y > faceLow));
  // cloth hanging below the head; a0..a1 is the covered angle (0 = front)
  const drape = (levels, a0, a1, color, part, closed) => m.sheet(hi ? 16 : 8, levels.length, (u, r) => {
    const a = a0 + (a1 - a0) * u, [y, rx, rz] = levels[r];
    return V(Math.sin(a) * rx * H, y === null ? hc.y : y * H, Math.cos(a) * rz * H + (y === null ? 0 : -.004 * H));
  }, color, part, drapeW, closed, false);
  const side = T.head * 1.12;
  if (T.dress === 'ghutra') {
    shell(1.12, 0xffffff, 2, .45, -1);
    drape([[null, side * .94, side], [.865, .090, .078], [.795, .128, .088], [.745, .118, .098]], 1.15, 2 * Math.PI - 1.15, 0xffffff, 2, false);
    for (const k of [.62, .76]) m.sheet(hi ? 16 : 8, 2, (u, r) => { const a = u * 2 * Math.PI, s = Math.sqrt(1 - k * k) * 1.19 + (r ? -.05 : .05); return V(Math.sin(a) * hr * s, hc.y + (k + (r ? .07 : -.02)) * hr * 1.17, hc.z - .04 * hr + Math.cos(a) * hr * s * 1.05); }, 0x111111, 0, () => [[hd, 1]]);
  } else if (T.dress === 'hijab' || T.dress === 'scarf') {
    shell(1.13, 0xffffff, 2, .50, -.88);
    const long = T.dress === 'hijab';
    drape([[.882, .050, .056], [.835, .074, .066], [.785, long ? .138 : .112, long ? .092 : .082], [long ? .70 : .76, long ? .142 : .116, long ? .100 : .086]], 0, 2 * Math.PI, 0xffffff, 2, true);
  } else { // boys: short hair and a white cap
    m.ball(at(0, .10, -.10), hr * .98, hr * 1.06, hr * 1.02, 0x1d140d, 0, hd, hi ? 12 : 6, hi ? 8 : 4, (d) => !(d.z > .35 && d.y < .6) && d.y > -.35);
    m.ball(at(0, .52, -.10), hr * .80, hr * .72, hr * .84, 0xffffff, 2, hd, hi ? 12 : 6, hi ? 6 : 3, (d) => d.y > .05);
  }
  return m.geometry();
}

// ---------------------------------------------------------------- authored poses
const Q = () => new THREE.Quaternion();
const AX = V(1, 0, 0);
const pitch = (a) => Q().setFromAxisAngle(AX, a);
const aim = (from, x, y, z) => Q().setFromUnitVectors(from, V(x, y, z).normalize());
const DOWN = V(0, -1, 0);
// pose = {hip: hipHeight/restHipHeight, q: [world delta from T-pose per bone]}
function makePose({ hip = 1, spine = 0, head = 0, arm, fore, leg, shin, foot = 0 }) {
  const q = BONES.map(Q);
  const set = (names, v) => names.forEach((n) => q[B[n]].copy(v));
  set(['Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder'], pitch(spine));
  set(['Neck', 'Head'], pitch(spine + head));
  for (const [s, pre] of [[1, 'Left'], [-1, 'Right']]) {
    const out = V(s, 0, 0);
    set([pre + 'Arm'], aim(out, arm[0] * s, arm[1], arm[2]));
    set([pre + 'ForeArm', pre + 'Hand'], aim(out, fore[0] * s, fore[1], fore[2]));
    set([pre + 'UpLeg'], aim(DOWN, leg[0] * s, leg[1], leg[2]));
    set([pre + 'Leg'], aim(DOWN, shin[0] * s, shin[1], shin[2]));
    set([pre + 'Foot'], pitch(foot));
  }
  return { hip, q };
}
const STAND = { arm: [.22, -.97, .02], fore: [.12, -.98, .1], leg: [0, -1, 0], shin: [0, -1, 0] };
const PRAY = {
  qiyam: makePose({ ...STAND, head: .22, arm: [.30, -.92, .18], fore: [-.82, -.12, .56] }),
  ruku: makePose({ ...STAND, spine: 1.42, head: -.15, arm: [.14, -.92, -.05], fore: [.02, -1, -.1] }),
  sujud: makePose({ hip: .50, spine: 1.92, head: -.25, arm: [.42, -.86, .28], fore: [-.10, -.22, .97], leg: [.10, -.84, .52], shin: [0, -.06, -1], foot: 1.2 }),
  julus: makePose({ hip: .27, head: .25, arm: [.18, -.97, .10], fore: [-.06, -.78, .62], leg: [.12, -.30, .95], shin: [0, -.06, -1], foot: 1.3 }),
};
const FLOOR = makePose({ hip: .17, head: .05, arm: [.28, -.93, .2], fore: [-.12, -.55, .82], leg: [.78, -.10, .62], shin: [-.93, -.06, .35], foot: 0 });
const SLEEP = (() => { const p = makePose({ ...STAND }); const lay = pitch(-Math.PI / 2); p.q.forEach((q) => q.premultiply(lay)); p.hip = .14; return p; })();

const mix = (a, b, t) => ({ hip: lerp(a.hip, b.hip, t), q: a.q.map((q, i) => Q().slerpQuaternions(q, b.q[i], t)) });

function authoredClips(mocap) {
  const clips = {};
  // one rak'a, held long enough to read from the village camera
  const seq = [['qiyam', 5], ['ruku', 2.5], ['qiyam', 1.5], ['sujud', 2.5], ['julus', 1.5], ['sujud', 2.5], ['julus', 1]];
  const total = seq.reduce((a, s) => a + s[1], 0), fps = 6, pray = [];
  for (let f = 0; f < Math.round(total * fps); f++) {
    let t = f / fps, i = 0; while (t >= seq[i][1]) { t -= seq[i][1]; i++; }
    const next = PRAY[seq[(i + 1) % seq.length][0]], left = seq[i][1] - t;
    pray.push(left < 0.7 ? mix(PRAY[seq[i][0]], next, smooth(0, 1, 1 - left / 0.7)) : PRAY[seq[i][0]]);
  }
  clips.pray = { duration: total, poses: pray };
  // floor sitting: legs folded (authored), upper body motion borrowed from the chair-sitting clips
  const upper = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand'].map((n) => B[n]);
  for (const [name, src] of [['sit', 'sitTalk'], ['sitClap', 'sitClap']]) {
    const c = mocap[src];
    clips[name] = { duration: c.duration, poses: c.poses.map((p) => ({ hip: FLOOR.hip, q: FLOOR.q.map((q, i) => upper.includes(i) ? p.q[i] : q) })) };
  }
  clips.sleep = { duration: 4, poses: [SLEEP, SLEEP] };
  return clips;
}

function decodeClips(anim) {
  const out = {}, stride = BONES.length * 4 + 1;
  for (const [name, c] of Object.entries(anim.clips)) {
    const bin = atob(c.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const d = new Int16Array(u8.buffer);
    out[name] = { duration: c.duration, poses: Array.from({ length: c.frames }, (_, f) => ({
      hip: d[f * stride + stride - 1] / 10000,
      q: BONES.map((_, i) => { const k = f * stride + i * 4; return new THREE.Quaternion(d[k] / 32767, d[k + 1] / 32767, d[k + 2] / 32767, d[k + 3] / 32767).normalize(); }),
    })) };
  }
  return out;
}

// bone matrices for every frame of every clip, for one body type: row = frame, 3 texels per bone (3x4 matrix)
function animTexture(T, clips, order) {
  const J = skeleton(T), nB = BONES.length, frames = order.reduce((a, n) => a + clips[n].poses.length, 0);
  const data = new Float32Array(nB * 3 * frames * 4), m = new THREE.Matrix4(), pos = BONES.map(() => V(0, 0, 0)), tmp = V(0, 0, 0), one = V(1, 1, 1);
  const stoop = T.stoop ? pitch(T.stoop) : null, upright = new Set(['sleep', 'pray']);
  let row = 0;
  for (const name of order) for (const pose of clips[name].poses) {
    const q = stoop && !upright.has(name) ? pose.q.map((v, i) => (i >= 1 && i <= 13) ? stoop.clone().multiply(v) : v) : pose.q;
    for (let i = 0; i < nB; i++) {
      const p = PARENT[i];
      if (p < 0) pos[i].set(J[i].x, J[i].y * pose.hip, J[i].z);
      else pos[i].copy(J[i]).sub(J[p]).applyQuaternion(q[p]).add(pos[p]);
      tmp.copy(J[i]).applyQuaternion(q[i]);
      m.compose(tmp.subVectors(pos[i], tmp), q[i], one);
      const e = m.elements, k = (row * nB * 3 + i * 3) * 4;
      data.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], k);
    }
    row++;
  }
  const t = new THREE.DataTexture(data, nB * 3, frames, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- material
const SKIN_PARS = `
attribute vec4 sIdx; attribute vec4 sWgt; attribute float part; attribute vec4 iAnim; attribute vec3 iRobe; attribute vec3 iHead; attribute vec3 iSash;
uniform sampler2D uAnim; uniform float uTime;
mat4 boneAt(int bone, int frame) {
  int x = bone * 3;
  return transpose(mat4(texelFetch(uAnim, ivec2(x, frame), 0), texelFetch(uAnim, ivec2(x + 1, frame), 0), texelFetch(uAnim, ivec2(x + 2, frame), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 skinAt(int frame) {
  mat4 m = boneAt(int(sIdx.x), frame) * sWgt.x;
  if (sWgt.y > 0.0) m += boneAt(int(sIdx.y), frame) * sWgt.y;
  if (sWgt.z > 0.0) m += boneAt(int(sIdx.z), frame) * sWgt.z;
  if (sWgt.w > 0.0) m += boneAt(int(sIdx.w), frame) * sWgt.w;
  return m;
}
`;
function material(tex, uTime) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => 'villager';
  mat.onBeforeCompile = (s) => {
    s.uniforms.uAnim = { value: tex }; s.uniforms.uTime = uTime;
    s.vertexShader = SKIN_PARS + s.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        if (part > 2.5) vColor.rgb = iSash; else if (part > 1.5) vColor.rgb = iHead; else if (part > 0.5) vColor.rgb = iRobe;`)
      // iAnim = (first frame, frame count, loops per second, phase)
      .replace('#include <beginnormal_vertex>', `
        float ph = fract(uTime * iAnim.z + iAnim.w) * iAnim.y; float f0 = floor(ph);
        mat4 sm = skinAt(int(iAnim.x + f0)) * (1.0 - (ph - f0)) + skinAt(int(iAnim.x + mod(f0 + 1.0, iAnim.y))) * (ph - f0);
        vec3 objectNormal = mat3(sm) * normal;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = (sm * vec4(position, 1.0)).xyz;');
  };
  return mat;
}

// ---------------------------------------------------------------- crowd
// counts: {type: how many people of that type exist}
export function createCrowd(scene, anim, counts) {
  const mocap = decodeClips(anim), clips = { ...mocap, ...authoredClips(mocap) }, order = Object.keys(clips);
  const info = {}; let row = 0;
  for (const n of order) { info[n] = { start: row, frames: clips[n].poses.length, rate: 1 / clips[n].duration }; row += clips[n].poses.length; }
  const uTime = { value: 0 }, meshes = {}, all = [];
  for (const [name, T] of Object.entries(TYPES)) {
    const max = counts[name] || 0; if (!max) continue;
    const mat = material(animTexture(T, clips, order), uTime);
    meshes[name] = [true, false].map((hi) => {
      const g = buildGeometry(name, hi), attr = (key, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(key, a); return a; };
      const im = new THREE.InstancedMesh(g, mat, max); im.count = 0; im.frustumCulled = false; scene.add(im);
      const L = { im, H: T.H, anim: attr('iAnim', 4), robe: attr('iRobe', 3), head: attr('iHead', 3), sash: attr('iSash', 3), tris: g.index.count / 3 };
      all.push(L); return L;
    });
  }
  const shadowGeo = new THREE.CircleGeometry(0.2, 10); shadowGeo.rotateX(-Math.PI / 2);
  const shadows = new THREE.InstancedMesh(shadowGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }), Object.values(counts).reduce((a, b) => a + b, 0));
  shadows.frustumCulled = false; scene.add(shadows);
  const m = new THREE.Matrix4(), q = Q(), up = V(0, 1, 0), p = V(0, 0, 0), s = V(0, 0, 0);
  return {
    info,
    begin(time) { uTime.value = time; shadows.count = 0; for (const L of all) L.im.count = 0; },
    // scale = scene units per metre
    add(type, near, x, y, z, heading, scale, clip, phase, colors) {
      const L = meshes[type][near ? 0 : 1], i = L.im.count++, c = info[clip] || info.idle;
      q.setFromAxisAngle(up, heading); p.set(x, y + 0.02, z); s.setScalar(scale); m.compose(p, q, s); L.im.setMatrixAt(i, m);
      L.anim.setXYZW(i, c.start, c.frames, c.rate, phase);
      L.robe.setXYZ(i, colors[0].r, colors[0].g, colors[0].b); L.head.setXYZ(i, colors[1].r, colors[1].g, colors[1].b); L.sash.setXYZ(i, colors[2].r, colors[2].g, colors[2].b);
      p.y = y + 0.03; s.setScalar(scale * L.H); m.compose(p, q, s); shadows.setMatrixAt(shadows.count++, m);
    },
    end() {
      let tris = 0;
      for (const L of all) { const n = L.im.count; tris += n * L.tris; L.im.visible = n > 0; if (!n) continue; L.im.instanceMatrix.needsUpdate = true; L.anim.needsUpdate = L.robe.needsUpdate = L.head.needsUpdate = L.sash.needsUpdate = true; }
      shadows.instanceMatrix.needsUpdate = true;
      return tris;
    },
  };
}
