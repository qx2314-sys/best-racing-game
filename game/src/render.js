// Everything the eye sees: the night city and circuit (painted once to an offscreen layer),
// the cars with their own silhouettes, the skid marks and smoke, and the HUD — lap counter,
// speed, position, boost meter, minimap and countdown lights — drawn on top.

import { CARS, FIELD, KMH_PER_PX, LAPS, PALETTE, ROAD_HALF, TRACKS, VIEW, FONT } from './config.js';
import { createRandom } from './random.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const MINIMAP = { x: 24, y: 556, w: 210, h: 140 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Paint the world once: dark ground, neon city blocks kept clear of the road, the asphalt
 * with its edge glow, dashed centre line, red-white curbs on the corners and the chequered
 * start line. Returns the layer canvas; each frame only the visible window is copied out.
 */
export function buildTrackLayer(track, seed) {
  const layer = document.createElement('canvas');
  layer.width = FIELD.width;
  layer.height = FIELD.height;
  const ctx = layer.getContext('2d');
  const random = createRandom(seed);
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // City blocks: a jittered grid, kept away from the road.
  for (let gx = 0; gx < 16; gx += 1) {
    for (let gy = 0; gy < 10; gy += 1) {
      const bx = 90 + gx * 150 + random.range(-24, 24);
      const by = 90 + gy * 150 + random.range(-24, 24);
      const bw = random.range(70, 120);
      const bh = random.range(60, 110);
      let nearRoad = false;
      for (let i = 0; i < track.count; i += 8) {
        const s = track.samples[i];
        if (Math.abs(s.x - (bx + bw / 2)) < bw / 2 + ROAD_HALF + 26 && Math.abs(s.y - (by + bh / 2)) < bh / 2 + ROAD_HALF + 26) {
          nearRoad = true;
          break;
        }
      }
      if (nearRoad) continue;
      ctx.fillStyle = PALETTE.block;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = PALETTE.blockEdge;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      // Lit windows, a few per building.
      ctx.fillStyle = random.pick(['#ffd166', '#4cc9f0', '#ff4d6d', '#38f2c8']);
      ctx.globalAlpha = 0.5;
      for (let w = 0; w < 5; w += 1) {
        ctx.fillRect(bx + 8 + random.range(0, bw - 18), by + 8 + random.range(0, bh - 18), 5, 7);
      }
      ctx.globalAlpha = 1;
    }
  }

  // Asphalt: one thick stroke along the centreline, then a darker inner stroke for depth.
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.count; i += 1) ctx.lineTo(track.samples[i].x, track.samples[i].y);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = ROAD_HALF * 2 + 14;
  ctx.stroke();
  path();
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  // Centre dashes.
  path();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.5)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Neon edge lines, left and right of the road.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= track.count; i += 1) {
      const s = track.samples[i % track.count];
      const nx = Math.cos(s.angle + Math.PI / 2) * side * (ROAD_HALF - 4);
      const ny = Math.sin(s.angle + Math.PI / 2) * side * (ROAD_HALF - 4);
      if (i === 0) ctx.moveTo(s.x + nx, s.y + ny);
      else ctx.lineTo(s.x + nx, s.y + ny);
    }
    ctx.strokeStyle = side < 0 ? 'rgba(76, 201, 240, 0.55)' : 'rgba(255, 77, 109, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Red-white curbs on the corners: short dashes along both edges where the road turns.
  for (let i = 0; i < track.count; i += 6) {
    const s = track.samples[i];
    if (Math.abs(s.curve) < 0.12) continue;
    const side = s.curve > 0 ? 1 : -1;
    const nx = Math.cos(s.angle + Math.PI / 2) * side * ROAD_HALF;
    const ny = Math.sin(s.angle + Math.PI / 2) * side * ROAD_HALF;
    ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? PALETTE.curbA : PALETTE.curbB;
    ctx.save();
    ctx.translate(s.x + nx, s.y + ny);
    ctx.rotate(s.angle);
    ctx.fillRect(-8, -9, 16, 18);
    ctx.restore();
  }

  // The chequered start/finish line across the road at sample 0.
  const s0 = track.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  for (let r = -2; r < 2; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f9fa' : '#11141b';
      ctx.fillRect(r * 9, -ROAD_HALF + c * (ROAD_HALF * 2 / 8), 9, ROAD_HALF * 2 / 8);
    }
  }
  ctx.restore();
  return layer;
}

