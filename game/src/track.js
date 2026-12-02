// The circuit: a closed Catmull-Rom spline through the track's control points, sampled into
// a dense centreline with a distance at every sample. Everything else — the racing line the
// rivals follow, lap counting, off-track checks, the minimap — reads this one table.

import { ROAD_HALF } from './config.js';

/** Samples per control-point segment: the centreline is this smooth. */
const SAMPLES_PER_SEGMENT = 48;

/** How far ahead the racing line looks when it smooths a corner (in samples). */
const LINE_SMOOTH = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build a track from its definition. Returns the centreline samples (each with x, y, angle,
 * curvature and distance along the loop), the loop length, the start pose, and a racing line
 * (the same loop, pulled toward the inside of each corner).
 */
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Drop samples that land on top of each other (a tight control point can double back).
  const centre = [];
  for (const p of raw) {
    const last = centre[centre.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1.5) centre.push(p);
  }
  const count = centre.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const p = centre[i];
    const q = centre[(i + 1) % count];
    const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
    samples.push({ x: p[0], y: p[1], angle, dist: length, curve: 0 });
    length += Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  // Curvature at each sample: how sharply the heading turns over the next stretch.
  for (let i = 0; i < count; i += 1) {
    const a0 = samples[i].angle;
    const a1 = samples[(i + 12) % count].angle;
    let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    samples[i].curve = d;
  }
  // Racing line: the centreline eased toward the inside of each corner, so rivals cut the
  // apex instead of hugging the middle of the road.
  const line = samples.map((s, i) => {
    let nx = 0;
    let ny = 0;
    for (let k = -LINE_SMOOTH; k <= LINE_SMOOTH; k += 1) {
      const t = samples[(i + k + count) % count];
      nx += Math.cos(t.angle + Math.PI / 2) * t.curve;
      ny += Math.sin(t.angle + Math.PI / 2) * t.curve;
    }
    const m = Math.hypot(nx, ny) || 1;
    const pull = Math.min(ROAD_HALF * 0.42, (Math.hypot(nx, ny) / (2 * LINE_SMOOTH + 1)) * 900);
    return { x: s.x + (nx / m) * pull, y: s.y + (ny / m) * pull };
  });
  const start = samples[0];
  return {
    def,
    samples,
    line,
    length,
    count,
    halfWidth: ROAD_HALF,
    start: { x: start.x, y: start.y, angle: start.angle },
  };
}

/** Wrap a distance into [0, length). */
export function wrapDist(track, d) {
  let v = d % track.length;
  if (v < 0) v += track.length;
  return v;
}

/**
 * The nearest centreline sample to (x, y). Two questions are answered separately, because
 * the track folds near itself at the hairpins and one answer cannot serve both:
 * - how far off the road the car is: the true Euclidean nearest sample (a full scan);
 * - how far along the loop it is: the nearest sample near its last one (a window search),
 *   so progress stays continuous instead of jumping to the other leg of a hairpin.
 * Returns {index, dist, lateral, along}: index is the along-source sample (the next hint),
 * dist the true distance off the centreline, lateral the signed distance off it (positive =
 * left of travel) and along the distance along the loop.
 */
export function nearestSample(track, x, y, hintIndex) {
  const { samples, count } = track;
  const window = 60;
  let winBest = -1;
  let winD2 = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (hintIndex + k + count) % count;
    const s = samples[i];
    const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d2 < winD2) {
      winD2 = d2;
      winBest = i;
    }
  }
  let fullBest = winBest;
  let fullD2 = winD2;
  for (let i = 0; i < count; i += 1) {
    const s = samples[i];
    const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d2 < fullD2) {
      fullD2 = d2;
      fullBest = i;
    }
  }
  // Along the loop, follow the window result: it stays on the car's own leg. Only when the
  // hint was stale (a reset, a teleport) and the window is far from the road while the full
  // scan is much closer does the full scan take over.
  let alongIndex = winBest;
  if (winD2 > 200 * 200 && fullD2 < winD2 - 50 * 50) alongIndex = fullBest;
  const s = samples[alongIndex];
  const dx = x - s.x;
  const dy = y - s.y;
  const lateral = -dx * Math.sin(s.angle) + dy * Math.cos(s.angle);
  const along = s.dist + dx * Math.cos(s.angle) + dy * Math.sin(s.angle);
  return { index: alongIndex, dist: Math.sqrt(fullD2), lateral, along: wrapDist(track, along) };
}

/** True when (x, y) is off the asphalt. */
export function isOffTrack(track, x, y, hintIndex) {
  return nearestSample(track, x, y, hintIndex).dist > track.halfWidth;
}
