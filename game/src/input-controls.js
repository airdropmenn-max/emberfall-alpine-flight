// input-controls.js — keyboard and mouse steering. Held keys and the mouse
// position blend into one {pitchIn, rollIn, throttleDelta} control set each
// frame; one-shot actions (gear, flaps, camera, pause, help, restart, cargo)
// are queued as named events for main.js to apply.

export function createInput(canvas, onFirstGesture) {
  const held = new Set();
  const queue = [];
  const mouse = { x: 0, y: 0, active: false, lastMove: -9 };
  let gestured = false;

  function gesture() {
    if (!gestured) { gestured = true; onFirstGesture(); }
  }

  const ACTION_KEYS = {
    KeyG: 'gear', KeyF: 'flaps', KeyC: 'camera', KeyP: 'pause',
    KeyH: 'help', KeyR: 'restart', Space: 'cargo', KeyM: 'mute',
  };

  window.addEventListener('keydown', (e) => {
    gesture();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!e.repeat && ACTION_KEYS[e.code]) queue.push(ACTION_KEYS[e.code]);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
    mouse.lastMove = performance.now() / 1000;
  });
  canvas.addEventListener('pointerdown', () => { gesture(); });
  canvas.addEventListener('pointerleave', () => { mouse.active = false; });

  // Mouse wheel trims throttle in fine steps — handy on final approach.
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); gesture();
    queue.push(e.deltaY < 0 ? 'throttle-up' : 'throttle-down');
  }, { passive: false });

  function readControls(nowSeconds) {
    let pitchIn = 0, rollIn = 0, throttleDelta = 0;
    if (held.has('ArrowUp')) pitchIn += 1;
    if (held.has('ArrowDown')) pitchIn -= 1;
    if (held.has('ArrowLeft') || held.has('KeyA')) rollIn -= 1;
    if (held.has('ArrowRight') || held.has('KeyD')) rollIn += 1;
    if (held.has('KeyW')) throttleDelta += 0.55;
    if (held.has('KeyS')) throttleDelta -= 0.55;

    // Mouse steering only while the mouse has moved recently, so a parked
    // cursor never fights the keyboard. Dead zone keeps the centre calm.
    const mouseFresh = mouse.active && nowSeconds - mouse.lastMove < 4;
    if (mouseFresh && pitchIn === 0 && rollIn === 0) {
      const dead = 0.09;
      if (Math.abs(mouse.x) > dead) rollIn = clampUnit((mouse.x - Math.sign(mouse.x) * dead) * 1.7);
      if (Math.abs(mouse.y) > dead) pitchIn = clampUnit((-mouse.y + Math.sign(mouse.y) * dead) * 1.5);
    }
    return {
      pitchIn, rollIn, throttleDelta,
      braking: held.has('KeyB'),
      mouseSteering: mouseFresh,
    };
  }

  function drainActions() {
    const out = queue.slice();
    queue.length = 0;
    return out;
  }

  return { readControls, drainActions, held };
}

function clampUnit(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }
