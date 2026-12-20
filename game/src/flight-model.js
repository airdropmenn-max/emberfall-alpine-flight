// flight-model.js — the aeroplane's physics and state: throttle, pitch and
// bank, stall, fuel burn, terrain collision, ground roll and the landing
// grade. Pure simulation: no drawing, no input devices, no audio.

import { terrainHeight, RUNWAY } from './world-data.js';

export const KNOTS = 1.94384;   // m/s -> knots
export const FEET = 3.28084;    // m -> feet

export function newFlight() {
  return {
    // Position in metres (x east, y up, z north), already airborne over the
    // south valley so the first frame is gameplay, never a title screen.
    x: -40, y: 285, z: -640,
    heading: 0.06,          // radians, 0 = north, clockwise seen from above
    pitch: 0.02,            // radians, positive = nose up
    bank: 0,                // radians, positive = right wing down
    speed: 64,              // m/s
    throttle: 0.74,
    verticalSpeed: 0,
    fuel: 100,              // percent
    damage: 0,              // percent; 100 = wrecked
    gearDown: false, flaps: 0, braking: false,
    onGround: false, crashed: false, finished: false,
    stall: false, buffet: 0, propAngle: 0,
    time: 0, distanceFlown: 0,
    touchdown: null,        // filled by gradeTouchdown on first ground contact
  };
}

export function headingDeg(f) {
  return ((f.heading * 180 / Math.PI) % 360 + 360) % 360;
}
export function forwardVector(f) {
  return { x: Math.sin(f.heading), z: Math.cos(f.heading) };
}
export function stallSpeed(f) {
  return 30 - f.flaps * 5 + Math.abs(f.bank) * 4;   // flaps help, bank hurts
}

// controls: { pitchIn, rollIn } in -1..1, throttleDelta per second.
export function stepFlight(f, controls, dt) {
  if (f.crashed || f.finished) { f.propAngle += dt * (f.crashed ? 2 : 9); return; }
  f.time += dt;
  f.throttle = clamp(f.throttle + controls.throttleDelta * dt, 0, 1);
  f.propAngle += dt * (6 + f.throttle * 55);

  // Attitude: controls move pitch/bank targets; the airframe chases them
  // with authority that fades at low speed, which is what makes the stall
  // feel like the controls going soft rather than a scripted punishment.
  const authority = clamp(f.speed / 46, 0.25, 1);
  const targetBank = controls.rollIn * 1.05;
  f.bank += (targetBank - f.bank) * Math.min(1, dt * 2.6 * authority);
  f.pitch = clamp(f.pitch + controls.pitchIn * dt * 0.62 * authority, -0.62, 0.55);

  f.stall = !f.onGround && f.speed < stallSpeed(f);
  if (f.stall) {
    f.pitch = Math.max(-0.5, f.pitch - dt * 0.55);   // nose drops on its own
    f.buffet = Math.min(1, f.buffet + dt * 3);
  } else {
    f.buffet = Math.max(0, f.buffet - dt * 2.2);
  }

  // Energy: thrust against drag, gravity trading speed for height.
  const drag = 0.00042 * f.speed * f.speed
    + (f.gearDown ? 1.5 : 0) + f.flaps * 1.7 + (f.braking && !f.onGround ? 1.1 : 0)
    + Math.abs(f.bank) * 0.9;
  const thrust = f.fuel > 0 ? f.throttle * 11.5 : 0;
  f.speed = Math.max(0, f.speed + (thrust - drag - Math.sin(f.pitch) * 9.81) * dt);
  if (f.fuel > 0) f.fuel = Math.max(0, f.fuel - dt * (0.14 + f.throttle * 0.62));

  // Coordinated turn: bank is what turns the aeroplane, tighter when slow.
  if (!f.onGround && f.speed > 8) {
    f.heading += (9.81 * Math.tan(f.bank) / Math.max(24, f.speed)) * dt;
  }
  const fwd = forwardVector(f);
  const climb = Math.sin(f.pitch) * f.speed - (f.stall ? 7.5 : 0);
  f.verticalSpeed += (climb - f.verticalSpeed) * Math.min(1, dt * 2.4);
  f.x += fwd.x * Math.cos(f.pitch) * f.speed * dt;
  f.z += fwd.z * Math.cos(f.pitch) * f.speed * dt;
  f.y += f.verticalSpeed * dt;
  f.distanceFlown += f.speed * dt;
  f.y = Math.min(f.y, 2400);

  // Soft valley walls: nudge a wandering pilot back toward the bowl rather
  // than letting the world end at an invisible edge.
  if (Math.abs(f.x) > 3300) f.heading -= Math.sign(f.x) * dt * 0.25;
  if (Math.abs(f.z) > 5600) f.heading += dt * 0.4;

  const groundY = terrainHeight(f.x, f.z);
  if (f.y <= groundY + 2.2) touchGround(f, groundY, dt);
  else f.onGround = false;
}

