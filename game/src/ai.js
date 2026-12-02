// The rivals and the ghost. A rival steers toward a point ahead on the racing line and
// brakes for the corner it can see coming; it runs a touch faster when it trails the player
// and a touch slower when it leads, so the field stays close for a whole race. The ghost is
// the player's own best lap, replayed as a translucent car.

import { wrapDist } from './track.js';
import { fireBoost } from './car.js';

/**
 * Drive one rival for a step. Steering is a controller on two errors at once: the heading
 * to a point ahead on the racing line, and the car's lateral offset from that line, so a
 * car that slides wide steers back toward the road instead of driving parallel to it.
 * It brakes for the corner it can see coming, and runs a touch faster when it trails the
 * player and a touch slower when it leads, so the field stays close for a whole race.
 */
export function driveRival(car, track, dt, playerProgress, rivalProgress, random, time) {
  const { samples, line, count, length } = track;
  const speed = Math.abs(car.speed);

  // Aim further ahead the faster the car goes.
  const lookahead = 120 + speed * 0.35;
  const aheadDist = wrapDist(track, car.dist + lookahead);
  const aheadIndex = Math.floor((aheadDist / length) * count) % count;
  const target = line[aheadIndex];

  // Heading error to the aim point.
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const headingErr = wrapAngle(wantAngle - car.angle);

  // Lateral error from the racing line at the car's own place on the loop: the line point
  // nearest along the track, and which side of it the car sits on.
  const ownIndex = Math.floor((car.dist / length) * count) % count;
  const own = line[ownIndex];
  const ownSample = samples[ownIndex];
  const dx = car.x - own.x;
  const dy = car.y - own.y;
  const lateral = -dx * Math.sin(ownSample.angle) + dy * Math.cos(ownSample.angle);

  let steer = headingErr * 2.6 - lateral * 0.012;
  steer = Math.max(-1, Math.min(1, steer));

  // The corner ahead: brake early for it, the way the fast way round rewards. Take the
  // sharpest turn in the window ahead as the limit.
  let maxCurve = 0;
  for (let k = 10; k <= 60; k += 1) {
    maxCurve = Math.max(maxCurve, Math.abs(samples[(car.sampleIndex + k) % count].curve));
  }
  let targetSpeed = 500 - Math.min(380, maxCurve * 1200);

  // Rubber band: trail the player and gain, lead it and ease off — never more than a nudge.
  const gap = playerProgress - rivalProgress;
  if (gap > 60) targetSpeed *= 1.06;
  else if (gap < -120) targetSpeed *= 0.96;
  targetSpeed *= car.skill ?? 1;

  // A little human wobble, different per rival.
  steer += Math.sin(time * 1.7 + (car.wobbleSeed ?? 0)) * 0.05;
  steer = Math.max(-1, Math.min(1, steer));

  car.steer = steer;
  if (car.speed < targetSpeed) {
    car.throttle = 1;
    car.brake = 0;
  } else if (car.speed > targetSpeed + 40) {
    car.throttle = 0;
    car.brake = 1;
  } else {
    car.throttle = 0.25;
    car.brake = 0;
  }
  // A rival with a full meter spends it on the straight.
  if (maxCurve < 0.05 && car.speed > 200) fireBoost(car);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/**
 * A ghost: the positions the player held on its best lap, one per fixed step, with the lap
 * time. `record` appends a frame; `playback` returns the pose at a lap time, or null.
 */
export function createGhost() {
  return { frames: [], lapTime: 0, recording: false };
}

export function ghostRecord(ghost, car, lapTime) {
  if (!ghost.recording) return;
  ghost.frames.push({ t: lapTime, x: car.x, y: car.y, angle: car.angle });
}

export function ghostStartLap(ghost) {
  ghost.frames = [];
  ghost.lapTime = 0;
  ghost.recording = true;
}

export function ghostFinishLap(ghost, lapTime) {
  ghost.recording = false;
  ghost.lapTime = lapTime;
}

/** The ghost's pose `t` seconds into its lap, interpolated between recorded frames. */
export function ghostPose(ghost, t) {
  const frames = ghost.frames;
  if (frames.length < 2) return null;
  if (t <= frames[0].t) return frames[0];
  if (t >= frames[frames.length - 1].t) return frames[frames.length - 1];
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const f = (t - a.t) / (b.t - a.t || 1);
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angle: a.angle + wrapAngle(b.angle - a.angle) * f,
  };
}
