# Emberwing Courier

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200?ref=z9221bm1)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/pumagin/best-flight-game-20261219-1200/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200?ref=z9221bm1)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/pumagin/best-flight-game-20261219-1200/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200?ref=z9221bm1)

A complete, original flight game that plays offline in a desktop browser.
You are the dawn mail pilot of the Emberwing, a little cream-and-ember
propeller plane working a river valley: a home runway, patchwork fields, a
bending river, a lakeside town, wind turbines on the ridge and balloons
drifting through your airspace.

## The sorties

1. **Dawn Ring Run** — thread 6 golden rings over the waking valley, then
   land back on runway 36.
2. **River Parcel Post** — drop 3 mail parcels on lit pads with SPACE,
   thread 4 rings, and mind the crosswind pushing your parcels sideways.
3. **Dusk Storm Circuit** — 8 tight rings in gusting dusk air on short fuel.
   Catch a gold fuel orb or glide home dead-stick.

Every sortie ends the same way: a real landing. Gear down, flaps down,
speed under 90 knots, sink rate gentle — grease it for the bonus, or fold
the gear trying. Fuel burns with throttle, hull suffers when you clip a
balloon or a turbine, and gold **F** orbs and green **+** kits are worth a
detour when the gauges say so.

## Controls

- **W / S** — throttle up / down
- **← →** or **A / D** — bank (the turn follows the bank, like a real wing)
- **↑ / ↓** — climb / descend; mouse or touch drag also steers
- **SPACE** — drop a parcel · **F** flaps · **G** gear · **B** brake
- **C** — chase / cockpit camera · **P** pause · **M** mute · **R** restart

Stall speed is real: slow down too much with the nose high and she buffets,
drops her nose and sinks until you lower it and add power. The HUD shows
airspeed, altitude, heading, attitude, throttle, fuel, hull and a valley
map with the next objective pulsing.

## Run it

No build step and no network: serve `game/` with any static server, or

```sh
node serve.ts        # then open http://localhost:8080
```

`main.ts` is the hand-in program: it copies `game/` and `screenshots/` to
the output directory and writes `dossier.json` with the vendored
`vendor/makefun-game.ts`. Locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/src/world.js` — the valley, flight model, objectives, damage, landing rules
- `game/src/render.js` — perspective chase/cockpit renderer, terrain, aircraft
- `game/src/hud.js` — instruments, compass, minimap, title and end screens
- `game/src/config.js` — the three sorties and tuning numbers
- `game/src/input.js` — keyboard, mouse-drag and touch stick
- `game/src/audio.js` — synthesised engine, slipstream and cues (no audio files)
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover` etc.)
- `game/src/main.js` — boot, screens and the frame loop

All art is drawn in code and all sound is synthesised; nothing is loaded
from the network. MIT licensed.
