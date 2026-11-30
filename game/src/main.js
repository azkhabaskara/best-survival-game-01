// Lanternfall — boot, game loop, screens, and ?shot= screenshot mode.
// The loop runs a fixed 1/60s simulation; rendering is decoupled from it.
import { VIEW_W, VIEW_H } from './config.js';
import { createWorld, step, craft } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot, SHOT_NAMES } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const input = createInput(canvas);
const renderer = createRenderer(canvas);
const audio = createAudio();

window.__shotReady = false;
// Debug handle for automated play-tests (read-only state inspection).
window.__lanternfall = {
  get world() {
    return world;
  },
  input,
  renderer,
};

let world = createWorld(seed);
let shotMode = false;

if (shotName && SHOT_NAMES.includes(shotName)) {
  shotMode = true;
  world.screen = 'play';
  stageShot(world, input, renderer, shotName);
} else {
  world.screen = 'title';
}

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let paints = 0;
let birdT = 5;

function mouseWorld() {
  const cam = renderer.camera;
  return {
    x: cam.x - VIEW_W / 2 + input.mouse.x,
    y: cam.y - VIEW_H / 2 + input.mouse.y,
  };
}

function playEventSounds() {
  for (const ev of world.events) {
    if (ev.type === 'pickup') audio.pickup();
    else if (ev.type === 'chop') audio.chop();
    else if (ev.type === 'swing') audio.swing();
    else if (ev.type === 'hit') audio.hit();
    else if (ev.type === 'hurt') audio.hurt();
    else if (ev.type === 'craft') audio.craft();
    else if (ev.type === 'cook') audio.cook();
    else if (ev.type === 'eat') audio.eat();
    else if (ev.type === 'kill') audio.kill();
    else if (ev.type === 'night') audio.nightDrone();
    else if (ev.type === 'day') audio.stopDrone();
    else if (ev.type === 'wallHit') audio.chop();
    else if (ev.type === 'boarCharge') audio.hit();
  }
  world.events.length = 0;
}

function handleClicks() {
  if (!input.mouse.clicked) return;
  const mx = input.mouse.x;
  const my = input.mouse.y;
  if (world.craftOpen) {
    for (const r of renderer.hit.recipes) {
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
        craft(world, r.recipe);
        input.mouse.clicked = false;
        return;
      }
    }
  }
  for (const s of renderer.hit.slots) {
    if (mx >= s.x && mx <= s.x + s.w && my >= s.y && my <= s.y + s.h) {
      world.selected = s.slot;
      input.mouse.clicked = false;
      return;
    }
  }
}

function frame(now) {
  const dtMs = now - last;
  last = now;

  if (shotMode) {
    // Staged state only: render it twice, then signal readiness.
    renderer.render(world, input, mouseWorld());
    paints += 1;
    if (paints >= 2) window.__shotReady = true;
    requestAnimationFrame(frame);
    return;
  }

  // Edge-triggered toggles (edgePressed is true only on the press frame,
  // so quick taps can never be missed between frames).
  if (input.edgePressed('KeyC') && world.screen === 'play') {
    world.craftOpen = !world.craftOpen;
    audio.unlock();
  }
  if (input.edgePressed('KeyP') || input.edgePressed('Escape')) {
    if (world.screen === 'play') world.screen = 'paused';
    else if (world.screen === 'paused') world.screen = 'play';
  }
  if (input.edgePressed('Space') || input.edgePressed('Enter')) {
    audio.unlock();
    if (world.screen === 'title') {
      world.screen = 'play';
    } else if (world.screen === 'over') {
      world = createWorld((Date.now() % 100000) + 1);
      world.screen = 'play';
    }
  }

  handleClicks();

  // Fixed-step simulation; drop long stalls (tab switches) instead of
  // spiralling to catch up.
  let dt = dtMs / 1000;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 5) {
    if (world.screen === 'play') {
      step(world, STEP, input, mouseWorld());
      playEventSounds();
    } else {
      input.endFrame();
    }
    acc -= STEP;
    n += 1;
  }
  if (n === 5) acc = 0;

  // Ambient birdsong on bright days.
  birdT -= dt;
  if (birdT <= 0) {
    birdT = 6 + Math.random() * 8;
    if (world.screen === 'play' && world.time < 135) audio.bird();
  }

  renderer.render(world, input, mouseWorld());
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.screen === 'play' && !shotMode) {
    world.screen = 'paused';
  }
});

requestAnimationFrame(frame);
