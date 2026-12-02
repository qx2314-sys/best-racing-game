// The race itself: the grid, the countdown, laps and positions, the ghost, and the results
// table. The renderer paints this state; main.js owns the screen flow around it.

import { BEST_KEY, CARS, COUNTDOWN, LAPS, RIVALS_DEFS, STEP, TRACKS } from './config.js';
import { buildTrack, wrapDist } from './track.js';
import { collideCars, createCar, fireBoost, raceProgress, stepCar } from './car.js';
import { createGhost, driveRival, ghostPose } from './ai.js';
import { addDust, addSkid, addSparks, addSmoke, createParticles, stepParticles } from './particles.js';
import { CAR_LENGTH } from './car.js';

function readBest(trackId) {
  try {
    const all = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
    return all[trackId] || 0;
  } catch {
    return 0;
  }
}

function saveBest(trackId, seconds) {
  try {
    const all = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
    all[trackId] = seconds;
    window.localStorage.setItem(BEST_KEY, JSON.stringify(all));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

/** A fresh game: menu selections, the first track built, cars parked on the grid. */
export function createGame(seed) {
  const state = {
    seed,
    carIndex: 0,
    trackIndex: 0,
    track: null,
    player: null,
    rivals: [],
    particles: createParticles(seed),
    ghost: createGhost(),
    ghostPose: null,
    raceTime: 0,
    countdown: 0,
    countdownLights: 0,
    positions: [],
    results: null,
    flash: '',
    flashUntil: 0,
    bestLap: 0,
    lapStartTime: 0,
    currentLapFrames: [],
    menuCarRects: [],
    menuTrackRects: [],
  };
  loadTrack(state, 0);
  state.bestLap = readBest(state.track.def.id);
  return state;
}

/** Build a track and park every car on its grid. */
export function loadTrack(state, trackIndex) {
  state.trackIndex = trackIndex;
  state.track = buildTrack(TRACKS[trackIndex]);
  state.bestLap = readBest(state.track.def.id);
  placeOnGrid(state);
  updatePositions(state);
}

/** Stagger the four cars behind the start line, player last so the rivals are in sight. */
export function placeOnGrid(state) {
  const track = state.track;
  const defs = [state.carIndex, ...RIVALS_DEFS.map((r) => r.car)];
  const cars = [];
  for (let i = 0; i < 4; i += 1) {
    const back = 90 + Math.floor(i / 2) * 75;
    const side = i % 2 === 0 ? -30 : 30;
    const dist = wrapDist(track, -back);
    const index = Math.floor((dist / track.length) * track.count) % track.count;
    const s = track.samples[index];
    const nx = Math.cos(s.angle + Math.PI / 2) * side;
    const ny = Math.sin(s.angle + Math.PI / 2) * side;
    const car = createCar(CARS[defs[i]], s.x + nx, s.y + ny, s.angle, i === 0);
    car.sampleIndex = index;
    car.dist = dist;
    car.lap = 0;
    car.lapStartTime = 0;
    if (i > 0) {
      car.skill = RIVALS_DEFS[i - 1].skill;
      car.wobbleSeed = i * 2.1;
      car.name = RIVALS_DEFS[i - 1].name;
    } else {
      car.name = 'YOU';
    }
    cars.push(car);
  }
  state.player = cars[0];
  state.rivals = cars.slice(1);
  state.ghost = createGhost();
  state.ghostPose = null;
  state.currentLapFrames = [];
  updatePositions(state);
}

/** Fresh race: cars back on the grid, clocks at zero, the ghost recording. */
export function startRace(state) {
  placeOnGrid(state);
  state.raceTime = 0;
  state.countdown = 0;
  state.countdownLights = 0;
  state.results = null;
  state.flash = '';
  state.currentLapFrames = [];
  state.player.lapStartTime = 0;
  for (const rival of state.rivals) rival.lapStartTime = 0;
}

/** Advance the countdown. Returns 'go' on the green light, 'red' on each new light. */
export function stepCountdown(state, dt) {
  state.countdown += dt;
  const total = COUNTDOWN.red + COUNTDOWN.amber + COUNTDOWN.green;
  const lights = Math.min(3, Math.floor(state.countdown / COUNTDOWN.red));
  let event = null;
  if (lights > state.countdownLights) {
    state.countdownLights = lights;
    event = 'red';
  }
  if (state.countdown >= total) {
    state.countdownLights = 3;
    return 'go';
  }
  return event;
}

/** One fixed step of the race. `drive` is the player's input; `boost` fires the boost. */
export function stepRace(state, drive, boost, dt, time) {
  const player = state.player;
  const track = state.track;
  player.steer = drive.steer;
  player.throttle = drive.throttle;
  player.brake = drive.brake;
  if (boost) fireBoost(player);

  state.raceTime += dt;
  const all = [player, ...state.rivals];
  const playerProgress = raceProgress(player, track);
  for (const rival of state.rivals) {
    if (rival.finished) {
      rival.throttle = 0;
      rival.brake = 0.4;
      rival.steer = 0;
    } else {
      driveRival(rival, track, dt, playerProgress, raceProgress(rival, track), null, time);
    }
  }
  for (const car of all) {
    const prevLap = car.lap;
    stepCar(car, track, dt);
    if (car.lap > prevLap) onLapLine(state, car);
    if (car.lap > LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = state.raceTime;
    }
  }
  for (let i = 0; i < all.length; i += 1) {
    for (let j = i + 1; j < all.length; j += 1) collideCars(all[i], all[j]);
  }
  // The ghost: record this lap into its own buffer, replay the best lap kept so far.
  const lapTime = state.raceTime - player.lapStartTime;
  state.currentLapFrames.push({ t: lapTime, x: player.x, y: player.y, angle: player.angle });
  if (state.ghost.frames.length > 1 && player.lap >= 1 && !player.finished) {
    state.ghostPose = ghostPose(state.ghost, lapTime);
  } else {
    state.ghostPose = null;
  }
  emitParticles(state, all, dt);
  stepParticles(state.particles, dt);
  updatePositions(state);
  return player.finished;
}

/** A car crossed the start/finish line: time its lap, keep the best, flash the news. */
function onLapLine(state, car) {
  const lapTime = state.raceTime - car.lapStartTime;
  car.lapStartTime = state.raceTime;
  // The frames of the lap that just ended, kept before the buffer restarts.
  const finishedFrames = state.currentLapFrames;
  if (car.isPlayer) state.currentLapFrames = [];
  if (car.lap <= 1) return; // The first crossing just starts lap 1.
  car.lastLapTime = lapTime;
  car.lapTimes.push(lapTime);
  if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
  if (car.isPlayer) {
    if (lapTime < state.bestLap || state.bestLap === 0) {
      state.bestLap = lapTime;
      saveBest(state.track.def.id, lapTime);
      // Keep this lap as the ghost to chase: the frames just recorded become the best.
      state.ghost.frames = finishedFrames;
      state.ghost.lapTime = lapTime;
      state.flash = 'NEW BEST LAP!';
      state.flashUntil = performance.now() + 2200;
    }
    if (car.lap === LAPS) {
      state.flash = 'FINAL LAP';
      state.flashUntil = performance.now() + 2200;
    }
  }
}

/** Skids, smoke, dust and sparks from what the cars just did. */
function emitParticles(state, cars, dt) {
  const p = state.particles;
  for (const car of cars) {
    const rearX = car.x - Math.cos(car.angle) * (CAR_LENGTH / 2 - 4);
    const rearY = car.y - Math.sin(car.angle) * (CAR_LENGTH / 2 - 4);
    const perpX = Math.cos(car.angle + Math.PI / 2);
    const perpY = Math.sin(car.angle + Math.PI / 2);
    if (car.drift > 0.3 && Math.abs(car.speed) > 150) {
      for (const side of [-1, 1]) {
        addSkid(p, rearX + perpX * side * 10, rearY + perpY * side * 10, car.angle, car.drift);
        addSmoke(p, rearX + perpX * side * 10, rearY + perpY * side * 10, car.velX, car.velY);
      }
    }
    if (car.offTrack && Math.abs(car.speed) > 80) {
      addDust(p, rearX, rearY, car.velX, car.velY);
    }
    if (car.sparks > 0) {
      addSparks(p, car.x, car.y, 6);
      car.sparks = 0;
    }
  }
  void dt;
}

/** Rank every car by laps, then distance along the loop. */
export function updatePositions(state) {
  const all = [state.player, ...state.rivals];
  state.positions = [...all].sort((a, b) => {
    const pa = a.finished ? Infinity : raceProgress(a, state.track);
    const pb = b.finished ? Infinity : raceProgress(b, state.track);
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return pb - pa;
  });
}

/** The results table once the player finishes. */
export function finishRace(state) {
  const track = state.track;
  const rows = [state.player, ...state.rivals].map((car) => {
    let total = car.finishTime;
    if (!car.finished) {
      const remaining = (LAPS + 1 - car.lap) * track.length - car.dist;
      total = state.raceTime + Math.max(0, remaining) / Math.max(120, Math.abs(car.speed));
    }
    return {
      name: car.name,
      color: car.def.body,
      isPlayer: car.isPlayer,
      totalTime: total,
      bestLap: car.bestLap || 0,
      finished: car.finished,
    };
  });
  rows.sort((a, b) => a.totalTime - b.totalTime);
  state.results = rows;
}

export { STEP };
