/**
 * Looks ahead in games for two. The search works in small steps (a generator), so that the picture
 * keeps moving while a friend thinks.
 */
export interface Game2<S, M> {
  /** All legal moves. None = the side to move has lost, unless `end` says otherwise. */
  moves(s: S): M[];
  play(s: S, m: M): S;
  /** How good the position is for the side to move. */
  value(s: S): number;
  /** The game is over here: its value for the side to move. */
  end?(s: S, moves: M[]): number | undefined;
  /** Keep looking at the bottom of the search, for example while a capture is waiting. */
  hot?(s: S, moves: M[]): boolean;
  /** The side to move stays the same after this move (an extra turn or a pass). */
  again?(before: S, after: S): boolean;
}
export interface Thought<M> { move: M; value: number; depth: number; all: { move: M; value: number }[] }
export interface Limits { depth: number; ms?: number; now?: () => number }

export const WON = 100000;

function fall<S, M>(g: Game2<S, M>, s: S, depth: number, alpha: number, beta: number, deep: number): number {
  const moves = g.moves(s), end = g.end?.(s, moves);
  if (end !== undefined) return end;
  if (!moves.length) return -WON - depth;
  if (depth <= 0 && (deep <= 0 || !g.hot?.(s, moves))) return g.value(s);
  let best = -Infinity;
  for (const m of moves) {
    const n = g.play(s, m), same = g.again?.(s, n);
    const v = same ? fall(g, n, depth - 1, alpha, beta, depth <= 0 ? deep - 1 : deep) : -fall(g, n, depth - 1, -beta, -alpha, depth <= 0 ? deep - 1 : deep);
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}
/** The same in steps, for the upper part of the tree. */
function* climb<S, M>(g: Game2<S, M>, s: S, depth: number, alpha: number, beta: number): Generator<void, number> {
  if (depth < 4) { const v = fall(g, s, depth, alpha, beta, 8); yield; return v; }
  const moves = g.moves(s), end = g.end?.(s, moves);
  if (end !== undefined) return end;
  if (!moves.length) return -WON - depth;
  let best = -Infinity;
  for (const m of moves) {
    const n = g.play(s, m), same = g.again?.(s, n);
    const v = same ? yield* climb(g, n, depth - 1, alpha, beta) : -(yield* climb(g, n, depth - 1, -beta, -alpha));
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** The best move, looking one step deeper each time until the depth or the time is used up. */
export function* think<S, M>(g: Game2<S, M>, s: S, o: Limits): Generator<void, Thought<M> | null> {
  const now = o.now ?? (() => performance.now()), from = now(), late = () => o.ms !== undefined && now() - from > o.ms;
  let all = g.moves(s).map(move => ({ move, value: 0 }));
  if (!all.length) return null;
  let depth = 0;
  if (all.length === 1) return { move: all[0].move, value: 0, depth, all };
  for (let d = Math.min(2, o.depth); d <= o.depth; d++) {
    const next: typeof all = [];
    let best = -Infinity;
    for (const { move } of all) {
      const n = g.play(s, move), same = g.again?.(s, n);
      // A little room below the best keeps the values of moves that are nearly as good honest.
      const low = best - 1, it = climb(g, n, d - 1, same ? low : -Infinity, same ? Infinity : -low);
      let r = it.next();
      while (!r.done) { if (depth && late()) return { move: all[0].move, value: all[0].value, depth, all }; yield; r = it.next(); }
      const v = same ? r.value : -r.value;
      next.push({ move, value: v }); if (v > best) best = v;
    }
    all = next.sort((a, b) => b.value - a.value); depth = d;
    if (Math.abs(all[0].value) >= WON || late()) break;
  }
  return { move: all[0].move, value: all[0].value, depth, all };
}

/** Runs a search to its end at once, for tests. */
export function finish<T>(it: Generator<void, T>): T { let r = it.next(); while (!r.done) r = it.next(); return r.value; }
