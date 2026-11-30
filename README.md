# Lanternfall

[![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![make.fun](https://img.shields.io/badge/make.fun-best--survival--game--01-orange)](https://make.fun/bounty/best-survival-game-20261130-2200)

**Lanternfall** is a 2D top-down survival game. You are the last Lantern
Keeper of Cinder Isle: the lighthouse lantern is out, and every night the
gloam crawl out of the forest. Spend the day gathering wood, stone, berries,
mushrooms, herbs and fish, craft torches, walls and salves, cook at the
campfire — then survive the night. How many days can you last?

## How to play

- **WASD / arrows** — move
- **Mouse** — aim, **click** — swing your lantern-axe
- **E** — gather (chop wood, mine stone, pick berries, catch fish)
- **C** — craft menu: torch (2 wood), wooden wall (3 wood + 2 stone),
  herbal salve (2 herbs), cook fish / berries at the campfire
- **F** — eat the selected food / use a salve
- **1–8** — select an inventory slot
- **P / Esc** — pause, **Space** — start / restart

## The loop

- **Day (150s):** gather and build while it is safe. Thornboars roam the
  island and charge if you get close.
- **Dusk:** the light fades. Get back to the campfire, light torches — the
  gloam avoid their glow.
- **Night (90s):** gloamlings hunt you and your walls. Brutes join from
  night 2. Torches and walls buy you time; your lantern-axe does the rest.
- **Dawn:** nodes regrow, the fog lifts, and a new day begins. Hunger never
  stops — eat raw now, or cook at the fire for a bigger meal later.

Health falls to gloam claws, boar charges, and starvation. Salves heal 30.
Your best run is saved locally.

## Tech

Pure canvas 2D, no libraries, no assets, no network. All art is procedural
canvas drawing; all sound is synthesized WebAudio. Screenshots are staged
deterministically from the real rules (`?shot=night|day|dusk|dawn&seed=N`)
and rendered by the game itself.

## Run it

```sh
node serve.ts        # http://localhost:8080/
```

`main.ts` (Node 22, stdlib only) copies `game/` + `screenshots/` into the
output directory and builds the entry dossier with the kit's `buildDossier`.
