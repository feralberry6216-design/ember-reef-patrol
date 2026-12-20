# Ember Reef Patrol

[![make.fun competition](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/feralberry6216-design/ember-reef-patrol/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/feralberry6216-design/ember-reef-patrol/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

An original seaplane flight game for the [make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261220-1200).

One sortie over a volcanic archipelago, four jobs:

1. Thread three glowing survey rings over the reef.
2. Drop a supply crate on the orange buoy (mind the trade wind).
3. Hold a low rescue pass over the raft beacon for three seconds.
4. Land northbound on the island runway, slow and gentle.

Throttle, pitch, banked turns, flaps, stall, fuel and hull all matter.
Chase and cockpit cameras, lit instruments (airspeed, altitude, attitude,
vertical speed), compass ribbon, minimap and procedural engine/wind audio.

## Play

Serve `game/` with any static HTTP server, or from this directory:

```sh
node serve.ts
```

then open http://localhost:8080 in desktop Chrome. No network requests;
every file the game loads ships under `game/`.

Controls: W/S throttle · ↑/↓ pitch · A/D or ←/→ bank · mouse held to steer ·
SPACE drop crate · F flaps · C camera · P pause · R restart · M mute.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`
with the vendored make.fun library in `vendor/makefun-game.ts`.

MIT licensed. All art, names and sounds are original and generated in code.
