// One car: arcade physics with a drift model. Steering turns the nose; at speed, hard
// steering breaks the tail loose, the car slides sideways, and the slide charges boost.
// The car never leaves the world: off the asphalt it drags and throws dust instead.

import { BOOST, OFFTRACK, STEP } from './config.js';
import { nearestSample, wrapDist } from './track.js';

export const CAR_LENGTH = 44;
export const CAR_WIDTH = 22;

/**
 * A car on the grid. `def` is one of CARS; `isPlayer` decides whether input or the AI
 * steers it. `dist` is its distance along the loop, used for laps and positions.
 */
export function createCar(def, x, y, angle, isPlayer) {
  return {
    def,
    isPlayer,
    x,
    y,
    angle,
    speed: 0,
    velX: 0,
    velY: 0,
    drift: 0,
    boost: 0,
    boosting: 0,
    offTrack: false,
    sampleIndex: 0,
    dist: 0,
    lap: 1,
    lapStartDist: 0,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    bestLap: 0,
    lastLapTime: 0,
    sparks: 0,
    // Input, filled in by the driver each step: steer in [-1, 1], throttle 0..1, brake 0..1.
    steer: 0,
    throttle: 0,
    brake: 0,
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function stepCar(car, track, dt) {
  const def = car.def;
  const topSpeed = def.topSpeed + (car.boosting > 0 ? BOOST.boostTopSpeed : 0);
  const accel = def.accel + (car.boosting > 0 ? BOOST.boostAccel : 0);

  // Steering: full lock at low speed, less as the car gets faster, so it stays drivable.
  const speedFactor = 1 / (1 + Math.abs(car.speed) / 300);
  const steerRate = 3.0 * speedFactor * def.grip;
  car.angle += car.steer * steerRate * (car.speed >= 0 ? 1 : -1) * dt * Math.min(1, Math.abs(car.speed) / 60 + 0.25);

  // Forward force and drag.
  if (car.throttle > 0) car.speed += accel * car.throttle * dt;
  if (car.brake > 0) car.speed -= (car.brake > 0.5 ? 520 : 240) * dt;
  if (car.throttle <= 0 && car.brake <= 0) car.speed -= car.speed * 0.35 * dt;
  car.speed -= car.speed * 0.12 * dt;
  if (car.speed > topSpeed) car.speed = Math.max(topSpeed, car.speed - 500 * dt);
  if (car.speed < -90) car.speed = -90;

  // Drift: steering hard at speed slides the tail out. The slide is the fun — and the fuel.
  const steerHard = Math.abs(car.steer) > 0.55 && Math.abs(car.speed) > 160;
  const targetDrift = steerHard ? Math.min(1, Math.abs(car.speed) / 320) * def.drift : 0;
  car.drift += (targetDrift - car.drift) * Math.min(1, dt * 6);
  const slideAngle = car.angle + car.steer * car.drift * 0.55;
  const vx = Math.cos(slideAngle) * car.speed;
  const vy = Math.sin(slideAngle) * car.speed;
  car.velX += (vx - car.velX) * Math.min(1, dt * (car.drift > 0.3 ? 3.2 : 9));
  car.velY += (vy - car.velY) * Math.min(1, dt * (car.drift > 0.3 ? 3.2 : 9));
  car.x += car.velX * dt;
  car.y += car.velY * dt;

  // Off the asphalt: heavy drag and a soft speed ceiling, never a dead stop.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.offTrack = near.dist > track.halfWidth;
  if (car.offTrack) {
    car.speed *= 1 - OFFTRACK.drag * dt;
    if (Math.abs(car.speed) > OFFTRACK.maxSpeed) {
      const over = Math.abs(car.speed) - OFFTRACK.maxSpeed;
      car.speed -= Math.sign(car.speed) * Math.min(over, 400 * dt);
    }
  }

  // Progress along the loop, for laps and positions.
  const prevDist = car.dist;
  car.dist = wrapDist(track, near.along);
  if (prevDist > track.length * 0.75 && car.dist < track.length * 0.25) {
    car.lap += 1;
  } else if (prevDist < track.length * 0.25 && car.dist > track.length * 0.75) {
    car.lap -= 1; // Reversed over the line: un-count it.
  }

  // Boost: drifting charges it; holding boost spends it.
  if (car.drift > 0.35 && car.speed > 150) {
    car.boost = Math.min(1, car.boost + BOOST.chargePerSecondDrifting * dt * car.drift);
  } else {
    car.boost = Math.max(0, car.boost - BOOST.drainPerSecond * dt);
  }
  if (car.boosting > 0) car.boosting -= dt;
  car.sparks = Math.max(0, car.sparks - dt);

  return near;
}

/** Spend a full boost meter. Returns true when the boost actually fired. */
export function fireBoost(car) {
  if (car.boost >= 0.98 && car.boosting <= 0) {
    car.boost = 0;
    car.boosting = BOOST.boostSeconds;
    return true;
  }
  return false;
}

/** Push two overlapping cars apart, and trade a little speed between them. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.82;
  if (d === 0 || d >= min) return;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const swap = (a.speed + b.speed) / 2;
  a.speed = a.speed * 0.85 + swap * 0.15;
  b.speed = b.speed * 0.85 + swap * 0.15;
  a.sparks = 0.25;
  b.sparks = 0.25;
}

/** A car's racing progress, for the standings: laps first, then distance along the loop. */
export function raceProgress(car, track) {
  return car.lap * track.length + car.dist;
}

export { STEP, angleDiff };
