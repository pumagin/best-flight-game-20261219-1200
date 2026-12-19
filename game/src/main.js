// Emberwing Courier — boot, screens and the frame loop. The simulation lives
// in world.js, the picture in render.js, the instruments in hud.js; this file
// only decides which screen is up and feeds the stick to the aeroplane.

import { MISSIONS } from './config.js';
import { createWorld, stepWorld, dropParcel, EVENT } from './world.js';
import { renderScene } from './render.js';
import { drawHud, drawTitle, drawEndScreen, drawPause } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const audio = createAudio();

let width = 1280;
let height = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

let screen = 'title';            // title | play | paused | end
let selected = 0;
let camera = 'chase';            // chase | cockpit
let state = createWorld(0);
let endDelay = 0;
const best = [0, 0, 0];
try {
  const saved = JSON.parse(window.localStorage.getItem('emberwing-best') || '[]');
  if (Array.isArray(saved)) saved.forEach((v, i) => { if (typeof v === 'number') best[i] = v; });
} catch { /* private mode: best scores simply do not persist */ }

if (shotName) {
  const staged = stageShot(shotName);
  state = staged.state;
  screen = staged.screen;
  camera = staged.camera;
  selected = staged.selected;
}

function announce(text) {
  status.textContent = text;
}

function startSortie(index) {
  selected = Math.max(0, Math.min(MISSIONS.length - 1, index));
  state = createWorld(selected);
  screen = 'play';
  camera = 'chase';
  endDelay = 0;
  audio.unlock();
  audio.click();
  announce(`${MISSIONS[selected].name}. ${MISSIONS[selected].brief}`);
}

function toTitle() {
  state = createWorld(selected);
  state.plane.throttle = 0.32;
  screen = 'title';
  announce('Emberwing Courier title screen. Choose a sortie with 1, 2 or 3, press Enter to fly.');
}

function recordBest() {
  if (state.score > (best[state.missionIndex] || 0)) {
    best[state.missionIndex] = state.score;
    try {
      window.localStorage.setItem('emberwing-best', JSON.stringify(best));
    } catch { /* ignore */ }
  }
}

function handlePress(code) {
  audio.unlock();
  if (screen === 'title') {
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      selected = Number(code.slice(-1)) - 1;
      state = createWorld(selected);
      state.plane.throttle = 0.32;
      audio.click();
    } else if (code === 'Enter' || code === 'Space') {
      startSortie(selected);
    }
    return;
  }
  if (screen === 'end') {
    if (code === 'KeyT') toTitle();
    else if (code === 'KeyR') startSortie(state.missionIndex);
    else if (code === 'Enter') {
      const next = state.outcome === 'win'
        ? Math.min(MISSIONS.length - 1, state.missionIndex + 1)
        : state.missionIndex;
      startSortie(next);
    }
    return;
  }
  // Flying (or paused).
  if (code === 'KeyP' || code === 'Escape') {
    screen = screen === 'paused' ? 'play' : 'paused';
    audio.click();
    return;
  }
  if (screen === 'paused') {
    if (code === 'KeyR') startSortie(state.missionIndex);
    else if (code === 'KeyT') toTitle();
    return;
  }
  const p = state.plane;
  switch (code) {
    case 'Space': {
      const events = dropParcel(state);
      if (events & EVENT.PARCEL_AWAY) audio.drop();
      break;
    }
    case 'KeyF':
      p.flaps = !p.flaps;
      state.message = p.flaps ? 'Flaps down — slower stall, more drag' : 'Flaps up';
      state.messageTime = 2.2;
      audio.click();
      break;
    case 'KeyG':
      if (!p.onGround) {
        p.gearDown = !p.gearDown;
        state.message = p.gearDown ? 'Gear down and locked' : 'Gear up — she slips along faster';
        state.messageTime = 2.2;
        audio.click();
      }
      break;
    case 'KeyC':
      camera = camera === 'chase' ? 'cockpit' : 'chase';
      state.message = camera === 'cockpit' ? 'Cockpit view' : 'Chase view';
      state.messageTime = 1.8;
      audio.click();
      break;
    case 'KeyM': {
      const muted = audio.toggleMute();
      state.message = muted ? 'Sound off' : 'Sound on';
      state.messageTime = 1.8;
      break;
    }
    case 'KeyR':
      startSortie(state.missionIndex);
      break;
    case 'KeyT':
      toTitle();
      break;
    default:
      break;
  }
}

