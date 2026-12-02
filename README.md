# Emberline GP
[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/astutiseksi/emberline-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/astutiseksi/emberline-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Entry for make.fun `best-racing-game-20261202-2000` — a complete, original
top-down arcade racing game that plays offline in a desktop browser from its
own static files. No libraries, no network requests, no build step: open
`game/index.html` and drive.

## The game

Three laps, six cars, one tiny grand prix. Pick one of three cars and one of
three tracks, wait for the lights, and race.

- **Cars that play differently** — Komet (balanced wedge, #7), Badger (grippy
  hatch that launches hard, #12), Falcon (fastest GT with the loosest tail,
  #27). Each has its own top speed, acceleration, grip and silhouette.
- **Tracks that play differently** — Sunset Bay (flowing coastal loop),
  Cinder Hairpin (hairpin plus S-curves), Ember Ridge (long straight, chicane,
  tightening final corner). Each is a Catmull-Rom circuit with its own shape.
- **Corners reward braking early** — a corner's safe speed is the tighter of
  what the tyres hold and what the steering can turn through, so arriving too
  fast means sliding wide, scrubbing speed and running onto the grass.
- **A field that stays close** — five AI drivers follow a racing line, brake
  for the corner ahead, and rubber-band gently toward the player, so the pack
  is still racing together on lap 3.
- **Feel** — countdown lights, drift smoke and skid marks, off-track dust and
  rumble, speed lines at full throttle, brake-light glow, and a synthesised
  engine, skid and beeps (WebAudio, generated live — no audio files).
  HUD: lap counter, live position, race timer, best lap, speed readout, and a
  minimap with every car. Results table with lap times at the finish.

## Controls

Arrows or WASD to drive, Space handbrake, P pause, R restart, M mute,
Enter to start. Mouse works on every menu button.

## Files

- `game/index.html` + `game/style.css` — page and HUD
- `game/src/config.js` — cars, tracks, race settings
- `game/src/track.js` — circuit sampling, progress and curvature queries
- `game/src/physics.js` — car dynamics, grip limit, steering limit
- `game/src/ai.js` — opponent drivers and rubber-banding
- `game/src/race.js` — grid, countdown, laps, positions, results
- `game/src/render.js` — world, cars, effects, minimap, countdown lights
- `game/src/audio.js` — synthesised sounds (WebAudio)
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic staged frames for the screenshots
- `game/src/main.js` — boot, frame loop, menus, HUD
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` with the kit's `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the game's own code (cover first)

## Play it locally

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

## Hand it in (for the parent session)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Note for the parent session: this entry's repository README still needs the
competition's three live make.fun badges and the repo About needs the `makefun`
topic plus a make.fun website, per the kit's `repo_readme` / `repo_about`
checks — add them at repo creation, before submit.
