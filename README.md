# Tidebound Causeway

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ava-works/tidebound-causeway/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ava-works/tidebound-causeway/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Four wardens hold a flooding stone causeway against the Hollow Tide in
initiative-order turn-based tactics. Every forecast is honest; the tide is not.

## Play

Serve the `game/` folder with any static HTTP server, or from this repository:

```sh
node serve.ts
# open http://localhost:8080
```

The game is plain static files with no build step and no network requests:
`game/index.html` plus ES modules under `game/src/`.

## How it plays

- **Initiative order** — every unit acts once per round, fastest first. The
  queue across the top always shows who acts next.
- **Four wardens, combining abilities** — Mara the Warden shoves with Shield
  Slam, Ivo the Lantern Archer marks targets with Flare Mark (+4 to every hit,
  cover stripped), Sela the Tidecaller surges units across the stones, and
  Bram the Sapper plants a powder keg that bursts for 11 in a 3x3 square when
  his next turn begins.
- **Honest forecasts** — click a bracketed foe to see hit chance, damage,
  critical and counterattack, with the reasons (high ground, cover, flanking),
  before you commit. Misses report the roll that failed.
- **Terrain that changes the plan** — high stone, reed cover, shallows, bridge
  planks, a beacon shrine, and a deep channel that is impassable until someone
  is shoved into it. Low ground floods on rounds 3 and 6; amber dashed tiles
  warn you first.
- **Danger zone** — press D to paint every tile an enemy could strike next
  activation.
- **Three maps** — the Lantern Steps, the Reed Channels, and the Beacon
  Shrine, against skitters, husk brutes, hexers, slingers and Captain Vane,
  whose rally heals the drowned and whose presence strengthens nearby allies.
  Score rewards speed, heroes standing, and health left.

Controls: mouse, or arrows/WASD + Enter, 1 attack, 2 ability, Space end turn,
Esc cancel, D danger zone, R restart map, M sound, H help.

## Layout

- `game/` — the playable game (`index.html`, `styles.css`, `src/data.js`,
  `src/engine.js`, `src/enemy-ai.js`, `src/render.js`, `src/main.js`)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game in a browser
- `serve.ts` — dependency-free local server

Entered in the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
MIT licensed; see `LICENSE`.