/** Draw one car: a body shaped by its class, cabin, spoiler, headlights and brake lights. */
export function drawCar(ctx, car, ghost = false) {
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  if (ghost) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Boost flame.
  if (car.boosting > 0) {
    ctx.fillStyle = 'rgba(56, 242, 200, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2, -7);
    ctx.lineTo(-CAR_LENGTH / 2 - 18 - Math.random() * 10, 0);
    ctx.lineTo(-CAR_LENGTH / 2, 7);
    ctx.closePath();
    ctx.fill();
  }
  // Body, by silhouette.
  ctx.fillStyle = ghost ? '#e8ecf5' : def.body;
  if (def.shape === 'wedge') {
    ctx.beginPath();
    ctx.moveTo(CAR_LENGTH / 2, 0);
    ctx.lineTo(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 3);
    ctx.lineTo(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 3);
    ctx.lineTo(CAR_LENGTH / 2 - 12, CAR_WIDTH / 2);
    ctx.closePath();
    ctx.fill();
  } else if (def.shape === 'box') {
    roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 4);
    ctx.fill();
    ctx.fillStyle = ghost ? '#c9cedd' : def.trim;
    roundRect(ctx, -CAR_LENGTH / 2 + 6, -CAR_WIDTH / 2 + 4, CAR_LENGTH - 22, CAR_WIDTH - 8, 3);
    ctx.fill();
  } else {
    roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 9);
    ctx.fill();
    ctx.fillStyle = ghost ? '#c9cedd' : def.trim;
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2 + 8, -CAR_WIDTH / 2 + 3);
    ctx.lineTo(CAR_LENGTH / 2 - 10, -CAR_WIDTH / 2 + 3);
    ctx.lineTo(CAR_LENGTH / 2 - 4, CAR_WIDTH / 2 - 3);
    ctx.lineTo(-CAR_LENGTH / 2 + 8, CAR_WIDTH / 2 - 3);
    ctx.closePath();
    ctx.fill();
  }
  // Cabin glass.
  ctx.fillStyle = ghost ? 'rgba(255,255,255,0.5)' : 'rgba(10, 14, 30, 0.85)';
  roundRect(ctx, -4, -CAR_WIDTH / 2 + 5, 18, CAR_WIDTH - 10, 4);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = ghost ? '#c9cedd' : def.trim;
  ctx.fillRect(-CAR_LENGTH / 2 + 1, -CAR_WIDTH / 2 - 2, 4, CAR_WIDTH + 4);
  // Headlights.
  ctx.fillStyle = '#fff8d6';
  ctx.fillRect(CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 + 3, 3, 5);
  ctx.fillRect(CAR_LENGTH / 2 - 3, CAR_WIDTH / 2 - 8, 3, 5);
  // Brake lights.
  if (car.brake > 0) {
    ctx.fillStyle = '#ff1f3d';
    ctx.fillRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 3, 3, 5);
    ctx.fillRect(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 8, 3, 5);
  }
  ctx.restore();
}

function fmtTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let layer = null;
  let layerTrack = null;

  function fitCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  function camera(player) {
    const lookX = player.velX * 0.22;
    const lookY = player.velY * 0.22;
    let cx = player.x + lookX - VIEW.width / 2;
    let cy = player.y + lookY - VIEW.height / 2;
    cx = Math.max(0, Math.min(FIELD.width - VIEW.width, cx));
    cy = Math.max(0, Math.min(FIELD.height - VIEW.height, cy));
    return { x: cx, y: cy };
  }

  function drawWorld(state, screen) {
    const track = state.track;
    if (layerTrack !== track) {
      layer = buildTrackLayer(track, state.seed + track.def.points.length);
      layerTrack = track;
    }
    const cam = camera(state.player);
    ctx.save();
    // Speed lines at the screen edges when the player is flat out.
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.drawImage(layer, cam.x, cam.y, VIEW.width, VIEW.height, 0, 0, VIEW.width, VIEW.height);
    // Everything below is world space: shift the canvas by the camera so world
    // coordinates land where the cropped layer shows them.
    ctx.translate(-cam.x, -cam.y);
    // Skid marks.
    ctx.strokeStyle = PALETTE.skid;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const s of state.particles.skids) {
      ctx.globalAlpha = Math.max(0, s.life) * 0.8;
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(s.angle) * 7, s.y - Math.sin(s.angle) * 7);
      ctx.lineTo(s.x + Math.cos(s.angle) * 7, s.y + Math.sin(s.angle) * 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Particles.
    for (const q of state.particles.puffs) {
      if (q.kind === 'spark') {
        ctx.fillStyle = PALETTE.spark;
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
      } else {
        ctx.fillStyle = q.kind === 'dust' ? 'rgba(160, 140, 110, 0.35)' : PALETTE.smoke;
        ctx.globalAlpha = Math.max(0, q.life) * 0.7;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size * (1.6 - q.life * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // The ghost of the best lap, then the rivals, then the player on top.
    if (state.ghostPose) drawCar(ctx, { ...state.ghostPose, def: state.player.def, brake: 0, boosting: 0 }, true);
    for (const rival of state.rivals) drawCar(ctx, rival);
    drawCar(ctx, state.player);
    ctx.restore();

    // Vignette + speed lines when flat out.
    const speed = Math.abs(state.player.speed);
    if (speed > 340 && screen === SCREEN_RACE) {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      const n = Math.floor((speed - 340) / 20);
      for (let i = 0; i < n; i += 1) {
        const edge = (i * 97) % 4;
        const along = ((i * 173) % 700) + 10;
        ctx.beginPath();
        if (edge === 0) { ctx.moveTo(along, 0); ctx.lineTo(along + 30, 60); }
        else if (edge === 1) { ctx.moveTo(VIEW.width - along, 0); ctx.lineTo(VIEW.width - along - 30, 60); }
        else if (edge === 2) { ctx.moveTo(along, VIEW.height); ctx.lineTo(along + 30, VIEW.height - 60); }
        else { ctx.moveTo(VIEW.width - along, VIEW.height); ctx.lineTo(VIEW.width - along - 30, VIEW.height - 60); }
        ctx.stroke();
      }
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function drawHud(state) {
    const p = state.player;
    const pos = state.positions.indexOf(p) + 1;
    const total = state.positions.length;
    ctx.textBaseline = 'alphabetic';
    // Lap counter, top left.
    panel(20, 16, 250, 64);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('LAP', 36, 38);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`${Math.min(p.lap, LAPS)} / ${LAPS}`, 84, 48);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(fmtTime(state.raceTime), 180, 38);
    if (p.lap > LAPS) {
      ctx.fillStyle = PALETTE.boost;
      ctx.font = `800 15px ${FONT}`;
      ctx.fillText('FINISHED', 180, 60);
    } else if (p.lap === LAPS) {
      ctx.fillStyle = '#ffd166';
      ctx.font = `800 15px ${FONT}`;
      ctx.fillText('FINAL LAP', 180, 60);
    }
    // Position, top right.
    panel(VIEW.width - 270, 16, 250, 64);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('POSITION', VIEW.width - 254, 38);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`P${pos}/${total}`, VIEW.width - 150, 48);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(`BEST ${fmtTime(p.bestLap || state.bestLap)}`, VIEW.width - 254, 66);
    // Speed + boost, bottom right.
    panel(VIEW.width - 270, VIEW.height - 110, 250, 94);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 40px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(Math.abs(p.speed) * KMH_PER_PX)}`, VIEW.width - 96, VIEW.height - 64);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('km/h', VIEW.width - 88, VIEW.height - 64);
    // Boost bar.
    ctx.fillStyle = PALETTE.boostEmpty;
    roundRect(ctx, VIEW.width - 254, VIEW.height - 30, 218, 10, 5);
    ctx.fill();
    ctx.fillStyle = p.boosting > 0 ? '#ffffff' : PALETTE.boost;
    if (p.boost > 0.01 || p.boosting > 0) {
      roundRect(ctx, VIEW.width - 254, VIEW.height - 30, 218 * (p.boosting > 0 ? 1 : p.boost), 10, 5);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText(p.boosting > 0 ? 'BOOST!' : 'BOOST — DRIFT TO CHARGE · SPACE TO FIRE', VIEW.width - 254, VIEW.height - 40);
    // Minimap, bottom left.
    panel(MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h);
    const sx = MINIMAP.w / FIELD.width;
    const sy = MINIMAP.h / FIELD.height;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= state.track.count; i += 1) {
      const s = state.track.samples[i % state.track.count];
      const px = MINIMAP.x + s.x * sx;
      const py = MINIMAP.y + s.y * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    for (const car of state.positions) {
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.def.body;
      ctx.beginPath();
      ctx.arc(MINIMAP.x + car.x * sx, MINIMAP.y + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(MINIMAP.x + car.x * sx, MINIMAP.y + car.y * sy, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Centre flash messages.
    if (state.flash && state.flashUntil > performance.now()) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 34px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(state.flash, VIEW.width / 2, 150);
      ctx.textAlign = 'left';
    }
  }

  function drawCountdown(state) {
    drawWorld(state, SCREEN_COUNTDOWN);
    const lights = state.countdownLights;
    ctx.fillStyle = 'rgba(5, 7, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(state.track.def.name, VIEW.width / 2, 130);
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`${LAPS} LAPS · ${state.positions.length} CARS · DRIFT TO CHARGE BOOST`, VIEW.width / 2, 164);
    for (let i = 0; i < 3; i += 1) {
      const x = VIEW.width / 2 - 90 + i * 90;
      const y = 300;
      ctx.beginPath();
      ctx.arc(x, y, 34, 0, Math.PI * 2);
      ctx.fillStyle = '#1c2138';
      ctx.fill();
      ctx.strokeStyle = '#3a415c';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (i < lights) {
        ctx.beginPath();
        ctx.arc(x, y, 28, 0, Math.PI * 2);
        ctx.fillStyle = '#ff2e4d';
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 46, 77, 0.35)';
        ctx.beginPath();
        ctx.arc(x, y, 40, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (lights >= 3) {
      ctx.fillStyle = '#38f2c8';
      ctx.font = `800 64px ${FONT}`;
      ctx.fillText('GO!', VIEW.width / 2, 450);
    }
    ctx.textAlign = 'left';
  }

  function drawMenu(state, input) {
    // The world behind the menu, dimmed, with the cars parked on the grid.
    drawWorld(state, SCREEN_MENU);
    ctx.fillStyle = 'rgba(5, 7, 18, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 72px ${FONT}`;
    ctx.fillText('GHOSTLINE GP', VIEW.width / 2, 120);
    ctx.font = `600 19px ${FONT}`;
    ctx.fillStyle = '#38f2c8';
    ctx.fillText('RACE YOUR RIVALS. CHASE YOUR OWN GHOST. DRIFT TO BOOST.', VIEW.width / 2, 156);
    // Car cards.
    const cardW = 300;
    const cardH = 190;
    const gap = 30;
    const totalW = cardW * 3 + gap * 2;
    const x0 = (VIEW.width - totalW) / 2;
    const y0 = 210;
    state.menuCarRects = [];
    CARS.forEach((car, i) => {
      const x = x0 + i * (cardW + gap);
      const selected = state.carIndex === i;
      ctx.fillStyle = selected ? 'rgba(56, 242, 200, 0.14)' : PALETTE.panel;
      ctx.strokeStyle = selected ? '#38f2c8' : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 3 : 1;
      roundRect(ctx, x, y0, cardW, cardH, 12);
      ctx.fill();
      ctx.stroke();
      // A big top-down car drawing.
      ctx.save();
      ctx.translate(x + cardW / 2, y0 + 78);
      ctx.scale(2.4, 2.4);
      ctx.rotate(0);
      drawCar(ctx, { def: car, x: 0, y: 0, angle: 0, brake: 0, boosting: 0 });
      ctx.restore();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 26px ${FONT}`;
      ctx.fillText(car.name, x + cardW / 2, y0 + 138);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText(car.tag, x + cardW / 2, y0 + 162);
      ctx.fillText(car.blurb, x + cardW / 2, y0 + 182);
      state.menuCarRects.push({ x, y: y0, w: cardW, h: cardH, index: i });
    });
    // Track cards.
    const tY = y0 + cardH + 26;
    state.menuTrackRects = [];
    TRACKS.forEach((t, i) => {
      const w = 300;
      const x = (VIEW.width - (w * 2 + gap)) / 2 + i * (w + gap);
      const selected = state.trackIndex === i;
      ctx.fillStyle = selected ? 'rgba(255, 209, 102, 0.12)' : PALETTE.panel;
      ctx.strokeStyle = selected ? '#ffd166' : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 3 : 1;
      roundRect(ctx, x, tY, w, 58, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 19px ${FONT}`;
      ctx.fillText(t.name, x + w / 2, tY + 25);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(t.tag, x + w / 2, tY + 45);
      state.menuTrackRects.push({ x, y: tY, w, h: 58, index: i });
    });
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText('ENTER or CLICK anywhere to race — click a card to pick it', VIEW.width / 2, tY + 108);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('Arrows / WASD drive · Space boosts · P pauses · ← → switch car · ↑ ↓ switch track', VIEW.width / 2, tY + 136);
    if (state.bestLap) {
      ctx.fillStyle = '#ffd166';
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(`Your best lap on this circuit: ${fmtTime(state.bestLap)} — beat it and race your ghost`, VIEW.width / 2, tY + 164);
    }
    ctx.textAlign = 'left';
    void input;
  }

  function drawResults(state) {
    drawWorld(state, SCREEN_RESULTS);
    ctx.fillStyle = 'rgba(5, 7, 18, 0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 52px ${FONT}`;
    const playerPos = state.results.findIndex((r) => r.isPlayer) + 1;
    ctx.fillText(playerPos === 1 ? 'YOU WIN!' : `P${playerPos} — RACE OVER`, VIEW.width / 2, 110);
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`${state.track.def.name} · ${LAPS} laps · best lap ${fmtTime(state.player.bestLap || state.bestLap)}`, VIEW.width / 2, 144);
    // Results table.
    const tableW = 640;
    const x0 = (VIEW.width - tableW) / 2;
    const y0 = 190;
    const rowH = 52;
    panel(x0, y0, tableW, rowH * state.results.length + 46);
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('POS', x0 + 24, y0 + 30);
    ctx.fillText('DRIVER', x0 + 110, y0 + 30);
    ctx.fillText('TOTAL', x0 + 330, y0 + 30);
    ctx.fillText('BEST LAP', x0 + 470, y0 + 30);
    state.results.forEach((r, i) => {
      const y = y0 + 46 + i * rowH;
      if (r.isPlayer) {
        ctx.fillStyle = 'rgba(56, 242, 200, 0.10)';
        ctx.fillRect(x0 + 8, y - 6, tableW - 16, rowH - 8);
      }
      ctx.fillStyle = r.isPlayer ? '#38f2c8' : PALETTE.text;
      ctx.font = `800 22px ${FONT}`;
      ctx.fillText(`P${i + 1}`, x0 + 24, y + 26);
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(x0 + 92, y + 18, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 19px ${FONT}`;
      ctx.fillText(r.name, x0 + 110, y + 26);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 16px ${FONT}`;
      ctx.fillText(fmtTime(r.totalTime), x0 + 330, y + 26);
      ctx.fillText(fmtTime(r.bestLap), x0 + 470, y + 26);
    });
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('R — race again    ·    M — change car / track', VIEW.width / 2, y0 + rowH * state.results.length + 96);
    ctx.textAlign = 'left';
  }

  function drawPaused(state) {
    drawWorld(state, SCREEN_RACE);
    drawHud(state);
    ctx.fillStyle = 'rgba(5, 7, 18, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 56px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, 340);
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or Esc to resume · R to restart the race', VIEW.width / 2, 380);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, input) {
    if (screen === SCREEN_MENU) drawMenu(state, input);
    else if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_RACE) {
      drawWorld(state, SCREEN_RACE);
      drawHud(state);
    } else if (screen === SCREEN_PAUSED) drawPaused(state);
    else if (screen === SCREEN_RESULTS) drawResults(state);
  }

  return { draw, fitCanvas };
}
