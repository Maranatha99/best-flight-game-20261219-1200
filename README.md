# TIRTA — Water-Bomber of the Volcano Lakes

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Maranatha99/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Maranatha99/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete original flight game. You fly the **TIRTA-1 “Kakatua”**, a
seaplane water-bomber, over a volcanic island of rice terraces, pine
forest, villages and **six named scoop lakes**. **Twelve fire fronts**
threaten the villages; the only weapon is lake water, carried one belly
tank at a time through monsoon gusts.

Built for make.fun (referral code: `s11m3687`). Plain HTML canvas + ES
modules, no libraries, no network, no external assets: the island,
seaplane and every sound are generated in code.

## The loop

1. **Scoop** — skim any lake low (under ~85 ft) at 70–150 kt and the
   pontoons bite: spray flies, speed bleeds, the tank fills. The crater
   lake, Danau Kawah, sits at 1,220 ft beside the high fires — close,
   but thin gusty air.
2. **Climb** through monsoon wind and gusts that shove the plane
   sideways. The HUD shows altitude, airspeed, heading compass tape,
   tank, fuel, hull, wind, a minimap and a bearing arrow to the front.
3. **Drop** — release over the gold target ring. The blue DROP marker
   predicts the splash point with wind drift; a full tank in the ring
   knocks a front down hard, partial loads still help.
4. Fires **grow every second** and end the run at 100% — a front left
   alone takes its village. A drifting **rain cell** douses whatever it
   covers; use it.
5. **Land** slow on the orange buoy strip on Danau Tirta to refuel and
   repair. Four missions escalate from three home-valley fronts to the
   six-front Monsoon Wall, with a choice of **six ground-crew refits**
   (Belly Tank XL, Monsoon Engine, Ram Scoops, Drift Sight…) between
   missions. Three difficulties: Calm Season, Fire Season, Monsoon Fury.

## Controls

| Input | Action |
|---|---|
| `←` `→` or `A` / `D` | Bank and turn |
| `↑` / `↓` | Climb / descend (arcade style: up climbs) |
| `W` / `S`, `Shift` / `Ctrl`, mouse wheel | Throttle |
| Mouse move | Gentle steering toward the cursor |
| `Space` or click | Drop the water load |
| `1`–`3` | Difficulty on title / refit choice between missions |
| `P` pause · `H` help · `M` mute · `R` restart · `Enter` start | |

## Features

- Pseudo-3D chase view over a projected terrain mesh: volcano with a
  breathing smoke vent and crater lake, contour-banded rice terraces,
  reflective lakes with sun glints, pine forest, roofed villages, coast
  and open sea.
- Detailed code-drawn seaplane: high wing with registration, twin
  pontoons, canopy and pilot, prop blur, nav lights, belly tank gauge,
  scoop spray streaming off the floats.
- Lit instrument HUD: compass tape, airspeed/altitude, tank/fuel/hull/
  throttle bars, mission panel with per-front intensity, wind readout,
  minimap with lakes, fires, rain cell and plane arrow.
- Generated WebAudio: radial engine, wind rush, scoop spray, splash,
  alarms and chimes. Zero audio files.
- Deterministic seeded world; source split into single-job modules:
  `config.js` (lakes, fires, missions, refits), `world.js` (island
  elevation + terrain), `state.js` (flight model, scoop/drop, fire
  spread), `render.js` (terrain mesh, plane, HUD, screens), `input.js`,
  `audio.js`, `shots.js` (deterministic screenshot scenes), `main.js`.

## Run it

Open `game/index.html` in a browser, or serve the folder statically.
Screenshot scenes: `game/index.html?shot=cover|title|scoop|drop`.
