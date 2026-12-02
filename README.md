# best-racing-game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/qx2314-sys/best-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/qx2314-sys/best-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ghostline GP — a top-down night street race. Drift to charge boost, race three rivals who stay on your bumper for the whole race, and chase the ghost of your own best lap. Two circuits (Neon Loop's hairpin and S-curves, Harbour Sprint's fast sweepers and chicane), three cars with different answers to the same corners, three laps, a countdown start, live lap counter, speed readout, positions and a results table. Keyboard and mouse, no build step, no network: plain static files under `game/`.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. Arrows or WASD drive, Space fires boost, P pauses, R restarts, M goes back to the menu.

## How it plays

- **Drift is the second engine.** Steering hard at speed slides the tail out, lays skid marks and smoke, and charges the boost meter. A full meter is a 2.2-second boost.
- **Corners reward braking early.** The rivals brake for the corner they can see coming; arrive too fast and the road runs out under you.
- **The field stays close.** Rivals rubber-band just enough to keep the race a race, and your best lap comes back as a translucent ghost to chase.
- **Two circuits, three cars.** Pick the balanced Vortex, the loose, fast Comet, or the heavy, grippy Brick — each with its own silhouette and handling.

## Layout

- `game/index.html` — the page; `game/src/` holds one file per job: `config.js` (tuning, cars, tracks), `track.js` (circuit geometry), `car.js` (physics and drift), `ai.js` (rivals and the ghost), `particles.js` (skids, smoke, sparks), `audio.js` (synthesised engine and beeps), `render.js` (the night city, the cars, the HUD), `game.js` (the race: grid, countdown, laps, results), `shots.js` (deterministic screenshot scenes), `input.js`, `main.js`.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — four screenshots of the game itself, taken by its maker in a browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=fgckatac&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
