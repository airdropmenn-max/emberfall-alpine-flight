// main.js — Emberfall Alpine entry point. Wires the flight model, missions,
// input, procedural audio and the render modules into one requestAnimation-
// frame loop, and owns the transient juice: contrail history, ring bursts,
// touchdown dust and camera shake. The game itself lives in the modules.

import { newFlight, stepFlight, clamp } from './flight-model.js';
import { newSortie, stepMissions, dropCargo, currentTarget } from './missions.js';
import { makeCamera, drawWorld } from './alpine-world.js';
import { drawChaseAircraft, drawCockpit, drawAircraftShadow } from './aircraft-render.js';
import { drawHud } from './cockpit-hud.js';
import { createInput } from './input-controls.js';
import { createAudioEngine } from './audio-engine.js';
import { applyScene } from './screenshot-staging.js';
import { terrainHeight } from './world-data.js';

const canvas = document.getElementById('flight');
const ctx = canvas.getContext('2d');
const WIDTH = 1280, HEIGHT = 800;

function fitCanvasToWindow() {
  const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  canvas.style.width = `${Math.floor(WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(HEIGHT * scale)}px`;
}
window.addEventListener('resize', fitCanvasToWindow);
fitCanvasToWindow();

const audio = createAudioEngine();
let pilotTouchedControls = false;
const input = createInput(canvas, () => {
  pilotTouchedControls = true;
  audio.ensureStarted();
});

let flight = newFlight();
let sortie = newSortie();
let mode = 'chase';
let paused = false;
let help = false;
let muted = false;
let trail = [];
let particles = [];
let shake = 0;
let stallBeepAt = 0;
let wasOnGround = false;
let wasCrashed = false;

// Optional ?scene=cover|cargo|landing|cockpit stages a real gameplay state
// for screenshots; ordinary play simply omits the parameter.
const scene = new URLSearchParams(window.location.search).get('scene');
let stagedHold = null;
{
  const staged = applyScene(scene, flight, sortie);
  mode = staged.mode;
  trail = staged.trail;
  stagedHold = staged.hold ?? null;
}

function restartSortie() {
  flight = newFlight();
  sortie = newSortie();
  trail = [];
  particles = [];
  paused = false;
  wasOnGround = false;
  wasCrashed = false;
  sortie.message = 'Evening sortie: rings, cargo, then home to runway 36';
  sortie.messageUntil = flight.time + 4;
}

function burst(x, y, z, count, color, speed = 26, life = 1.1, gravity = -6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 0.9 - 0.2;
    particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * (0.3 + Math.random()),
      vy: up * speed, vz: Math.sin(a) * speed * (0.3 + Math.random()),
      life: life * (0.6 + Math.random() * 0.7), age: 0, color, gravity,
      size: 1.6 + Math.random() * 2.6,
    });
  }
}

function handleActions() {
  for (const action of input.drainActions()) {
    if (action === 'gear' && !flight.onGround) {
      flight.gearDown = !flight.gearDown;
      audio.switchClick();
      sortie.message = flight.gearDown ? 'Gear down — three greens' : 'Gear up';
      sortie.messageUntil = flight.time + 2;
    } else if (action === 'flaps') {
      flight.flaps = (flight.flaps + 1) % 3;
      audio.switchClick();
      sortie.message = flight.flaps === 0 ? 'Flaps up' : flight.flaps === 1 ? 'Flaps half' : 'Flaps full';
      sortie.messageUntil = flight.time + 2;
    } else if (action === 'camera') {
      mode = mode === 'chase' ? 'cockpit' : 'chase';
      audio.switchClick();
    } else if (action === 'pause') {
      paused = !paused;
    } else if (action === 'help') {
      help = !help;
    } else if (action === 'restart') {
      restartSortie();
    } else if (action === 'cargo') {
      if (dropCargo(sortie, flight)) audio.cargoRelease();
    } else if (action === 'throttle-up') {
      flight.throttle = clamp(flight.throttle + 0.06, 0, 1);
    } else if (action === 'throttle-down') {
      flight.throttle = clamp(flight.throttle - 0.06, 0, 1);
    } else if (action === 'mute') {
      muted = !muted;
    }
  }
}

