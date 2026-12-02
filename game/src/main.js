// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: menu, countdown, race, paused and results.
//
// ?seed=N fixes the rival wobble and the city. ?shot=menu|grid|race|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, finishRace, loadTrack, startRace, stepCountdown, stepRace } from './game.js';
import { ACTION_BOOST, ACTION_CONFIRM, ACTION_PAUSE, createInput, driveInput, mouseIn, takeActions } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_MENU, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS } from './render.js';
import { countdownBeeps, createAudio, finishBeeps, unlockAudio, updateAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(createRandom(Date.now() % 4294967296).next() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createGame(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_MENU;
  let accumulator = 0;
  let last = performance.now();
  let prevKeys = new Set();
  let goFlashedAt = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  /** Fresh key presses this frame (edges, not holds) for menu navigation. */
  function freshPresses() {
    const fresh = new Set();
    for (const k of input.keys) if (!prevKeys.has(k)) fresh.add(k);
    prevKeys = new Set(input.keys);
    return fresh;
  }

  function beginRace() {
    startRace(state);
    countdownBeeps(audio);
    screen = SCREEN_COUNTDOWN;
    announce(`Racing ${state.track.def.name}. ${3} laps.`);
  }

  function showResults() {
    finishRace(state);
    finishBeeps(audio);
    screen = SCREEN_RESULTS;
    const pos = state.results.findIndex((r) => r.isPlayer) + 1;
    announce(`Race over. You finished P${pos}.`);
  }

  function backToMenu() {
    loadTrack(state, state.trackIndex);
    screen = SCREEN_MENU;
    announce('Ghostline GP. Pick a car and a track.');
  }

  function handleActions(actions, clicked) {
    const fresh = freshPresses();
    if (actions & (ACTION_CONFIRM | ACTION_BOOST | ACTION_PAUSE)) unlockAudio(audio);

    if (screen === SCREEN_MENU) {
      if (fresh.has('ArrowLeft') || fresh.has('a')) {
        state.carIndex = (state.carIndex + 2) % 3;
        loadTrack(state, state.trackIndex);
      }
      if (fresh.has('ArrowRight') || fresh.has('d')) {
        state.carIndex = (state.carIndex + 1) % 3;
        loadTrack(state, state.trackIndex);
      }
      if (fresh.has('ArrowUp') || fresh.has('w')) {
        loadTrack(state, (state.trackIndex + 1) % 2);
      }
      if (fresh.has('ArrowDown') || fresh.has('s')) {
        loadTrack(state, (state.trackIndex + 1) % 2);
      }
      if (clicked) {
        // A click on a card picks it — and only picks it. A click anywhere else
        // (or Enter/Space) starts the race; the same click never does both.
        let hitCard = false;
        for (const r of state.menuCarRects) {
          if (mouseIn(input, r.x, r.y, r.w, r.h)) {
            state.carIndex = r.index;
            loadTrack(state, state.trackIndex);
            hitCard = true;
          }
        }
        for (const r of state.menuTrackRects) {
          if (mouseIn(input, r.x, r.y, r.w, r.h)) {
            loadTrack(state, r.index);
            hitCard = true;
          }
        }
        if ((actions & ACTION_CONFIRM) && !hitCard) beginRace();
      } else if (actions & ACTION_CONFIRM) {
        beginRace();
      }
    } else if (screen === SCREEN_RACE) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
      if (fresh.has('r')) beginRace();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
      if (fresh.has('r')) beginRace();
    } else if (screen === SCREEN_RESULTS) {
      if (fresh.has('r')) beginRace();
      if (fresh.has('m')) backToMenu();
    }
  }

  function step(dt, actions) {
    if (screen === SCREEN_COUNTDOWN) {
      const event = stepCountdown(state, dt);
      if (event === 'go') {
        screen = SCREEN_RACE;
        state.flash = 'GO!';
        state.flashUntil = performance.now() + 1200;
        goFlashedAt = performance.now();
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_RACE) return;
    const drive = driveInput(input);
    const finished = stepRace(state, drive, Boolean(actions & ACTION_BOOST), dt, state.raceTime);
    updateAudio(audio, state.player.speed, state.player.drift, state.player.boosting);
    if (finished) showResults();
    void goFlashedAt;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const clicked = input.mouseClicked;
    const actions = takeActions(input);
    handleActions(actions, clicked);
    while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
      step(STEP, actions);
      accumulator -= STEP;
      if (screen !== SCREEN_COUNTDOWN && screen !== SCREEN_RACE) {
        accumulator = 0;
        break;
      }
    }
    if (screen !== SCREEN_COUNTDOWN && screen !== SCREEN_RACE) accumulator = 0;
    renderer.draw(state, screen, input);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ghostline GP. Pick a car and a track, then press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
