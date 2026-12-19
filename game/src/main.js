// Boot + main loop + screen routing for TIRTA.
// Canvas is a fixed 1280×720 logical stage, letterboxed to the window.

import { VIEW } from './config.js';
import { createInput } from './input.js';
import { render, UI } from './render.js';
import { shotState } from './shots.js';
import {
  chooseUpgrade, newGame, releaseDrop, restart, say, startMission, update,
} from './state.js';
import {
  alarm, chime, dropSound, engineSound, ensureAudio, quietEngine,
  splashSound, thudSound, toggleMute,
} from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let state = shot ? shotState(shot) : newGame(1);
const input = createInput(canvas);

function announce(text) {
  if (status) status.textContent = text;
}

const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function startFlying() {
  ensureAudio();
  if (state.screen === 'title' || state.screen === 'help') {
    const difficultyIndex = state.difficultyIndex;
    state = newGame(difficultyIndex);
    state.screen = 'fly';
    startMission(state, 0);
    say(state, 'Skim Danau Tirta ahead to fill the tank, then drop on the gold ring.', 6);
    announce('Mission 1. Skim the lake to scoop water, drop on the fire front.');
    chime([523, 659, 784]);
  }
}

let lastHits = 0, lastHull = 100, alarmCooldown = 0;

function handleEvent(ev) {
  if (ev.type === 'wheel') {
    if (state.screen === 'fly') state.plane.throttle = Math.max(0, Math.min(1, state.plane.throttle + ev.delta));
    return;
  }
  if (ev.type === 'click') {
    ensureAudio();
    const x = ev.x * VIEW.w, y = ev.y * VIEW.h;
    if (state.screen === 'title') {
      const di = UI.difficulty.findIndex((r) => inRect(x, y, r));
      if (di >= 0) {
        state = newGame(di);
        state.screen = 'title';
        return;
      }
      if (inRect(x, y, UI.start)) startFlying();
      return;
    }
    if (state.screen === 'upgrade') {
      const ui = UI.upgrade.findIndex((r) => inRect(x, y, r));
      if (ui >= 0) { chooseUpgrade(state, ui); chime([659, 880]); }
      return;
    }
    if (state.screen === 'pause') {
      if (inRect(x, y, UI.resume)) state.screen = 'fly';
      else if (inRect(x, y, UI.restart)) restart(state);
      return;
    }
    if (state.screen === 'win' || state.screen === 'lose') {
      if (inRect(x, y, UI.restart)) restart(state);
      return;
    }
    if (state.screen === 'fly' && releaseDrop(state)) dropSound();
    return;
  }
  if (ev.type !== 'key') return;
  ensureAudio();
  const code = ev.code;
  if (code === 'KeyM') {
    say(state, toggleMute() ? 'Sound muted.' : 'Sound on.', 1.6);
    return;
  }
  switch (state.screen) {
    case 'title':
      if (code === 'Enter' || code === 'Space') startFlying();
      else if (code === 'KeyH') state.screen = 'help';
      else if (['Digit1', 'Digit2', 'Digit3'].includes(code)) {
        state = newGame(Number(code.slice(-1)) - 1);
        state.screen = 'title';
      }
      break;
    case 'help':
      if (code === 'KeyH' || code === 'Enter' || code === 'Escape') state.screen = 'title';
      break;
    case 'fly':
      if (code === 'Space' && releaseDrop(state)) dropSound();
      else if (code === 'KeyP' || code === 'Escape') { state.screen = 'pause'; quietEngine(); }
      else if (code === 'KeyH') state.screen = 'help';
      else if (code === 'KeyR') restart(state);
      break;
    case 'pause':
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter') state.screen = 'fly';
      else if (code === 'KeyR') restart(state);
      break;
    case 'upgrade':
      if (['Digit1', 'Digit2', 'Digit3'].includes(code)) {
        chooseUpgrade(state, Number(code.slice(-1)) - 1);
        chime([659, 880]);
      }
      break;
    case 'win':
    case 'lose':
      if (code === 'KeyR' || code === 'Enter' || code === 'Space') restart(state);
      break;
    default:
      break;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  while (input.events.length) handleEvent(input.events.shift());

  if (shot) {
    // Screenshot scenes hold their pose; only ambient time advances a
    // hair so flames and glints render alive in the captured frame.
    state.t += dt * 0.25;
  } else {
    update(state, dt, input.axes());
    if (state.screen === 'fly') {
      engineSound(state.plane.throttle, state.plane.knots, state.plane.scooping);
      if (state.hits > lastHits) { splashSound(); chime([784, 988]); }
      if (state.plane.hull < lastHull - 3) thudSound();
      alarmCooldown -= dt;
      const critical = state.fires.some((f) => !f.out && f.intensity > 86);
      if ((critical || state.plane.fuel < 12) && alarmCooldown <= 0) {
        alarm();
        alarmCooldown = 1.4;
      }
    } else if (state.screen === 'win' || state.screen === 'lose') {
      quietEngine();
    }
    lastHits = state.hits;
    lastHull = state.plane.hull;
  }

  render(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce('TIRTA — Water-Bomber of the Volcano Lakes. Press Enter to take off.');
