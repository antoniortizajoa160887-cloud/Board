/** A few words of help while running: every new thing is explained once, when it comes up for the first time. */
import { signal } from '@preact/signals';
import type { Two } from '../../lang';
import type { Run } from '../../rules/zip';
import { BONUS, CRATE, LOOSE } from '../../rules/tiles';
import { pref, setPref } from '../../state/save';

const SAY: Record<string, Two> = {
  run: ['Hold the arrow and Zip runs', 'Mantén la flecha y Zip corre'],
  jump: ['Jump! The longer you hold, the higher', '¡Salta! Cuanto más lo mantienes, más alto'],
  jet: ['In the air, jump once more: the jet shoes fire', 'En el aire, salta otra vez: ¡los tenis turbo!'],
  hover: ['Keep holding jump while you fall and you glide', 'Mantén saltar mientras caes y planeas'],
  turbo: ['Turbo breaks crates and knocks creatures out', 'El turbo rompe cajas y tumba criaturas'],
  bonus: ['Hit the blue star box from below', 'Golpea desde abajo la caja azul con estrella'],
  crab: ['Land on top of a crab, or use turbo', 'Cae encima del cangrejo o usa el turbo'],
  robot: ['The robot charges when it sees you. Jump on it!', 'El robot embiste al verte. ¡Salta encima!'],
  jelly: ['Jellyfish drift up and down. Jump on top of them', 'Las medusas suben y bajan. Salta encima'],
  puffer: ['Never touch a pufferfish while it is big', 'No toques al pez globo cuando está inflado'],
  spring: ['Springs throw you up high', 'Los resortes te lanzan muy alto'],
  boost: ['Arrows on the ground make you fly along', 'Las flechas del suelo te dan impulso'],
  rope: ['Jump at the wire and slide. Jump to let go', 'Salta al cable y deslízate. Salta para soltarte'],
  lantern: ['Light the lantern: you come back here', 'Enciende la linterna: volverás aquí'],
  shell: ['A sun shell! Every level hides three', '¡Una concha de sol! Cada nivel esconde tres'],
  stone: ['These stones drop. Run through quickly', 'Estas piedras caen. Pasa rápido'],
  fire: ['The fire goes on and off. Wait for your moment', 'El fuego se enciende y se apaga. Espera tu momento'],
  loose: ['These boards break under your feet. Keep moving', 'Estas tablas se rompen. No te detengas'],
  lift: ['This floor moves. Ride along', 'Este suelo se mueve. Súbete'],
  spike: ['Thorns hurt from every side', 'Las espinas pinchan por todos lados'],
};
const PROP: Record<string, string> = { spike: 'spike', spring: 'spring', boost: 'boost', jet: 'fire', stone: 'stone', lantern: 'lantern' };
const CELL: Record<number, string> = { [CRATE]: 'turbo', [BONUS]: 'bonus', [LOOSE]: 'loose' };

export class Guide {
  readonly hint = signal<Two | null>(null);
  private known = new Set<string>(pref<string[]>('zip.known', []));
  private quiet = 0; private until = 0; private next = 0; private x = 0;

  begin(run: Run, _level: number) { this.quiet = 1.9; this.until = 0; this.next = 0; this.x = run.hero.x; this.hint.value = null; }
  clear() { this.hint.value = null; }
  /** Looks around a few times a second. */
  watch(run: Run) {
    const t = run.time, h = run.hero; if (this.hint.peek() && t > this.until) { this.hint.value = null; this.quiet = t + 0.9; }
    if (t < this.next || this.known.size >= Object.keys(SAY).length) return; this.next = t + 0.15; if (run.state !== 'run') return;
    const fresh = (k: string) => !this.known.has(k); if (this.hint.peek() || t < this.quiet) return;
    if (fresh('run')) return this.tell('run', t); const far = h.x - this.x; if (far > 3 && fresh('jump')) return this.tell('jump', t); if (far > 9 && fresh('jet')) return this.tell('jet', t); if (far > 16 && fresh('hover')) return this.tell('hover', t);
    if (far < 9) return;
    const near = (x: number, y: number, r = 7.5) => (x - h.x) * h.dir > -0.5 && Math.abs(x - h.x) < r && Math.abs(y - h.y) < 5;
    for (const p of run.level.props) { const k = PROP[p.kind]; if (k && fresh(k) && near(p.x, p.y)) return this.tell(k, t); }
    for (const f of run.foes) if (f.state < 3 && fresh(f.kind) && near(f.x, f.y)) return this.tell(f.kind, t);
    if (fresh('shell')) { const o = run.level.items.find((i, n) => i.kind === 'shell' && !run.got[n] && near(i.x, i.y, 6)); if (o) return this.tell('shell', t); }
    if (fresh('rope') && run.level.ropes.some(r => near(r.x0, r.y0, 7))) return this.tell('rope', t);
    if (fresh('lift') && run.level.lifts.some(l => near(l.x, l.y, 7))) return this.tell('lift', t);
    for (let x = Math.floor(h.x), i = 0; i < 7; i++, x += h.dir) for (let y = Math.floor(h.y) - 1; y < h.y + 5; y++) { const k = CELL[run.grid.at(x, y)]; if (k && fresh(k)) return this.tell(k, t); }
  }
  private tell(k: string, t: number) { this.known.add(k); setPref('zip.known', [...this.known]); this.hint.value = SAY[k]; this.until = t + 4.2; }
}
