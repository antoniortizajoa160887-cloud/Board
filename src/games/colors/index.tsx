import { useState } from 'preact/hooks';
import { ShoutBox } from '../../kit/casino';
import { LoungeDock } from '../../kit/lounge';
import { tr, two } from '../../lang';
import { COLORS, type CCard, type Rules } from '../../rules/colors';
import { Btn, Face, Row, Sheet, Toggle } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { COLOR_NAMES, SIGNS, TONES, urlOf } from './faces';
import { Colors } from './play';

const card = (color: CCard['color'], value: CCard['value']): CCard => ({ id: 0, color, value });

const how = (): How => ({
  goal: tr('Be the first to play every card in your hand.', 'Sé el primero en jugar todas las cartas de tu mano.'),
  steps: [
    [tr('Match the top card', 'Combina la carta de arriba'), tr('On your turn play one card of the same color, or with the same number or sign. The cards that fit stand up and glow: tap one, or drag it onto the table.', 'En tu turno juega una carta del mismo color, o con el mismo número o signo. Las cartas que sirven se levantan y brillan: toca una o arrástrala a la mesa.')],
    [tr('Nothing fits?', '¿Nada sirve?'), tr('Tap the deck to draw a card. If it fits you may play it right away, or keep it.', 'Toca el mazo para robar una carta. Si sirve puedes jugarla enseguida, o quedártela.')],
    [tr('Watch the ring', 'Mira el anillo'), tr('The glowing ring shows the color in play, and its arrows show who is next.', 'El anillo que brilla muestra el color en juego, y sus flechas dicen quién sigue.')],
    [tr('Win the round', 'Gana la ronda'), tr('The first with no cards wins chips for every point left in the other hands, and the pot if you all put chips in.', 'El primero sin cartas gana fichas por cada punto que quede en las otras manos, y el pozo si todos pusieron fichas.')],
  ],
  things: {
    title: tr('Special cards', 'Cartas especiales'), tall: true,
    list: [
      [urlOf(card('teal', 'freeze')), tr('Freeze', 'Congelar'), tr('The next player loses a turn.', 'El siguiente pierde el turno.')],
      [urlOf(card('violet', 'flip')), tr('Flip', 'Girar'), tr('The turns go the other way around.', 'Los turnos cambian de sentido.')],
      [urlOf(card('gold', 'plus2')), tr('Plus two', 'Más dos'), tr('The next player draws two cards and loses a turn.', 'El siguiente roba dos cartas y pierde el turno.')],
      [urlOf(card(null, 'wild')), tr('Rainbow', 'Arcoíris'), tr('Fits on everything. You say which color comes next.', 'Sirve sobre cualquier carta. Tú dices qué color sigue.')],
      [urlOf(card(null, 'wild4')), tr('Rainbow plus four', 'Arcoíris más cuatro'), tr('You say the color, and the next player draws four.', 'Tú dices el color y el siguiente roba cuatro.')],
    ],
  },
  tips: [
    tr('Keep your Rainbow cards for when nothing else fits.', 'Guarda tus Arcoíris para cuando no sirva nada más.'),
    tr('Use Freeze, Flip and +2 when a friend is down to one or two cards.', 'Usa Congelar, Girar y +2 cuando a un amigo le queden una o dos cartas.'),
    tr('Under “House rules” you can turn on four extra rules.', 'En “Reglas de la casa” puedes activar cuatro reglas extra.'),
  ],
});

const RULES: [keyof Rules, () => string, () => string][] = [
  ['stacking', () => tr('Stacking', 'Acumular'), () => tr('Answer a +2 with a +2 or a Rainbow +4 and pass the pile on.', 'Responde a un +2 con otro +2 o con un Arcoíris +4 y pasa el castigo.')],
  ['drawUntilMatch', () => tr('Draw until it fits', 'Robar hasta que sirva'), () => tr('Keep drawing until you get a card you can play.', 'Sigue robando hasta tener una carta que puedas jugar.')],
  ['jumpIn', () => tr('Jump in', 'Colarse'), () => tr('With exactly the same card you may play even when it is not your turn.', 'Con exactamente la misma carta puedes jugar aunque no sea tu turno.')],
  ['sevenZero', () => tr('Seven and zero', 'Siete y cero'), () => tr('A 7 swaps your hand with a friend. A 0 passes every hand on.', 'Un 7 cambia tu mano con la de un amigo. Un 0 pasa todas las manos.')],
];

function HouseRules({ g, on, close }: { g: Colors; on: boolean; close: () => void }) {
  if (!on) return null;
  const r = g.rules.value;
  return (
    <Sheet title={tr('House rules', 'Reglas de la casa')} onClose={close} foot={<Btn kind="gold" wide onClick={close}>{tr('Done', 'Listo')}</Btn>}>
      {RULES.map(([k, name, note]) => <Toggle key={k} value={r[k]} onChange={v => g.setRule(k, v)} label={name()} note={note()} />)}
    </Sheet>
  );
}

function Controls({ g }: { g: Colors }) {
  const can = g.can.value, ask = g.ask.value, due = g.pending.value;
  if (ask === 'color') {
    return (
      <Row class="swatches">
        {COLORS.map(c => (
          <button type="button" key={c} class="swatch" style={{ background: `linear-gradient(180deg, ${TONES[c][0]}, ${TONES[c][1]} 55%, ${TONES[c][2]})` }} onClick={() => g.pick(c)}>
            <svg viewBox="0 0 100 100" width="26" height="26" aria-hidden="true"><path d={SIGNS[c]} fill="#fff" /></svg>{two(COLOR_NAMES[c])}
          </button>
        ))}
      </Row>
    );
  }
  if (ask === 'swap') {
    return (
      <Row class="swatches">
        {g.friends.map((f, i) => <button type="button" key={f.who} class="swatch friend" onClick={() => g.swap(i + 1)}><Face who={f.who} size={38} /><span>{f.name}</span></button>)}
      </Row>
    );
  }
  return (
    <Row>
      <Btn kind={due && can === 'turn' ? 'coral' : 'glass'} size="big" icon="cards" sound={null} disabled={can !== 'turn'} onClick={() => g.draw()}>{due ? tr(`Take ${due}`, `Robar ${due}`) : tr('Draw', 'Robar')}</Btn>
      {can === 'keep' && <Btn kind="gold" size="big" sound={null} onClick={() => g.keep()}>{tr('Keep it', 'Quedármela')}</Btn>}
    </Row>
  );
}

function Hud({ g }: { g: Colors }) {
  const [rules, open] = useState(false), many = Object.values(g.rules.value).filter(Boolean).length;
  return (
    <>
      <ShoutBox t={g} />
      <LoungeDock t={g} play={<Controls g={g} />} setup={<Btn kind="glass" icon="gear" onClick={() => open(true)}>{tr(`House rules · ${many}`, `Reglas · ${many}`)}</Btn>} />
      <HouseRules g={g} on={rules} close={() => open(false)} />
    </>
  );
}

export default {
  how,
  async open(ctx) {
    const g = new Colors(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, onBack: () => { if (g.ask.peek()) { g.cancel(); return true; } return false; }, test: g };
  },
} satisfies GameModule;
