// Keyboard and mouse, read as one input. Arrows or WASD drive; Space fires the boost;
// Enter or a click confirms on menus. The mouse position is kept for clickable buttons.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_BOOST = 4;
export const ACTION_BACK = 8;

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: -1,
    mouseY: -1,
    mouseClicked: false,
    actions: 0,
  };

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    if (e.key === 'Enter' || e.key === ' ') input.actions |= ACTION_CONFIRM;
    if (e.key === 'Escape' || e.key.toLowerCase() === 'p') input.actions |= ACTION_PAUSE;
    if (e.key === ' ') input.actions |= ACTION_BOOST;
    if (e.key === 'Backspace') input.actions |= ACTION_BACK;
  }
  function onKeyUp(e) {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    input.mouseY = ((e.clientY - r.top) / r.height) * 720;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    input.mouseClicked = true;
    input.actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return input;
}

/** Steering, throttle and brake from the keys, in [-1, 1] / 0..1. */
export function driveInput(input) {
  const k = input.keys;
  const left = k.has('ArrowLeft') || k.has('a');
  const right = k.has('ArrowRight') || k.has('d');
  const up = k.has('ArrowUp') || k.has('w');
  const down = k.has('ArrowDown') || k.has('s');
  return {
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
  };
}

/** Actions raised since the last call, then cleared. */
export function takeActions(input) {
  const a = input.actions;
  input.actions = 0;
  input.mouseClicked = false;
  return a;
}

/** True when the mouse is inside a rectangle of the 1280x720 logical view. */
export function mouseIn(input, x, y, w, h) {
  return input.mouseX >= x && input.mouseX <= x + w && input.mouseY >= y && input.mouseY <= y + h;
}
