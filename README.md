# Emberfall Alpine

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/airdropmenn-max/emberfall-alpine-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/airdropmenn-max/emberfall-alpine-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A golden-hour alpine valley flight game for the
[make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
You fly the cream-and-ember taildragger **EV-36** on an evening sortie over
the Emberfall valley: snow-capped ridges, a reflective river and lake, a
lamplit village, pine forest and runway 36 on the valley floor.

## The sortie

1. **Ring run** — thread five amber gates up the valley, banking between
   the walls.
2. **Cargo drop** — release a supply crate under parachute into the lit
   meadow zone; accuracy pays.
3. **Home to runway 36** — gear down, flaps set, and a landing graded on
   sink rate, centreline, touchdown zone and speed.

Fuel burn, stall behaviour, airframe damage and a final S–D grade turn the
flight into decisions, not just sightseeing.

## Controls

| Input | Action |
| --- | --- |
| W / S or mouse wheel | throttle |
| Arrow keys, A / D, or mouse | pitch and bank (bank turns you) |
| Space | drop cargo |
| G · F · B | gear · flaps · brake |
| C | chase ⇄ cockpit camera (six live gauges) |
| P · H · R | pause · help · restart |

## Running it

The game is plain static files under `game/` with no build step and no
network requests — every sound is synthesised with WebAudio and every pixel
is drawn on canvas. Serve it locally with:

```sh
node serve.ts   # then open http://localhost:8080
```

`main.ts` is the hand-in program: it copies `game/` and `screenshots/` to
`/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the
kit's vendored `buildDossier`.

## Source layout

- `game/src/world-data.js` — seeded terrain, village, forest, ring course
- `game/src/flight-model.js` — physics, stall, fuel, landing grade
- `game/src/missions.js` — the three-part sortie, crate, score ledger
- `game/src/alpine-world.js` — valley renderer and perspective camera
- `game/src/aircraft-render.js` — chase aircraft and cockpit gauges
- `game/src/cockpit-hud.js` — HUD, compass tape, overlays, final grade
- `game/src/input-controls.js` — keyboard and mouse steering
- `game/src/audio-engine.js` — procedural WebAudio engine and effects
- `game/src/screenshot-staging.js` — reproducible `?scene=` gameplay states
- `game/src/main.js` — game loop and wiring

MIT licensed; see `LICENSE`.
