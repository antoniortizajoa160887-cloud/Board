/** What Storm Fort explains on the way. */
import type { Two } from '../../lang';
import { byHand, Guide } from '../../kit/side/guide';
import type { Siege } from '../../rules/storm';

const SAY: Record<string, Two> = {
  run: byHand(['Run with the stick. The golden button jumps, and once more in the air', 'Corre con la palanca. El botón dorado salta, y otra vez en el aire'], ['Run with the arrow keys. Space jumps, and once more in the air', 'Corre con las flechas. Espacio salta, y otra vez en el aire']),
  fire: byHand(['Hold the red button to shoot bubbles. The stick points the blaster', 'Mantén el botón rojo para lanzar burbujas. La palanca apunta'], ['Hold X to shoot bubbles. The arrow keys point the blaster', 'Mantén X para lanzar burbujas. Las flechas apuntan']),
  aim: ['Point up or slanting to aim there, also while running', 'Apunta hacia arriba o en diagonal, también corriendo'],
  duck: ['Point down to duck: most shots fly over you', 'Apunta hacia abajo para agacharte: casi todo pasa por encima'],
  crab: ['Wind-up crabs stop for a moment when the spring runs down', 'Los cangrejos de cuerda se paran cuando se les acaba la cuerda'],
  bot: ['It lights up before it shoots. Duck or jump!', 'Se ilumina antes de disparar. ¡Agáchate o salta!'],
  turret: ['The turret turns towards you. Keep moving', 'La torreta gira hacia ti. No te quedes quieto'],
  thrower: ['The barrel throws in a high arc. Run underneath', 'El barril lanza en arco alto. Pasa por debajo'],
  puffer: ['Pufferfish float down on you. Aim up', 'Los peces globo bajan flotando. Apunta arriba'],
  jelly: ['A glowing jellyfish is about to spark. Wait, then go', 'Una medusa que brilla va a soltar un rayo. Espera y pasa'],
  crate: ['Shoot the toy crate: there is a gift inside', 'Dispara a la caja de juguetes: tiene un regalo'],
  cage: ['A turtle in a cage! Shoot the lock to free it', '¡Una tortuga en una jaula! Dispara al candado'],
  lock: ['Shoot the lock and the gate opens', 'Dispara al candado y la puerta se abre'],
  lantern: ['Light the lantern: you come back here', 'Enciende la linterna: volverás aquí'],
  wave: byHand(['Too many of them? The blue button calls a giant wave', '¿Son demasiados? El botón azul llama una ola gigante'], ['Too many of them? E calls a giant wave', '¿Son demasiados? E llama una ola gigante']),
  boss: ['When the captain sees stars, shots count double', 'Cuando el capitán ve estrellas, tus tiros valen doble'],
};

export const stormGuide = () => new Guide<Siege>('storm.known', SAY, (run, { fresh, near, far }) => {
  if (fresh('run')) return 'run'; if (far > 5 && fresh('fire')) return 'fire'; if (far > 13 && fresh('aim')) return 'aim';
  if (run.pen) return fresh('boss') && run.boss?.state === 5 ? 'boss' : undefined;
  for (const f of run.foes) if (f.state < 3 && f.kind in SAY && fresh(f.kind) && near(f.x, f.y, 8)) return f.kind;
  if (fresh('duck') && run.balls.some(b => b.kind === 'ball' && near(b.x, b.y, 7))) return 'duck';
  if (fresh('lantern') && run.level.props.some((p, i) => p.kind === 'lantern' && !run.props[i] && near(p.x, p.y))) return 'lantern';
  return fresh('wave') && far > 40 && run.foes.filter(f => f.state < 5 && f.awake && Math.abs(f.x - run.hero.x) < 8 && f.kind !== 'crate').length > 3 ? 'wave' : undefined;
});