const input = createInput(canvas, handlePress);
canvas.addEventListener('pointerdown', () => audio.unlock());

// Losing the window mid-flight should never cost a hull: pause instead.
window.addEventListener('blur', () => {
  if (screen === 'play' && !shotName) screen = 'paused';
});

// A gamepad, when one is plugged in, flies the same stick: left stick banks
// and pitches, triggers work the throttle, A drops the parcel.
let padDropWasDown = false;
function readStick() {
  const stick = { ...input.read() };
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = pads && [...pads].find((entry) => entry && entry.connected);
  if (!pad) return stick;
  const dead = (value) => (Math.abs(value) < 0.14 ? 0 : value);
  stick.bank = Math.max(-1, Math.min(1, stick.bank + dead(pad.axes[0] || 0)));
  stick.pitch = Math.max(-1, Math.min(1, stick.pitch - dead(pad.axes[1] || 0)));
  const throttleUp = pad.buttons[7]?.value || 0;
  const throttleDown = pad.buttons[6]?.value || 0;
  if (throttleUp > 0.15) stick.throttleDelta = 1;
  else if (throttleDown > 0.15) stick.throttleDelta = -1;
  if (pad.buttons[4]?.pressed) stick.brake = true;
  const dropDown = Boolean(pad.buttons[0]?.pressed);
  if (dropDown && !padDropWasDown && screen === 'play') {
    const events = dropParcel(state);
    if (events & EVENT.PARCEL_AWAY) audio.drop();
  }
  padDropWasDown = dropDown;
  return stick;
}

function reactToEvents(events) {
  if (events & EVENT.RING) audio.ring();
  if (events & EVENT.PICKUP) audio.pickup();
  if (events & EVENT.DROP_SCORED) audio.fanfare();
  if (events & EVENT.DROP_MISSED) audio.thud();
  if (events & EVENT.HIT) audio.thud();
  if (events & EVENT.TOUCHDOWN) audio.thud();
  if (events & EVENT.CRASH) audio.crash();
  if (events & EVENT.WIN) audio.fanfare();
  if (events & EVENT.STALL) audio.warning(state.time);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  if (!shotName && screen === 'play') {
    // Two half-steps keep the ground-contact maths honest at low frame rates.
    let events = 0;
    const stick = readStick();
    events |= stepWorld(state, stick, dt / 2);
    events |= stepWorld(state, stick, dt / 2);
    reactToEvents(events);
    if (state.plane.fuel < 16 && !state.plane.onGround) audio.warning(state.time);
    if (state.outcome) {
      endDelay += dt;
      if (endDelay > 1.15) {
        recordBest();
        screen = 'end';
        announce(state.outcome === 'win'
          ? `Mail delivered. Final score ${state.score}.`
          : `${state.outcomeDetail} Final score ${state.score}.`);
      }
    }
  } else if (!shotName && screen === 'title') {
    // Idle prop and drifting balloons behind the menu.
    state.time += dt;
    state.plane.propAngle += dt * 14;
  }

  renderScene(ctx, width, height, state, camera);
  if (screen === 'title') {
    drawTitle(ctx, width, height, state, selected, best);
  } else {
    drawHud(ctx, width, height, state);
    if (screen === 'paused') drawPause(ctx, width, height);
    if (screen === 'end') drawEndScreen(ctx, width, height, state, best[state.missionIndex]);
  }
  audio.update(state.plane.throttle, state.plane.speed, screen === 'play');
}

announce('Emberwing Courier. Choose a sortie with 1, 2 or 3, press Enter to fly.');
requestAnimationFrame(frame);
