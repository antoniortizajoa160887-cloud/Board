/** Where everything lies in the lagoon: a ring of stones in the shape of a cross, a beach in every corner, the shell in the middle. */
import { poly, type P2 } from '../../kit/shapes';
import { GOAL, LANE, NEST, QUARTER, RIDE, RING, stoneOf } from '../../rules/race';

export interface Isle { x: number; z: number; rx: number; rz: number; /** Where the friend stands, and how tall. */ friend: P2; tall: number; /** Where the turtles wait. */ beds: P2[]; /** Which way to the middle. */ side: number; end: number }
export interface Course {
  a: number; b: number; w: number;
  /** How far one stone is from the next. */ gap: number;
  ring: P2[]; lanes: P2[][]; isles: Isle[];
  /** Half the size of the stone in the middle. */ hub: P2;
  /** The way of every current, from its whirl to its end. */ rides: P2[][];
  raft: { x: number; z: number; w: number; d: number };
}

/** The ring runs clockwise from the near tip of the cross: near, left, far, right. `a` and `b` are the arms, `w` half their width. */
export function course(a: number, b: number, w: number, herd: number, wide: boolean): Course {
  const c: P2[] = [[-w, b], [-w, w], [-a, w], [-a, -w], [-w, -w], [-w, -b], [w, -b], [w, -w], [a, -w], [a, w], [w, w], [w, b]];
  const line: P2[] = [[0, b], ...poly(c, w * 0.94, 12), [0, b]], far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const all = far[far.length - 1], at = (s: number): P2 => {
    let i = 1; while (i < far.length - 1 && far[i] < s) i++;
    const k = (s - far[i - 1]) / (far[i] - far[i - 1] || 1);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k];
  };
  const ring = Array.from({ length: RING }, (_, i) => at((all * i) / RING)), gap = all / RING;
  const hub: P2 = [Math.max(0.52, Math.min(1, a - 1.25)), Math.max(0.52, Math.min(1, b - 1.25))];
  const lanes = [0, 1, 2, 3].map(k => {
    const [x, z] = ring[k * QUARTER], d = Math.hypot(x, z), rim = (k % 2 ? hub[0] : hub[1]) + gap * 0.36;
    return Array.from({ length: LANE }, (_, i): P2 => { const s = (d - ((d - rim) * (i + 1)) / LANE) / d; return [x * s, z * s]; });
  });
  const isles = [0, 1, 2, 3].map((k): Isle => {
    const side = k === 0 || k === 1 ? -1 : 1, end = k === 0 || k === 3 ? 1 : -1, edge = gap * 0.42 + 0.1;
    const rx = (a - w - edge + 0.16) / 2, rz = (b - w - edge + 0.16) / 2, x = side * (w + edge + rx), z = end * (w + edge + rz);
    // The friend stands so far in front that no stone behind is hidden.
    const tall = wide ? 1 : Math.max(0.64, Math.min(0.96, rz * 0.92)), fz = z - rz + tall * (wide ? 0.78 : 0.65) - 0.03;
    const beds = Array.from({ length: herd }, (_, i): P2 => {
      const u = i % 2 ? 1 : -1, back = i > 1;
      return wide ? [x - side * (rx * 0.62 - (back ? 0 : 0.5) + (u > 0 ? 0.14 : 0)), z + u * rz * 0.4] : [x + u * rx * 0.47, z + rz * (back ? 0.02 : 0.56)];
    });
    return { x, z, rx, rz, side, end, beds, tall, friend: [wide ? x + side * rx * 0.56 : x, fz] };
  });
  const rides = [0, 1, 2, 3].map(k => Array.from({ length: RIDE + 1 }, (_, i) => ring[(k * QUARTER + 3 + i) % RING]));
  return { a, b, w, gap, ring, lanes, isles, hub, rides, raft: { x: 0, z: b + gap * 0.5 + 0.55, w: wide ? 2.6 : 2.3, d: 0.8 } };
}

/** Where a turtle is that has made `rel` steps. */
export function placeOf(c: Course, seat: number, rel: number, turtle: number, herd: number): P2 {
  if (rel === NEST) return c.isles[seat].beds[turtle];
  if (rel < RING) return c.ring[stoneOf(seat, rel)];
  if (rel < GOAL) return c.lanes[seat][rel - RING];
  // At home they sit around the shell, on their own side of it.
  const t = Math.PI / 2 + (seat * Math.PI) / 2 + ((turtle - (herd - 1) / 2) / herd) * 1.3;
  return [Math.cos(t) * c.hub[0] * 0.72, Math.sin(t) * c.hub[1] * 0.72];
}
