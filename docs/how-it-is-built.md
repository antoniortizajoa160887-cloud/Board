# How Lucky Lagoon is built

Vite + TypeScript, three.js for the 3D scene, Preact with signals for everything written on top of it, Capacitor for Android.
One page: a transparent 3D canvas over a painted backdrop (`#backdrop`), and the interface (`#ui`) above both.

## Folders

| Folder | What is in it |
| --- | --- |
| `src/app.ts` | Opens and leaves games, the sheets, small messages |
| `src/engine/` | Stage (camera, lights, sharpness), clock and scopes, touch, sound, labels, effects, rooms |
| `src/kit/` | Things several games share: cards, chips, dice, tables, wheels, slot cabinets, the dealer, friends, arcade frame |
| `src/rules/` | The rules of every game, without any picture. Tested in `tests/` |
| `src/games/<id>/` | One folder per game: `index.tsx` (guide, buttons, opening) and `play.ts` (the 3D game) |
| `src/games/registry.ts` | The list of rooms and games, and the types `How`, `Ctx`, `GameView` |
| `src/hall/` | The four islands, the shelves of games, the daily wheel |
| `src/ui/` | Buttons, sheets, icons, measuring of the bars |
| `src/state/` | Saved profile, trophies, quests, levels, update check |
| `src/styles/` | One file per area; `sideways.css` comes last and holds phones held sideways |
| `public/art/` | Pictures and music |
| `sound/`, `models/` | Voice and effects, 3D models: turned into other files when the game is built, see below |
| `tools/` | Scripts that made or cut the art and the sound |

Most games build on one of these: `kit/casino.tsx` (tables with chips), `kit/machine.tsx` (slots), `kit/calling.ts`
(bingo hall), `kit/lounge.tsx` (cards with friends), `kit/duel.tsx` (boards against a friend), `kit/arcade.tsx`,
and `kit/side/` (the side-view worlds of Zip and Storm Fort).

## Time, and leaving a game

Everything that moves runs on `clock` and belongs to a `Scope`. When a game is left its scope ends: tweens, frames and
waits stop, and pending waits throw `Aborted`, which is ignored on purpose. `scope.run(script)` returns nothing; what must
happen after the script belongs inside it.

`open()` of a game may still be building when the first frame or the first resize arrives: anything used by `show()`,
`settle()` or a resize must exist before the first `await`, or be guarded.

## Looks

- Colors, spaces and fonts are variables in `styles/base.css`. Limelight is for titles, Jost for everything else.
- The picture of a scene never has to know the device: `stage.safe` is the free part between the bars.
- A phone upright has the controls at the bottom, a phone sideways on the right, a computer in one floating line.
- Every text is written twice, `tr('English', 'Español')`. Nothing smaller than 13 px, nothing to tap smaller than 44 px.
- Slower phones: `engine/pace.ts` lowers the sharpness in four steps when frames take too long, and remembers it.

## Voice, music and sounds

- `kit/phrases.json` lists what Ollie says. `python3 tools/audio/lines.py write` makes it, `cut_lines.py` cuts the recordings
  apart by the times of the words, `level_voice.py` makes them equally loud. Files: `sound/voice/<en|es>/<id>.mp3`.
- A game speaks through its host: `tell(id)` interrupts, `andThen(id)` waits for its turn.
- Sounds and music were made with `tools/audio/make.py` and `loops.py`; `sfx('name')` plays `sound/sfx/name.mp3`.
  They are soft on purpose: low-pass, no hard starts.
- `tools/sound-packs.ts` joins every folder of `sound/` into one file when the game is built, so the voice and the effects are
  31 files and not 708 (a web version may hold 512). The game finds its lines through `virtual:sounds`; `voice` in
  `games/registry.ts` names the folders a game needs, and they are fetched when it opens.

## Getting new art in

Pictures and models come from Higgsfield, voice and music from ElevenLabs. The `Fetch art` workflow downloads what
`tools/art.json` (single files) and `tools/art-packs.json` (zip files with a checksum) list, and commits it to the branch.
`tools/make-icons.py` cuts all icons and the start screen from `tools/raw/icon.png`.

## Trying a game quickly

Open the page with `?test=1`: the clock stands still and `window.__ll` holds the app. `__ll.openGame('chess')` opens a
game, `__ll.step(1000)` moves time on by a second and draws, `__ll.open.value.view.test` is the game itself,
`__ll.setLang('es')` switches the language. Pictures can be taken with Playwright this way without waiting.

`npm test` includes bots that finish every level of Zip and every mission of Storm Fort by pressing the real buttons.

## Saved progress

`localStorage['lucky-lagoon-v1']`, read by `state/save.ts`. The key and the shape of version 1 are kept, so an update finds
the old chips; `tests/save.test.ts` holds a save of version 1.4.1. Small choices of a game go into `prefs` (`pref`, `setPref`).

## Android

- `android/app/src/main/java/app/luckylagoon/games/`: `ScreenPlugin` (turning), `Updates` + `UpdateJob` + `UpdaterPlugin`
  (looks at the release twice a day, notification, download, installer).
- The app id, the key in `android/app/` and the release tag `apk-latest` with `lucky-lagoon.apk` and its `build:` line must
  stay as they are: installed apps look there for updates.
- `.github/workflows/android.yml` builds every pull request and publishes only pushes to `main`.

## Web

The web version is the folder `dist/`: only relative addresses, no service worker, no other host. It also runs inside a
frame where `alert`, `confirm`, new windows and stored data may be missing.
