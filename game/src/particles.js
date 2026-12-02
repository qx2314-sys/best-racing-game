// Skid marks, tyre smoke, sparks and speed lines: the frame's evidence that the car is
// moving fast and sliding. Skids are laid down as short segments and fade slowly; smoke and
// sparks are particles with a short life.

import { createRandom } from './random.js';

/** How many skid segments the track remembers before the oldest fade out. */
const MAX_SKIDS = 900;

/** How many live particles at once. */
const MAX_PARTICLES = 420;

export function createParticles(randomSeed) {
  return {
    random: createRandom(randomSeed),
    skids: [],
    puffs: [],
  };
}

/** Lay a skid segment under a sliding rear wheel. */
export function addSkid(p, x, y, angle, strength) {
  if (p.skids.length >= MAX_SKIDS) p.skids.shift();
  p.skids.push({ x, y, angle, strength, life: 1 });
}

/** A puff of tyre smoke at a drifting wheel. */
export function addSmoke(p, x, y, vx, vy) {
  if (p.puffs.length >= MAX_PARTICLES) return;
  const r = p.random;
  p.puffs.push({
    kind: 'smoke',
    x: x + r.range(-6, 6),
    y: y + r.range(-6, 6),
    vx: vx * 0.2 + r.range(-24, 24),
    vy: vy * 0.2 + r.range(-24, 24),
    size: r.range(7, 14),
    life: 1,
    decay: r.range(0.9, 1.6),
  });
}

/** Sparks from a scrape between two cars. */
export function addSparks(p, x, y, count) {
  const r = p.random;
  for (let i = 0; i < count; i += 1) {
    if (p.puffs.length >= MAX_PARTICLES) return;
    const a = r.range(0, Math.PI * 2);
    const sp = r.range(60, 260);
    p.puffs.push({
      kind: 'spark',
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      size: r.range(1.5, 3),
      life: 1,
      decay: r.range(2.5, 4),
    });
  }
}

/** Dust kicked up off the asphalt. */
export function addDust(p, x, y, vx, vy) {
  if (p.puffs.length >= MAX_PARTICLES) return;
  const r = p.random;
  p.puffs.push({
    kind: 'dust',
    x: x + r.range(-8, 8),
    y: y + r.range(-8, 8),
    vx: vx * 0.1 + r.range(-15, 15),
    vy: vy * 0.1 + r.range(-15, 15),
    size: r.range(5, 10),
    life: 1,
    decay: r.range(0.8, 1.4),
  });
}

export function stepParticles(p, dt) {
  for (const s of p.skids) s.life -= dt * 0.08;
  while (p.skids.length > 0 && p.skids[0].life <= 0) p.skids.shift();
  for (let i = p.puffs.length - 1; i >= 0; i -= 1) {
    const q = p.puffs[i];
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vx *= 1 - 1.6 * dt;
    q.vy *= 1 - 1.6 * dt;
    q.life -= q.decay * dt;
    if (q.life <= 0) p.puffs.splice(i, 1);
  }
}
