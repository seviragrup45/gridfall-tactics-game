[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/seviragrup45/gridfall-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/seviragrup45/gridfall-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Gridfall Tactics

Built for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

Command geometric tokens — shields, lances, prisms and crosses — across
three 11×8 battlefields: a river ford, a pine ambush, and the Crimson
Keep. Blue tiles show a token's move, red rings show its strike range,
and every combat forecast is exact: damage and counterattack, no dice.
The crimson force is run by a planner that scores every reachable tile
with the same forecast, so terrain wins battles — forests and forts
blunt blows, hills extend a prism archer's reach.

## How to play

- **Click a teal token** (or Tab to cycle, Enter to select), then click a
  blue tile to move — the dotted line previews the path.
- After moving, **red-ringed foes** can be attacked; click one for the
  exact forecast, then Confirm. A Mender clicks a wounded ally to heal.
- **Wait** ends a token, **Undo move** takes a move back before acting,
  **End Turn** hands over to the crimson phase.
- Four token types per side: Vanguard, Lancer (charge +3 after moving
  3+ tiles), Prism Archer (range 2–3), Mender (heals 10) — against
  Crimson Brutes, Stingers, Hexbows and Wardens.
- Terrain: Forest +2 DEF · Hill +2 ATK and +1 ranged reach · Fort
  +3 DEF and mends 4 HP a round · Water and Wall block movement.
- Win all three stages (5v5, 6v5, 7v6) to earn stars for speed and
  keeping every token alive. Stages unlock as you win.
- Keys: Arrows/WASD cursor · Enter/Space select · Esc cancel ·
  E end turn · U undo · Tab next token · H help · `?seed=N` replays
  the same battle.

## Run it

Static files, no build step, no network, no sound — pure canvas.

```sh
node serve.ts        # then open http://localhost:8080
```

Hand in the entry (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
