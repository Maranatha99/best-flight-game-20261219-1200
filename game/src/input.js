// Keyboard + mouse control intents. Held keys give bank/pitch/throttle
// axes; mouse position (once moved) steers gently toward the cursor,
// wheel trims throttle, click releases the drop. Discrete actions are
// queued as events for main.js to route by screen.

export function createInput(canvas) {
  const keys = new Set();
  const events = [];
  const mouse = { x: 0.5, y: 0.5, active: false, down: false };

  const GAME_KEYS = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
  ]);

  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) {
      keys.add(e.code);
      events.push({ type: 'key', code: e.code });
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = (e.clientY - rect.top) / rect.height;
    mouse.active = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    mouse.down = true;
    const rect = canvas.getBoundingClientRect();
    events.push({
      type: 'click',
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    });
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    events.push({ type: 'wheel', delta: e.deltaY < 0 ? 0.09 : -0.09 });
  }, { passive: false });

  // Continuous axes for the flight model. Arrows or A/D bank, arrows
  // pitch (Up climbs — arcade style), W/S throttle, Shift/Ctrl trim.
  function axes() {
    let bank = 0, pitch = 0, throttleDelta = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) bank -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) bank += 1;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) throttleDelta += 1;
    if (keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight')) throttleDelta -= 1;
    // Mouse steering adds a gentle pull toward the cursor, dead-zoned.
    let mouseBank = 0, mousePitch = 0;
    if (mouse.active && bank === 0 && pitch === 0) {
      const dx = mouse.x - 0.5, dy = 0.5 - mouse.y;
      if (Math.abs(dx) > 0.07) mouseBank = Math.max(-0.75, Math.min(0.75, dx * 1.7));
      if (Math.abs(dy) > 0.07) mousePitch = Math.max(-0.7, Math.min(0.7, dy * 1.5));
    }
    return { bank, pitch, throttleDelta, mouseBank, mousePitch };
  }

  return { axes, events, mouse, keys };
}
