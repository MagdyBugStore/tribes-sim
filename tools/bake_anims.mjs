// Bake the Mixamo clips into web3d/assets/anim.json (git-ignored: Mixamo files must not be redistributed raw).
// Only joint rotations (as deltas from the T-pose) and the hip height are kept, for the 20 bones our own
// characters (web3d/characters.js) use. No Mixamo mesh or texture is read into the output.
//   node tools/bake_anims.mjs [mixamo-dir] [out.json]
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vendor = path.join(root, 'web3d/vendor/three');
const SRC = process.argv[2] || '/var/www/ruyati-games-data/files/mixamo';
const OUT = process.argv[3] || path.join(root, 'web3d/assets/anim.json');
const REST = 'Timmy.fbx'; // T-pose of the skeleton the clips were exported on (only joint orientations are used)

const three = pathToFileURL(path.join(vendor, 'three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true }; return n(s, c); }`));
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {}, setAttribute() {} }) };
const warn = console.warn; console.warn = () => {};
const THREE = await import(three);
const { FBXLoader } = await import(pathToFileURL(path.join(vendor, 'addons/loaders/FBXLoader.js')).href);
const { BONES, CLIPS } = await import(pathToFileURL(path.join(root, 'web3d/rig.js')).href);

const load = (file) => { const b = fs.readFileSync(path.join(SRC, file)); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); };
const bonesOf = (o) => BONES.map((n) => { let hit = null; o.traverse((x) => { if (!hit && x.isBone && x.name.replace(/^mixamorig\d*:?/, '') === n) hit = x; }); if (!hit) throw new Error('bone missing: ' + n); return hit; });

const rest = load(REST); rest.updateMatrixWorld(true);
const restBones = bonesOf(rest);
const restInv = restBones.map((b) => b.getWorldQuaternion(new THREE.Quaternion()).invert());
const restHip = restBones[0].getWorldPosition(new THREE.Vector3()).y;

const clips = {};
for (const [name, file] of Object.entries(CLIPS)) {
  const o = load(file + '.fbx'), clip = o.animations.find((a) => a.duration > 0.1);
  const bones = bonesOf(o), mixer = new THREE.AnimationMixer(o); mixer.clipAction(clip).play();
  const frames = Math.max(8, Math.min(48, Math.round(clip.duration * 15)));
  const data = new Int16Array(frames * (BONES.length * 4 + 1)), q = new THREE.Quaternion(), v = new THREE.Vector3();
  for (let f = 0, k = 0; f < frames; f++) {
    mixer.setTime(clip.duration * f / frames); o.updateMatrixWorld(true);
    bones.forEach((b, i) => { b.getWorldQuaternion(q).multiply(restInv[i]).normalize(); for (const c of [q.x, q.y, q.z, q.w]) data[k++] = Math.round(c * 32767); });
    data[k++] = Math.round(bones[0].getWorldPosition(v).y / restHip * 10000); // hip height / T-pose hip height (x, z dropped: in place)
  }
  clips[name] = { frames, duration: +clip.duration.toFixed(3), data: Buffer.from(data.buffer).toString('base64') };
}
console.warn = warn;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ bones: BONES, clips }));
console.log(`wrote ${OUT}: ${Object.keys(clips).length} clips, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