function handleMissionEvents() {
  for (const event of sortie.events) {
    if (event === 'ring') {
      audio.ringChime();
      burst(flight.x, flight.y, flight.z, 42, '255,196,110', 30, 1.2, -3);
    } else if (event === 'stage') {
      audio.stageFanfare();
    } else if (event === 'cargo-hit') {
      audio.cargoLanded(true);
      if (sortie.crate) burst(sortie.crate.x, sortie.crate.y + 4, sortie.crate.z, 36, '140,255,170', 20, 1.3, -8);
    } else if (event === 'cargo-miss') {
      audio.cargoLanded(false);
      if (sortie.crate) burst(sortie.crate.x, sortie.crate.y + 3, sortie.crate.z, 24, '210,190,160', 16, 1.1, -9);
    }
  }
  sortie.events.length = 0;
}

function update(dt) {
  handleActions();
  if (paused || help) return;
  const controls = input.readControls(performance.now() / 1000);
  flight.braking = controls.braking;
  // A staged scene flies its pose on autopilot hold until the pilot first
  // touches the controls, exactly as a trimmed aircraft would.
  if (stagedHold && !pilotTouchedControls) {
    controls.rollIn = clamp(stagedHold.bank / 1.05, -1, 1);
    controls.pitchIn = clamp((stagedHold.pitch - flight.pitch) * 2.2, -1, 1);
    controls.throttleDelta = 0;
  }
  stepFlight(flight, controls, dt);
  stepMissions(sortie, flight, dt);
  handleMissionEvents();

  // Touchdown and crash feedback: dust, thud and a camera jolt.
  if (flight.onGround && !wasOnGround && flight.touchdown) {
    audio.touchdownThud(flight.touchdown.sink);
    shake = Math.min(1, 0.25 + flight.touchdown.sink * 0.14);
    burst(flight.x, terrainHeight(flight.x, flight.z) + 2, flight.z,
      30, '226,206,175', 18, 1.4, -10);
  }
  if (flight.crashed && !wasCrashed) {
    audio.crash();
    shake = 1.4;
    burst(flight.x, flight.y + 3, flight.z, 70, '255,150,90', 34, 1.8, -12);
    sortie.message = 'Down in the valley — press R to fly again';
    sortie.messageUntil = flight.time + 6;
  }
  wasOnGround = flight.onGround;
  wasCrashed = flight.crashed;

  if (flight.stall && flight.time > stallBeepAt) {
    audio.stallBeep();
    stallBeepAt = flight.time + 0.85;
  }
  if (!muted) audio.update(flight);

  // Contrail history, sampled by distance so it hugs the flight path.
  const last = trail[trail.length - 1];
  if (!flight.onGround && flight.speed > 34
      && (!last || Math.hypot(flight.x - last.x, flight.z - last.z) > 13)) {
    trail.push({
      x: flight.x, y: flight.y - 0.6, z: flight.z,
      rx: Math.cos(flight.heading), rz: -Math.sin(flight.heading),
    });
    if (trail.length > 52) trail.shift();
  }
  if (flight.onGround && trail.length) trail.shift();

  for (const p of particles) {
    p.age += dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  particles = particles.filter((p) => p.age < p.life);
  shake = Math.max(0, shake - dt * 2.4);
}

function drawParticles(cam) {
  for (const p of particles) {
    const projected = cam.project(p.x, p.y, p.z);
    if (!projected) continue;
    const fade = 1 - p.age / p.life;
    ctx.fillStyle = `rgba(${p.color},${fade * 0.85})`;
    ctx.beginPath();
    ctx.arc(projected.x, projected.y, Math.max(1.2, projected.scale * p.size), 0, Math.PI * 2);
    ctx.fill();
  }
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = clamp((now - lastTimestamp) / 1000, 0.001, 0.05);
  lastTimestamp = now;
  update(dt);

  const cam = makeCamera(flight, mode, WIDTH, HEIGHT);
  ctx.save();
  if (shake > 0.01 || flight.buffet > 0.05) {
    const amp = shake * 7 + flight.buffet * 2.4;
    ctx.translate((Math.random() * 2 - 1) * amp, (Math.random() * 2 - 1) * amp);
  }
  drawWorld(ctx, cam, flight, sortie, flight.time, mode === 'chase' ? trail : []);
  if (mode === 'chase') {
    drawAircraftShadow(ctx, cam, flight);
    drawParticles(cam);
    drawChaseAircraft(ctx, WIDTH, HEIGHT, flight, flight.time);
  } else {
    drawParticles(cam);
    drawCockpit(ctx, WIDTH, HEIGHT, flight, flight.time);
  }
  ctx.restore();

  drawHud(ctx, WIDTH, HEIGHT, {
    flight, sortie, cam, mode, paused, help,
    time: flight.time, target: currentTarget(sortie, flight),
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