function touchGround(f, groundY, dt) {
  const onRunway = Math.abs(f.x - RUNWAY.x) < RUNWAY.width / 2 + 6
    && Math.abs(f.z - RUNWAY.z) < RUNWAY.length / 2;
  const sink = -f.verticalSpeed;
  if (!f.onGround) {
    // First contact decides the landing grade (or the crash).
    f.touchdown = gradeTouchdown(f, onRunway, sink);
    if (!onRunway && (sink > 6.5 || Math.abs(f.bank) > 0.5)) {
      f.damage = Math.min(100, f.damage + 34 + sink * 4);
    } else if (sink > 4.2) {
      f.damage = Math.min(100, f.damage + (sink - 4.2) * 7);
    }
    if (!f.gearDown && f.speed > 20) f.damage = Math.min(100, f.damage + 26);
    if (f.damage >= 100) { f.crashed = true; }
  }
  f.onGround = true;
  f.y = groundY + 2.2;
  f.verticalSpeed = 0;
  f.pitch += (0 - f.pitch) * Math.min(1, dt * 5);
  f.bank += (0 - f.bank) * Math.min(1, dt * 5);
  const rollingDrag = onRunway ? 0.55 : 2.6;
  f.speed = Math.max(0, f.speed - (rollingDrag + (f.braking ? 6.5 : 0)) * dt
    - f.throttle * -2.2 * dt);
  if (f.speed < 1.2 && f.throttle < 0.25) f.finished = true;
  // Rolling off the runway edge at speed is rough on the airframe.
  if (!onRunway && f.speed > 34) f.damage = Math.min(100, f.damage + dt * 9);
  if (f.damage >= 100) f.crashed = true;
}

// Grade the touchdown the moment the wheels meet the valley: sink rate,
// centreline discipline, speed and where along the strip it happens.
export function gradeTouchdown(f, onRunway, sink) {
  const centreOffset = Math.abs(f.x - RUNWAY.x);
  const along = f.z - (RUNWAY.z - RUNWAY.length / 2);   // metres past threshold
  let score = 0;
  const notes = [];
  if (onRunway) {
    score += 900;
    score += Math.max(0, 500 - sink * 130);
    if (sink < 1.2) notes.push('butter-smooth sink rate');
    else if (sink > 3.4) notes.push('firm arrival');
    score += Math.max(0, 450 - centreOffset * 22);
    if (centreOffset < 5) notes.push('on the centreline');
    const ideal = 190;
    score += Math.max(0, 400 - Math.abs(along - ideal) * 1.15);
    if (Math.abs(along - ideal) < 90) notes.push('in the touchdown zone');
    const kt = f.speed * KNOTS;
    score += Math.max(0, 250 - Math.abs(kt - 96) * 5);
    if (!f.gearDown) { score -= 500; notes.push('gear was up!'); }
    if (f.flaps === 0) notes.push('no flaps — fast approach');
  } else {
    notes.push('off-runway arrival in the meadow');
    score += Math.max(0, 260 - sink * 45);
  }
  return { onRunway, sink, centreOffset, along, score: Math.max(0, Math.round(score)), notes };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
