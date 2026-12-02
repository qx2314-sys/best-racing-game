// The screenshot scenes behind ?shot=menu|grid|race|finish. Each one plays the real rules
// forward from a fresh grid for a fixed number of steps, steered by the same autopilot the
// rivals use, so the frame is what a real race looks like and the same seed always gives
// the same frame. The race scene is picked twice: a first pass finds the most dramatic
// moment (the hardest drift), a second pass replays to exactly that moment.

import { LAPS, STEP } from './config.js';
import { driveRival } from './ai.js';
import { raceProgress } from './car.js';
import { finishRace, startRace, stepRace } from './game.js';
import { SCREEN_COUNTDOWN, SCREEN_MENU, SCREEN_RACE, SCREEN_RESULTS } from './render.js';

const SAMPLE = STEP;

/** One autopilot step for the player's car, then one race step for the whole field. */
function autoStep(state, time) {
  const player = state.player;
  driveRival(player, state.track, SAMPLE, raceProgress(player, state.track), raceProgress(player, state.track), null, time);
  stepRace(
    state,
    { steer: player.steer, throttle: player.throttle, brake: player.brake },
    false,
    SAMPLE,
    time,
  );
}

/** Re-run a fresh race from the grid to `seconds`, with the autopilot driving the player. */
function simulate(state, seconds) {
  startRace(state);
  let time = 0;
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    autoStep(state, time);
    time += SAMPLE;
    if (state.player.finished) break;
  }
  return time;
}

/** The race scene: find the hardest drift in 45 seconds, then replay to that moment. */
function stageRace(state) {
  startRace(state);
  let time = 0;
  let bestTime = 20;
  let bestScore = -1;
  for (let i = 0; i < Math.floor(45 / SAMPLE); i += 1) {
    autoStep(state, time);
    time += SAMPLE;
    if (state.player.finished) break;
    if (time < 8) continue;
    // A close rival in the frame is worth almost as much as the drift itself.
    let near = Infinity;
    for (const r of state.rivals) {
      near = Math.min(near, Math.hypot(r.x - state.player.x, r.y - state.player.y));
    }
    const score = state.player.drift * Math.abs(state.player.speed) + (near < 500 ? 60 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestTime = time;
    }
  }
  simulate(state, bestTime);
  state.flash = '';
  return { screen: SCREEN_RACE };
}

/** The finish scene: race to the end, then show the results table. */
function stageFinish(state) {
  simulate(state, 400);
  finishRace(state);
  return { screen: SCREEN_RESULTS };
}

/** The grid scene: two red lights lit, cars waiting on the start line. */
function stageGrid(state) {
  startRace(state);
  state.countdown = 1.05;
  state.countdownLights = 2;
  return { screen: SCREEN_COUNTDOWN };
}

export function stageShot(name, state) {
  if (name === 'menu') return { screen: SCREEN_MENU };
  if (name === 'grid') return stageGrid(state);
  if (name === 'race') return stageRace(state);
  if (name === 'finish') return stageFinish(state);
  return { screen: SCREEN_MENU };
}

export { LAPS };
