import { GAP, HEAD, lengthOf, type Lamp, type Reef } from '../src/rules/eel';

/** A simple player: eats until it is long enough, then swims a ring around the nearest dark lamp. */
export function think(r: Reef): number {
  const h = r.hero, dark = r.lamps.filter(l => !l.lit), avoid = (a: number) => {
    // Turns away from danger ahead.
    let best = a, cost = 99;
    for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2]) {
      const t = a + off, x = h.x + Math.cos(t) * 1.25, y = h.y + Math.sin(t) * 1.25; let c = Math.abs(off);
      for (const f of r.foes) c += Math.max(0, 1.5 - Math.hypot(f.x - x, f.y - y)) * 6; for (const m of r.morays) if (m.near({ x, y }, 0, 1.2) >= 0 || Math.hypot(m.x - x, m.y - y) < 1.5) c += 8;
      if (c < cost) { cost = c; best = t; }
    }
    return best;
  };
  const go = (x: number, y: number) => avoid(Math.atan2(y - h.y, x - h.x));
  const group = (l: Lamp) => { const all = r.lamps.filter(o => o.pair === l.pair), x = all.reduce((s, o) => s + o.x, 0) / all.length, y = all.reduce((s, o) => s + o.y, 0) / all.length; return { x, y, r: Math.max(1.32, Math.max(...all.map(o => Math.hypot(o.x - x, o.y - y) + o.r)) + HEAD + 0.12) }; };
  const goals = dark.map(group).map(g => ({ ...g, need: Math.PI * 2 * g.r + 0.6 })).sort((a, b) => a.need - b.need), g = goals[0];
  if (!g || h.long < g.need) {
    let best: { x: number; y: number } | null = null, d = 1e9;
    for (const p of [...r.pearls, ...r.treats]) { const e = Math.hypot(p.x - h.x, p.y - h.y) + Math.abs(Math.atan2(Math.sin(Math.atan2(p.y - h.y, p.x - h.x) - h.dir), Math.cos(Math.atan2(p.y - h.y, p.x - h.x) - h.dir))) * 0.8 + r.foes.filter(f => Math.hypot(f.x - p.x, f.y - p.y) < 1.2).length * 9; if (e < d) { d = e; best = p; } }
    return best ? go(best.x, best.y) : h.dir + 0.3;
  }
  const dx = h.x - g.x, dy = h.y - g.y, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); if (d > g.r + 1.4) return go(g.x + Math.cos(a + 0.9) * g.r, g.y + Math.sin(a + 0.9) * g.r);
  return a + Math.PI / 2 + Math.max(-1.2, Math.min(1.2, (d - g.r) * 1.6));
}
export const LENGTH = (size: number) => lengthOf(size) / GAP;
