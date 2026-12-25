import { rowUrl } from '../../kit/cards';
import { ShoutBox } from '../../kit/casino';
import { LoungeDock } from '../../kit/lounge';
import { rankWords } from '../../kit/words';
import { tr } from '../../lang';
import type { Card } from '../../rules/cards';
import { Btn, Face, IconBtn, Row } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { GoFish } from './play';

const c = (rank: number, suit: Card['suit']): Card => ({ rank, suit });

const how = (): How => ({
  goal: tr('Collect more sets of four than anybody else.', 'Junta más grupos de cuatro que nadie.'),
  things: { title: tr('What you collect', 'Qué juntas'), rows: true, list: [[rowUrl([c(7, 'S'), c(7, 'H'), c(7, 'C'), c(7, 'D')]), tr('A set of four', 'Un grupo de cuatro'), tr('All four cards of one number. There are 13 sets in the game.', 'Las cuatro cartas de un mismo número. Hay 13 grupos en el juego.')]] },
  steps: [
    [tr('Ask', 'Pide'), tr('Tap one of your cards, then the friend you want to ask for more of them.', 'Toca una de tus cartas y luego al amigo a quien quieres pedirle más de esas.')],
    [tr('They have some?', '¿Tiene alguna?'), tr('Then you get all of them, and it is your turn again.', 'Entonces te las da todas y vuelves a jugar.')],
    [tr('Go fish!', '¡A pescar!'), tr('If your friend has none, tap any card floating in the pond. If you catch the number you asked for you go again, else the next one plays.', 'Si tu amigo no tiene, toca cualquier carta del estanque. Si pescas el número que pediste sigues jugando; si no, juega el siguiente.')],
    [tr('Sets of four', 'Grupos de cuatro'), tr('When you hold all four of a number they are laid aside by themselves. When all 13 sets are found the one with the most wins.', 'Cuando tienes las cuatro de un número se apartan solas. Al juntarse los 13 grupos gana quien tenga más.')],
  ],
  tips: [
    tr('Remember what your friends ask for: whoever asks for queens has at least one. “Memory help” writes it above their names.', 'Recuerda lo que piden tus amigos: quien pide reinas tiene al menos una. “Memoria” lo escribe sobre su nombre.'),
    tr('Ask for the number you hold most of.', 'Pide el número del que más cartas tengas.'),
    tr('The number under a name shows how many sets that friend has.', 'El número bajo cada nombre dice cuántos grupos tiene ese amigo.'),
  ],
});

function Controls({ g }: { g: GoFish }) {
  const step = g.step.value, rank = g.rank.value, wish = g.wish.value;
  if (step === 'give' && wish) return <Row><Btn kind={wish.have ? 'gold' : 'aqua'} size="big" wide sound={null} onClick={() => g.give()}>{wish.have ? tr(`Here you go: ${wish.have}`, `Aquí tienes: ${wish.have}`) : tr('Go fish!', '¡A pescar!')}</Btn></Row>;
  if (step === 'fish') return <Row><Btn kind="aqua" size="big" wide icon="drop" sound={null} onClick={() => g.fish()}>{tr('Catch any card', 'Pescar cualquiera')}</Btn></Row>;
  return (
    <Row class="swatches">
      {g.friends.map((f, i) => (
        <button type="button" key={f.who} class="swatch friend" disabled={step !== 'ask' || !rank} aria-label={rank ? tr(`Ask ${f.name} for ${rankWords(rank)}`, `Pedir ${rankWords(rank)} a ${f.name}`) : f.name} onClick={() => g.ask(i + 1)}>
          <Face who={f.who} size={38} /><span>{f.name}</span>
        </button>
      ))}
      <IconBtn icon="hint" label={tr('Whom should I ask?', '¿A quién le pregunto?')} disabled={step !== 'ask'} onClick={() => g.hint()} class="tall" />
    </Row>
  );
}

function Hud({ g }: { g: GoFish }) {
  const on = g.help.value;
  return (
    <>
      <ShoutBox t={g} />
      <LoungeDock t={g} play={<Controls g={g} />} setup={<Btn kind={on ? 'aqua' : 'glass'} icon={on ? 'check' : 'close'} onClick={() => g.setHelp(!on)}>{tr('Memory help', 'Memoria')}</Btn>} />
    </>
  );
}

export default {
  how,
  async open(ctx) {
    const g = new GoFish(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, test: g };
  },
} satisfies GameModule;
