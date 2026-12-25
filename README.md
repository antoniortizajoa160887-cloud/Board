# Lucky Lagoon

An original game hall for Android and the web, for personal, non-commercial use. Ollie the otter runs the place.
Everything is played with **play chips**: they have no money value, can't be bought and can't be cashed out.

Version 2 was rebuilt from scratch: 3D rooms, tables and characters, new art, music, sounds and voice, and 37 games.
All of it is in **English and Spanish** (Settings), and every game has a **How to play** guide for beginners.

## The hall

Four islands on a night lagoon, one per room.

- **Casino** (14): Blackjack, Roulette, Baccarat, Craps, Texas Hold'em, Video Poker, Lagoon Wheel, three slot machines
  (Lagoon Nights with the jackpot, Anchor Sevens with reels you may hold, Coral Cascade with falling symbols), Bingo,
  Poker Bingo (24 fixed boards, four pots, and "My boards" to copy a set you own), Picture Bingo and Keno.
- **Card Lounge** (7): Crazy Colors, Rummy, Go Fish, Solitaire, Memory, Five Dice, Pearl Diver.
- **Board Harbor** (9): Checkers, Flip, Chess, Four in a Row, Star Checkers, Dominoes, Sea Fleet, Turtle Race, Harbor Tycoon.
- **Arcade** (7): Zip (a platformer: 16 levels in four worlds), Storm Fort (a run-and-gun: four missions, four giant
  captains), Reef Blocks, Pearl Garden, Glass Breaker, Bubble Arch, Electric Eel.

Shared by all games: one chip balance, a daily wheel, three quests a day, levels, 41 trophies, card backs and table
colors to unlock, and free chips whenever you run out. Tests check the rules and what the machines pay back.

## Develop

```bash
npm install
npm run dev        # play in the browser
npm test           # rules, payouts, and bots that finish every level of Zip and Storm Fort
npm run build      # production web build in dist/
```

How the code is laid out, how art and sound get in, and how to test a game without waiting for it:
[docs/how-it-is-built.md](docs/how-it-is-built.md).

## Android

The Android app is the same game wrapped with [Capacitor](https://capacitorjs.com/).

- **Download:** every push to `main` builds an APK in GitHub Actions and publishes it on the **apk-latest** release:
  `https://github.com/antoniortizajoa160887-cloud/Board/releases/download/apk-latest/lucky-lagoon.apk`.
  Allow installs from unknown sources the first time.
- **Updates:** the app looks at that release when it starts, and twice a day while it is closed. When a newer build
  exists it shows a notification; one tap downloads it, and Android asks you to confirm the installation.
- The APK is signed with a fixed key committed in `android/app/luckylagoon-debug.keystore`, so each new APK installs over
  the old one and keeps chips and progress.
- **Build it yourself** (needs Android Studio): `npm run android:sync`, then `npm run android:open` and press Run.

## Credits

Fonts: Limelight (Sorkin Type) and Jost (The Jost Project Authors), SIL Open Font License. 3D: three.js; physics of the
dice: cannon-es; interface: Preact. All characters, art, names, levels, music and boards are original to this project.
