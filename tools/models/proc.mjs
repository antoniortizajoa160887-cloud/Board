import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, resample } from '@gltf-transform/functions';
import * as THREE from 'three';
import sharp from 'sharp';
import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const OUT = '../out';
const G = '../glb';
// clip name -> source file, seconds from, to, samples per second, keep sideways travel?
const CLIPS = {
  idle: ['pip.glb', 0, 8.03, 15], talk: ['ollie.glb', 0, 3.2, 20], cheer: ['coral.glb', 0, 1.53, 24], victory: ['moe.glb', 0, 4.6, 18],
  run: ['zip.glb', 0, 0.5, 30], jump: ['c_jump.glb', 0, 1.87, 30], wave: ['c_wave.glb', 0, 5.33, 20], shrug: ['c_shrug.glb', 0, 2, 20], dance: ['c_dance.glb', 0, 7.73, 20], think: ['c_think.glb', 0, 7, 15],
};
const WHO = {
  ollie: ['idle', 'talk', 'cheer', 'wave', 'shrug', 'think', 'victory', 'dance'],
  zip: ['idle', 'talk', 'cheer', 'wave', 'shrug', 'think', 'victory', 'dance', 'run', 'jump'],
  pip: ['idle', 'talk', 'cheer', 'wave', 'shrug', 'think', 'victory', 'dance'],
  coral: ['idle', 'talk', 'cheer', 'wave', 'shrug', 'think', 'victory', 'dance'],
  moe: ['idle', 'talk', 'cheer', 'wave', 'shrug', 'think', 'victory', 'dance'],
};
const HEAD_CALM = { cheer: 0.3, dance: 0.45, victory: 0.5, wave: 0.6 }; // how much of the head tilt a big round head keeps
const UP_OUT = { ollie: 30, moe: 34, pip: 30, zip: 32, coral: 12 }; // degrees a raised arm is held away from a big head
const ARMS_OUT = { moe: 9, pip: 5, ollie: 5, coral: 3, zip: 3 }; // degrees the upper arms are held away from a round body
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), M = () => new THREE.Matrix4();
const rotOf = (m) => { const p = V(), q = Q(), s = V(); m.decompose(p, q, s); return q.normalize(); };
const posOf = (m) => V().setFromMatrixPosition(m);
function rig(doc) {
  const root = doc.getRoot(); const skin = root.listSkins()[0]; const joints = skin.listJoints(); const ibm = skin.getInverseBindMatrices();
  const byName = new Map(); const info = new Map();
  joints.forEach((n, i) => { const m = M().fromArray(ibm.getElement(i, [])).invert(); byName.set(n.getName(), n); info.set(n, { bindRot: rotOf(m), bindPos: posOf(m), name: n.getName() }); });
  let arm = joints[0].getParentNode?.() ?? null;
  if (!arm) for (const n of root.listNodes()) if (n.listChildren().includes(joints[0])) arm = n;
  const parent = new Map(); for (const n of root.listNodes()) for (const c of n.listChildren()) parent.set(c, n);
  return { doc, joints, byName, info, arm, parent };
}
function sampler(doc) {
  const a = doc.getRoot().listAnimations()[0]; const t = new Map();
  for (const ch of a.listChannels()) { const n = ch.getTargetNode(); const s = ch.getSampler(); const k = n.getName() + '.' + ch.getTargetPath(); const times = Array.from(s.getInput().getArray()); const out = s.getOutput(); t.set(k, { times, get: (i) => out.getElement(i, []) }); }
  return { dur: Math.max(...[...t.values()].map((x) => x.times.at(-1))), at(name, path, time, rest) {
    const c = t.get(name + '.' + path); if (!c) return rest; const ts = c.times; if (time <= ts[0]) return c.get(0); if (time >= ts.at(-1)) return c.get(ts.length - 1);
    let i = 1; while (ts[i] < time) i++; const f = (time - ts[i - 1]) / (ts[i] - ts[i - 1]); const a = c.get(i - 1), b = c.get(i);
    if (path === 'rotation') return Q().fromArray(a).slerp(Q().fromArray(b), f).toArray(); return a.map((v, j) => v + (b[j] - v) * f);
  } };
}
const src = {};
async function source(file) { if (!src[file]) { const d = await io.read(`${G}/${file}`); src[file] = { ...rig(d), anim: sampler(d) }; } return src[file]; }
const local = (n) => M().compose(V().fromArray(n.getTranslation()), Q().fromArray(n.getRotation()), V().fromArray(n.getScale()));
const NEXT = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand' };
const LEGS = { LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
async function character(name) {
  const doc = await io.read(`${G}/${name}.glb`); const T = rig(doc); const root = doc.getRoot(); const buffer = root.listBuffers()[0];
  for (const a of root.listAnimations()) { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((s) => s.dispose()); a.dispose(); }
  const armT = local(T.arm); const armTR = rotOf(armT), armTI = armT.clone().invert();
  // rest = the pose the skin was bound in
  for (const n of T.joints) { const p = T.parent.get(n); const pr = p === T.arm ? armTR : T.info.get(p)?.bindRot; if (!pr) continue; n.setRotation(pr.clone().invert().multiply(T.info.get(n).bindRot).normalize().toArray()); }
  const hipT = T.byName.get('Hips'); hipT.setTranslation(T.info.get(hipT).bindPos.clone().applyMatrix4(armTI).toArray());
  let bytes = 0;
  for (const clip of WHO[name]) {
    const [file, from, to, fps] = CLIPS[clip]; const S = await source(file); const armS = local(S.arm);
    const steps = Math.max(2, Math.round((to - from) * fps) + 1); const times = new Float32Array(steps);
    const rots = new Map(T.joints.map((n) => [n, new Int16Array(steps * 4)])); const hips = new Float32Array(steps * 3); const last = new Map();
    const hs = S.info.get(S.byName.get('Hips')).bindPos, ht = T.info.get(hipT).bindPos, ratio = ht.y / hs.y; let x0 = 0, z0 = 0, x1 = 0, z1 = 0;
    const fix = new Map(); const calm = name === 'coral' ? 1 : HEAD_CALM[clip] ?? 1;
    for (const n of T.joints) { const nm = n.getName(); const s = S.byName.get(nm); let c = Q(); const nx = NEXT[nm] ?? (name === 'coral' && file !== 'coral.glb' ? LEGS[nm] : undefined);
      if (nx && S.byName.get(nx) && T.byName.get(nx)) { const ds = S.info.get(S.byName.get(nx)).bindPos.clone().sub(S.info.get(s).bindPos).normalize(); const dt = T.info.get(T.byName.get(nx)).bindPos.clone().sub(T.info.get(n).bindPos).normalize(); c = Q().setFromUnitVectors(dt, ds); }
      if (nm === 'LeftHand' || nm === 'RightHand') c = fix.get(T.parent.get(n)) ?? Q(); fix.set(n, c); }
    const out = THREE.MathUtils.degToRad((ARMS_OUT[name] ?? 0) - (ARMS_OUT[file.replace('.glb', '')] ?? 0));
    for (let i = 0; i < steps; i++) {
      const time = from + i / fps; times[i] = i / fps; const worldS = new Map([[S.arm, armS]]); const worldT = new Map([[T.arm, armTR]]); const extra = new Map();
      const walk = (n) => { const nm = n.getName(); const m = M().compose(V().fromArray(S.anim.at(nm, 'translation', time, n.getTranslation())), Q().fromArray(S.anim.at(nm, 'rotation', time, n.getRotation())), V().fromArray(S.anim.at(nm, 'scale', time, n.getScale()))); worldS.set(n, worldS.get(S.parent.get(n)).clone().multiply(m)); n.listChildren().forEach((c) => S.info.has(c) && walk(c)); };
      walk(S.byName.get('Hips'));
      const go = (n) => { const nm = n.getName(); const s = S.byName.get(nm); const ws = rotOf(worldS.get(s)); const d = ws.multiply(S.info.get(s).bindRot.clone().invert());
        if (calm < 1 && (nm === 'Head' || nm === 'neck')) { const sp = worldT.get(T.byName.get('Spine')).clone().multiply(T.info.get(T.byName.get('Spine')).bindRot.clone().invert()); d.copy(sp.slerp(d, calm)); }
        let w = d.multiply(fix.get(n)).multiply(T.info.get(n).bindRot);
        if (nm === 'LeftArm' || nm === 'RightArm') { const b = T.info.get(n); const dir = T.info.get(T.byName.get(NEXT[nm])).bindPos.clone().sub(b.bindPos).normalize().applyQuaternion(w.clone().multiply(b.bindRot.clone().invert())); const side = nm === 'LeftArm' ? 1 : -1;
          const ang = side * (out * Math.max(0, -dir.y) - THREE.MathUtils.degToRad(UP_OUT[name]) * THREE.MathUtils.smoothstep(dir.y, 0, 0.8)); extra.set(n, Q().setFromAxisAngle(V().set(0, 0, 1), ang)); }
        const ex = extra.get(n) ?? extra.get(T.parent.get(n)); if (ex) { extra.set(n, ex); w = ex.clone().multiply(w); }
        w.normalize(); worldT.set(n, w); const l = worldT.get(T.parent.get(n)).clone().invert().multiply(w).normalize(); const pv = last.get(n); if (pv && pv.dot(l) < 0) l.set(-l.x, -l.y, -l.z, -l.w); last.set(n, l.clone());
        const a = rots.get(n); [l.x, l.y, l.z, l.w].forEach((v, k) => { a[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, v)) * 32767); }); n.listChildren().forEach((c) => T.info.has(c) && go(c)); };
      go(hipT);
      const ps = posOf(worldS.get(S.byName.get('Hips'))).sub(hs).multiplyScalar(ratio); if (i === 0) { x0 = ps.x; z0 = ps.z; } if (i === steps - 1) { x1 = ps.x; z1 = ps.z; }
      const p = V().set(ps.x, ps.y, ps.z).add(ht); [p.x, p.y, p.z].forEach((v, k) => { hips[i * 3 + k] = v; });
    }
    if (clip === 'run' || clip === 'jump') for (let i = 0; i < steps; i++) { const f = i / (steps - 1); hips[i * 3] -= x0 + (x1 - x0) * f; hips[i * 3 + 2] -= z0 + (z1 - z0) * f; }
    for (let i = 0; i < steps; i++) { const p = V().fromArray(hips, i * 3).applyMatrix4(armTI); p.toArray(hips, i * 3); }
    const an = doc.createAnimation(clip); const input = doc.createAccessor(clip + '-t').setType('SCALAR').setArray(times).setBuffer(buffer);
    for (const n of T.joints) { if (/head_end|headfront/i.test(n.getName())) continue; const o = doc.createAccessor().setType('VEC4').setNormalized(true).setArray(rots.get(n)).setBuffer(buffer); const s = doc.createAnimationSampler().setInput(input).setOutput(o).setInterpolation('LINEAR'); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(n).setTargetPath('rotation').setSampler(s)); bytes += rots.get(n).byteLength; }
    const o = doc.createAccessor().setType('VEC3').setArray(hips).setBuffer(buffer); const s = doc.createAnimationSampler().setInput(input).setOutput(o); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(hipT).setTargetPath('translation').setSampler(s));
  }
  await textures(doc, name, { color: 1024, normal: 512, mr: 0 });
  await doc.transform(prune({ keepAttributes: true }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeWeight: 8 }));
  await io.write(`${OUT}/${name}.glb`, doc); console.log(name, 'clips', Math.round(bytes / 1024) + ' KB', 'file', Math.round(fs.statSync(`${OUT}/${name}.glb`).size / 1024) + ' KB');
}
async function textures(doc, name, want) {
  const mat = doc.getRoot().listMaterials()[0]; const col = mat.getBaseColorTexture(), nor = mat.getNormalTexture(), mr = mat.getMetallicRoughnessTexture();
  if (col) await sharp(Buffer.from(col.getImage())).resize(want.color).webp({ quality: 86, effort: 6 }).toFile(`${OUT}/${name}.webp`);
  if (nor && want.normal) await sharp(Buffer.from(nor.getImage())).resize(want.normal).webp({ quality: 88, effort: 6 }).toFile(`${OUT}/${name}-n.webp`);
  if (mr && want.mr) await sharp(Buffer.from(mr.getImage())).resize(want.mr).webp({ quality: 82, effort: 6 }).toFile(`${OUT}/${name}-m.webp`);
  mat.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setEmissiveTexture(null).setOcclusionTexture(null).setMetallicFactor(want.mr ? 1 : 0).setRoughnessFactor(want.mr ? 1 : 0.62);
  for (const t of doc.getRoot().listTextures()) t.dispose();
}
async function thing(name, want) {
  const doc = await io.read(`${G}/${name}.glb`); for (const a of doc.getRoot().listAnimations()) a.dispose();
  await textures(doc, name, want);
  await doc.transform(dedup(), prune({ keepAttributes: true }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }));
  await io.write(`${OUT}/${name}.glb`, doc); console.log(name, 'file', Math.round(fs.statSync(`${OUT}/${name}.glb`).size / 1024) + ' KB');
}
const arg = process.argv[2];
if (arg === 'chars') for (const n of process.argv[3] ? process.argv[3].split(',') : Object.keys(WHO)) await character(n);
if (arg === 'things') for (const n of process.argv[3].split(',')) await thing(n, { color: 1024, normal: 512, mr: 512 });
