"""Everything Ollie says besides the bingo calls: file name under public/art/voice/<language>/ -> [English, Spanish].

usage: lines.py              prints the number of lines
       lines.py write        writes src/kit/phrases.json, where the app reads the same words for his speech bubbles
       lines.py en|es        prints eleven texts of 14 lines each as JSON: one recording per text, cut apart by cut_lines.py
"""
import json, os, sys

RED = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}
EN = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split()
ES = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve treinta'.split()
def en(n): return EN[n] if n < 21 else ['twenty', 'thirty'][n // 10 - 2] + ('-' + EN[n % 10] if n % 10 else '')
def es(n): return ES[n] if n < 31 else 'treinta y ' + ES[n - 30]
cap = lambda s: s[0].upper() + s[1:]

LINES = {'r/0': ['Zero! Green.', '¡Cero! Verde.']}
for n in range(1, 37):
    LINES[f'r/{n}'] = [f"{cap(en(n))}, {'red' if n in RED else 'black'}.", f"{cap(es(n))}, {'rojo' if n in RED else 'negro'}."]
for n in range(17, 22):
    LINES[f'bj/{n}'] = [f'{cap(en(n))} for me.', f'{cap(es(n))} para mí.']
LINES.update({
    # around the table
    'o/welcome': ['Welcome! Place your bet.', '¡Bienvenido! Haz tu apuesta.'],
    'o/seat': ['Take a seat!', '¡Toma asiento!'],
    'o/which': ['Player, or banker?', '¿Jugador, o banca?'],
    'o/push': ['Give it a good push!', '¡Dale un buen empujón!'],
    'o/round': ['Round it goes!', '¡A girar!'],
    'o/lucky': ['Pick your lucky numbers!', '¡Elige tus números de la suerte!'],
    'o/gold': ['And now, the gold ball!', '¡Y ahora, la bola de oro!'],
    'o/chips': ['Place your chips!', '¡Pongan sus fichas!'],
    'o/hands': ['Now, the poker hands!', '¡Ahora, las manos de póquer!'],
    'o/insurance': ['Insurance?', '¿Quieres seguro?'],
    'o/played': ['Well played!', '¡Bien jugado!'],
    'o/well': ['Well done!', '¡Muy bien!'],
    'o/nice': ['Very nice!', '¡Qué bien!'],
    'o/hit': ['What a hit!', '¡Qué acierto!'],
    'o/stop': ['What a stop!', '¡Qué parada!'],
    'o/nobody': ['Nobody wins.', 'Nadie gana.'],
    'o/next': ['The next one is yours.', 'La próxima es tuya.'],
    'o/close': ['So close!', '¡Por poquito!'],
    'o/fresh': ['Fresh cards.', 'Cartas nuevas.'],
    'o/decks': ['Eight fresh decks.', 'Ocho barajas nuevas.'],
    'o/over': ['Over twenty-one!', '¡Te pasaste!'],
    'o/many': ['Too many for me!', '¡Me pasé!'],
    'o/free': ['Free spins!', '¡Giros gratis!'],
    'o/hold': ['Hold and spin!', '¡Retén y gira!'],
    # baccarat
    'ba/player': ['Player wins.', 'Gana jugador.'],
    'ba/banker': ['Banker wins.', 'Gana banca.'],
    'ba/tie': ['It is a tie!', '¡Empate!'],
    'ba/natural': ['A natural!', '¡Natural!'],
    'ba/cplayer': ['A card for player.', 'Carta para jugador.'],
    'ba/cbanker': ['A card for banker.', 'Carta para banca.'],
    # dice
    'cr/first7': ['Seven! The pass line wins.', '¡Siete! Gana la línea de pase.'],
    'cr/first11': ['Eleven! The pass line wins.', '¡Once! Gana la línea de pase.'],
    'cr/first2': ['Two. Snake eyes!', 'Dos. ¡Ojos de serpiente!'],
    'cr/first3': ['Three. The pass line loses.', 'Tres. Pierde la línea de pase.'],
    'cr/first12': ['Twelve. The pass line loses.', 'Doce. Pierde la línea de pase.'],
    'cr/made': ['There is the point! The pass line wins.', '¡Salió el punto! Gana la línea de pase.'],
    'cr/out': ['Seven out.', 'Siete. Se acabó.'],
    # poker
    'po/flop': ['The flop.', 'El flop.'],
    'po/turn': ['The turn.', 'El turn.'],
    'po/river': ['The river.', 'El river.'],
    'po/show': ['Cards on the table!', '¡Las cartas a la vista!'],
    'h/high': ['High card.', 'Carta alta.'],
    'h/pair': ['A pair.', 'Una pareja.'],
    'h/jacks': ['Jacks or better.', 'Jotas o mejor.'],
    'h/twoPair': ['Two pair.', 'Doble pareja.'],
    'h/three': ['Three of a kind.', 'Trío.'],
    'h/straight': ['A straight!', '¡Escalera!'],
    'h/flush': ['A flush!', '¡Color!'],
    'h/fullHouse': ['A full house!', '¡Full!'],
    'h/four': ['Four of a kind!', '¡Póquer!'],
    'h/straightFlush': ['A straight flush!', '¡Escalera de color!'],
    'h/royal': ['A royal flush!', '¡Escalera real!'],
    # the big wheel
    'w/1': ['It stops on one.', 'Se detiene en el uno.'],
    'w/2': ['It stops on two.', 'Se detiene en el dos.'],
    'w/6': ['It stops on six!', '¡Se detiene en el seis!'],
    'w/10': ['It stops on ten!', '¡Se detiene en el diez!'],
    'w/20': ['Twenty! The big one!', '¡Veinte! ¡El grande!'],
    'w/again': ['Round again! And the next win doubles.', '¡Otra vuelta! Y el próximo premio se dobla.'],
    # the hall
    'hi/1': ['Good to see you again!', '¡Qué gusto verte otra vez!'],
    'hi/2': ['Every table is open tonight.', 'Esta noche están abiertas todas las mesas.'],
    'hi/3': ['Try something new today!', '¡Prueba algo nuevo hoy!'],
    'hi/4': ['The lagoon is lovely tonight.', 'La laguna está preciosa esta noche.'],
    'hi/spin': ['One free spin for you!', '¡Un giro gratis para ti!'],
    'hi/tomorrow': ['See you tomorrow!', '¡Nos vemos mañana!'],
})
for n in (4, 5, 6, 8, 9, 10):
    LINES[f'cr/point{n}'] = [f'{cap(en(n))}. That is the point.', f'{cap(es(n))}. Ese es el punto.']
for n in range(2, 13):
    if n != 7: LINES[f'cr/{n}'] = [f'{cap(en(n))}.', f'{cap(es(n))}.']
for n in (4, 6, 8, 10):
    LINES[f'cr/hard{n}'] = [f'{cap(en(n))}, the hard way!', f'¡{cap(es(n))} con dobles!']

# said by every table …
LINES.update({
    'g/bets': ['Place your bets!', '¡Hagan sus apuestas!'],
    'g/nomore': ['No more bets!', '¡No va más!'],
    'g/blackjack': ['Blackjack!', '¡Blackjack!'],
    'g/bingo': ['Bingo!', '¡Bingo!'],
    'g/jackpot': ['The jackpot! It is all yours!', '¡El gran premio! ¡Es todo tuyo!'],
    'g/turn': ['Your turn!', '¡Te toca!'],
    'g/win': ['You win!', '¡Ganaste!'],
    'g/big': ['What a win!', '¡Qué premio!'],
    'g/dice': ['Step up and roll the dice!', '¡Acércate y tira los dados!'],
    'g/later': ['Next time!', '¡Será la próxima!'],
    'g/level': ['You reached a new level!', '¡Subiste de nivel!'],
    'g/trophy': ['A new trophy!', '¡Un trofeo nuevo!'],
    'g/draw': ['It is a draw.', 'Es un empate.'],
    'g/again': ['One more round?', '¿Otra ronda?'],
    # … and called out in the arcade and over the boards
    'a/ready': ['Ready?', '¿Preparados?'],
    'a/go': ['Go!', '¡Ya!'],
    'a/clear': ['Level complete!', '¡Nivel completo!'],
    'a/over': ['Game over!', '¡Fin del juego!'],
    'a/record': ['A new record!', '¡Nuevo récord!'],
    'a/boss': ['Here comes the captain!', '¡Ahí viene el capitán!'],
    'a/mission': ['Mission complete!', '¡Misión cumplida!'],
    'a/made': ['You made it!', '¡Lo lograste!'],
    'a/check': ['Check!', '¡Jaque!'],
    'a/mate': ['Checkmate!', '¡Jaque mate!'],
    'a/last': ['Last card!', '¡Última carta!'],
    'a/sunk': ['Ship sunk!', '¡Barco hundido!'],
    'a/start': ['Let us play!', '¡A jugar!'],
    'a/crown': ['Crowned!', '¡Coronada!'],
})

GROUP = 14
MOOD = '[warmly]'

if __name__ == '__main__':
    if sys.argv[1:] == ['write']:
        at = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/kit/phrases.json')
        with open(at, 'w') as f: f.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in LINES.items()) + '\n}\n')
    elif len(sys.argv) < 2: print(len(LINES), 'lines,', sum(len(a) + len(b) for a, b in LINES.values()), 'letters')
    else:
        said = [v[sys.argv[1] == 'es'] for v in LINES.values()]
        print(json.dumps([{'text': f'{MOOD} ' + ' [long pause] '.join(said[i:i + GROUP])} for i in range(0, len(said), GROUP)], ensure_ascii=False, indent=0))
