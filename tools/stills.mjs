/**
 * Small pictures for the How-to-play sheets, taken from the real 3D figures.
 * Run through the picture helper with the dev server on: it opens the game in test mode, puts a figure into an empty scene and saves
 * the drawing with a clear background as public/art/how/<name>.webp (needs Python with Pillow).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('../public/art/how/', import.meta.url).pathname;

export default async t => {
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
  await t.p.evaluate(() => { window.__ll.profile.seen.push('eel'); window.__ll.openGame('eel'); });
  for (let i = 0; i < 60; i++) { await t.p.evaluate(() => window.__ll.step(100, 16.5)); await t.sleep(30); if (await t.p.evaluate(() => !!window.__ll.open.value?.view?.test)) break; }
  await t.p.evaluate(() => {
    const { stage } = window.__ll, r = stage.renderer, S = stage.scene.constructor, C = stage.camera.constructor, V = stage.camera.position.constructor, key = stage.key;
    window.__still = (thing, { from = [0, 0.35, 1], fov = 20, zoom = 1, size = 224 } = {}) => {
      const scene = new S(), cam = new C(fov, 1, 0.05, 100), light = key.clone(false), fill = stage.fill.clone(false); scene.environment = stage.scene.environment; scene.environmentIntensity = 0.75; light.castShadow = false; light.intensity = 2.3; light.position.set(-2, 4, 5); light.target = thing; fill.intensity = 0.5; scene.add(light, fill, thing);
      scene.updateMatrixWorld(true); const box = thing.userData.box ?? null, c = new V(), d = new V(...from).normalize(); let R = 0.55; if (box) { c.set(...box.slice(0, 3)); R = box[3]; }
      cam.position.copy(c).addScaledVector(d, (R / Math.sin((fov / 2) * Math.PI / 180)) / zoom); cam.lookAt(c); const w = r.domElement.width, h = r.domElement.height, ratio = r.getPixelRatio();
      r.setPixelRatio(1); r.setSize(size, size, false); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, cam); const url = r.domElement.toDataURL('image/png'); r.setPixelRatio(ratio); r.setSize(w / ratio, h / ratio, false); scene.remove(thing); return url;
    };
  });
  const shots = await t.p.evaluate(async only => {
    const { Creature } = await import('/src/kit/creature.ts'), { Eel, HERO, MORAYS } = await import('/src/games/eel/body.ts'), { Worm } = await import('/src/rules/eel.ts'), eel = window.__ll.open.value.view.test, out = {}, want = n => !only.length || only.includes(n);
    const make = async (name, kind, { tint, ...o } = {}) => { if (!want(name)) return; const c = await Creature.make(kind, 1); if (tint) c.tint(tint, 0.3); c.tick(0.4); out[name] = window.__still(c, o); };
    await make('puffer', 'puffer', { from: [0.75, 0.3, 1] }); await make('crab', 'crab', { from: [0.2, 0.45, 1] }); await make('jelly', 'jelly', {}); await make('octo', 'octo', { from: [0.2, 0.3, 1] }); await make('bot', 'bot', { from: [0.35, 0.25, 1] }); await make('turtle', 'turtle', { from: [0.8, 0.8, 1] });
    for (const [n, c] of [['jelly-pink', '#ff7ac8'], ['jelly-gold', '#f0b030'], ['jelly-violet', '#a66bff'], ['jelly-teal', '#35d6c4']]) await make(n, 'jelly', { tint: c });
    // The eel's own things: a coiled moray, an urchin, a treat in its bubble, a closed ring round a lit lamp.
    const coil = (look, turns, r, size) => { const w = new Worm(0, 0, 0, size), n = 260; w.pts = []; for (let i = 0; i < n; i++) { const a = -0.5 - i * 0.14 / r * 0.5, k = r + i * 0.0006; w.pts.push({ x: Math.cos(a) * k, y: Math.sin(a) * k, h: 0.3 + Math.max(0, Math.sin((i / n) * 0.1)) }); } w.x = w.pts[0].x; w.y = w.pts[0].y; w.dir = Math.atan2(w.pts[0].y - w.pts[1].y, w.pts[0].x - w.pts[1].x); w.h = w.pts[0].h; void turns; const e = new Eel(look); e.follow(w, 0.3, 1, 0.8); return e; };
    window.__coil = coil;
    if (want('moray')) { const e = coil(MORAYS[0], 1, 1.1, 10); e.userData.box = [0, 0.3, 0.05, 1.62]; out.moray = window.__still(e, { from: [0, 1, 0.75] }); }
    if (want('eel-ring')) { const e = coil(HERO, 1, 1.15, 12); e.userData.box = [0, 0.3, 0.05, 1.66]; out['eel-ring'] = window.__still(e, { from: [0, 1, 0.75] }); }
    const v = eel.view ?? Object.values(eel).find(o => o && o.urchins);
    if (want('urchin')) { const Mesh = v.bubble.constructor, Skin = v.bubble.material.constructor, one = new Mesh(v.urchins.geometry, new Skin({ vertexColors: true, roughness: 0.4 })); one.userData.box = [0, 0.05, 0, 0.62]; out.urchin = window.__still(one, { from: [0, 0.9, 0.7] }); }
    if (want('gift')) { const g = v.gifts[0].group; g.visible = true; for (const [k, i] of Object.entries(v.gifts[0].icons)) i.visible = k === 'shield'; g.position.set(0, 0, 0); g.scale.setScalar(1); g.rotation.set(0, 0, 0); g.userData = { box: [0, 0, 0, 0.5] }; out.gift = window.__still(g, { from: [0, 1, 0.75] }); }
    if (want('lantern')) { const { Lantern } = await import('/src/kit/side/things.ts'), { LOOKS } = await import('/src/games/zip/worlds.ts'), l = new Lantern(LOOKS[0]); l.tick(0, 1); l.userData.box = [0.16, 1.62, -0.5, 1.22]; out.lantern = window.__still(l, { from: [0.25, 0.1, 1] }); }
    // Storm Fort: its toys and the four captains, posed by the game's own code.
    const { makeToys } = await import('/src/games/storm/toys.ts'), { Captain } = await import('/src/games/storm/captain.ts'), { foe } = await import('/src/rules/storm.ts'), { CAPTAIN } = await import('/src/rules/stormBoss.ts'), { Lights } = await import('/src/kit/lights.ts'), lights = new Lights(80);
    // The picture takes in all that can be seen of the toy; `zoom` above 1 comes closer, `up` moves the middle (in heights).
    const { Box3 } = await import('/node_modules/.vite/deps/three.js'), around = (it, [zoom, up = 0]) => { it.updateMatrixWorld(true); const b = new Box3(); it.traverseVisible(o => { if (o.isMesh && !o.isInstancedMesh) b.expandByObject(o); }); const c = b.getCenter(it.position.clone()), z = b.getSize(it.position.clone()); return [c.x, c.y + up * z.y, 0, Math.max(z.x, z.y) / 2 * 1.08 / zoom]; };
    const pose = async (name, toy, f, box, from) => { if (!want(name)) return; const it = await toy(); it.wear(f); for (let i = 0; i < 40; i++) { lights.begin(); f.t += 1 / 60; it.pose(f, f.t, 1 / 60, lights); lights.done(); } it.position.set(0, 0, 0); it.userData.box = around(it, box); out[name] = window.__still(it, { from }); };
    const one = kind => async () => (await makeToys(kind))[0], f = (kind, more = {}) => Object.assign(foe(kind, 0, 0), { dir: 1, t: 1, ...more });
    await pose('toy-crab', one('crab'), f('crab'), [1.05], [0.1, 0.3, 1]); await pose('toy-turret', one('turret'), f('turret', { aim: 0.45 }), [1], [0.1, 0.2, 1]); await pose('toy-barrel', one('thrower'), f('thrower', { state: 1 }), [1], [0.1, 0.2, 1]);
    await pose('toy-crate', one('crate'), f('crate', { gift: 'fan' }), [0.74], [0.5, 0.4, 1]); await pose('toy-cage', one('cage'), f('cage'), [0.92], [0.25, 0.25, 1]); await pose('toy-lock', one('lock'), f('lock'), [0.95], [0.3, 0.25, 1]);
    for (const [k, box, from = [0.1, 0.2, 1]] of [['crab', [1.12]], ['puffer', [1.1], [1, 0.12, 0.62]], ['robot', [1]], ['octo', [1.18, 0.05]]]) await pose(`cap-${k}`, () => Captain.make(k), f('boss', { hp: 100, full: 100, tall: CAPTAIN[k].tall, half: CAPTAIN[k].half }), box, from);
    return out;
  }, only);
  mkdirSync(OUT, { recursive: true });
  for (const [name, url] of Object.entries(shots)) { writeFileSync(`/tmp/still-${name}.png`, Buffer.from(url.split(',')[1], 'base64')); execFileSync('python3', ['-I', '-c', 'import sys; from PIL import Image; i = Image.open(sys.argv[1]).convert("RGBA"); i.resize((160, 160), Image.LANCZOS).save(sys.argv[2], quality=86, method=6)', `/tmp/still-${name}.png`, `${OUT}${name}.webp`]); }
  console.log(Object.keys(shots).join(' '));
};
