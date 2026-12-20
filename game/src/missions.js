// missions.js — the three-part sortie: thread the ring course north, drop a
// supply crate onto the meadow zone, then bring the aeroplane home to a
// graded landing on runway 36. Owns mission state, the falling crate, the
// score ledger and the final grade; drawing lives in the render modules.

import { RINGS, CARGO_ZONE, terrainHeight } from './world-data.js';

export const MISSION_DEFS = [
  { id: 'rings', title: 'MISSION 1 · RING RUN', goal: 'Thread all 5 amber rings up the valley' },
  { id: 'cargo', title: 'MISSION 2 · CARGO DROP', goal: 'Space: drop crate into the lit meadow zone' },
  { id: 'landing', title: 'MISSION 3 · HOME TO RUNWAY 36', goal: 'Gear G, flaps F, land on the centreline' },
];

export function newSortie() {
  return {
    stage: 0,                 // index into MISSION_DEFS, 3 = sortie complete
    ringIndex: 0,
    ringsHit: 0,
    crate: null,              // {x,y,z,vx,vy,vz,landed,score} once dropped
    cargoScore: 0,
    landingScore: 0,
    ringScore: 0,
    message: '', messageUntil: 0,
    events: [],               // sound/particle cues consumed by main.js
  };
}

export function currentTarget(sortie, flight) {
  if (sortie.stage === 0) {
    const r = RINGS[sortie.ringIndex];
    return r ? { x: r.x, y: r.y, z: r.z, label: `RING ${sortie.ringIndex + 1}/5` } : null;
  }
  if (sortie.stage === 1) {
    return { x: CARGO_ZONE.x, y: terrainHeight(CARGO_ZONE.x, CARGO_ZONE.z) + 4, z: CARGO_ZONE.z, label: 'DROP ZONE' };
  }
  if (sortie.stage === 2) {
    return { x: -210, y: 30, z: -280, label: 'RUNWAY 36' };
  }
  return null;
}

function say(sortie, flight, text, seconds = 3.2) {
  sortie.message = text;
  sortie.messageUntil = flight.time + seconds;
}

// Advance missions one frame. Returns nothing; cues land in sortie.events
// as strings ('ring', 'cargo-drop', 'cargo-hit', 'stage', 'touchdown').
export function stepMissions(sortie, flight, dt) {
  if (sortie.stage === 0) {
    const ring = RINGS[sortie.ringIndex];
    if (ring) {
      const d = Math.hypot(flight.x - ring.x, flight.y - ring.y, flight.z - ring.z);
      if (d < ring.r) {
        sortie.ringsHit += 1;
        sortie.ringIndex += 1;
        const centreBonus = Math.round(400 * (1 - d / ring.r));
        sortie.ringScore += 600 + centreBonus;
        sortie.events.push('ring');
        if (sortie.ringIndex >= RINGS.length) {
          sortie.stage = 1;
          say(sortie, flight, 'Ring run complete — cargo aboard, head for the lit meadow');
          sortie.events.push('stage');
        } else {
          say(sortie, flight, `Ring ${sortie.ringsHit} threaded  +${600 + centreBonus}`);
        }
      } else if (flight.z > ring.z + 420 && sortie.ringIndex < RINGS.length) {
        // Flew past a gate: it stays live behind you; the arrow points back.
        say(sortie, flight, 'Gate missed — turn back for the amber ring', 2.2);
      }
    }
  }

  if (sortie.crate && !sortie.crate.landed) stepCrate(sortie, flight, dt);

  if (sortie.stage === 2 && flight.touchdown && flight.onGround) {
    sortie.landingScore = flight.touchdown.score;
    if (flight.speed < 14 || flight.finished) {
      sortie.stage = 3;
      sortie.events.push('stage');
    }
  }
}

export function dropCargo(sortie, flight) {
  if (sortie.stage !== 1 || sortie.crate) return false;
  const fwdX = Math.sin(flight.heading), fwdZ = Math.cos(flight.heading);
  sortie.crate = {
    x: flight.x, y: flight.y - 3, z: flight.z,
    vx: fwdX * flight.speed * 0.92, vy: flight.verticalSpeed - 1, vz: fwdZ * flight.speed * 0.92,
    landed: false, chute: 0, score: 0, missDistance: 0,
  };
  sortie.events.push('cargo-drop');
  say(sortie, flight, 'Crate away — watch it drift to the meadow');
  return true;
}

function stepCrate(sortie, flight, dt) {
  const c = sortie.crate;
  c.chute = Math.min(1, c.chute + dt * 0.8);          // parachute blooms open
  const drag = 0.25 + c.chute * 1.5;
  c.vx -= c.vx * drag * dt * 0.55;
  c.vz -= c.vz * drag * dt * 0.55;
  c.vy = Math.max(c.vy - 9.81 * dt, -(16 - c.chute * 10.5));  // settles ~5.5 m/s
  c.x += (c.vx + 2.2) * dt;                            // light valley breeze east
  c.y += c.vy * dt;
  c.z += c.vz * dt;
  const groundY = terrainHeight(c.x, c.z);
  if (c.y <= groundY + 2) {
    c.y = groundY + 2;
    c.landed = true;
    c.missDistance = Math.hypot(c.x - CARGO_ZONE.x, c.z - CARGO_ZONE.z);
    const inside = c.missDistance <= CARGO_ZONE.radius;
    c.score = inside
      ? Math.round(900 + 1100 * (1 - c.missDistance / CARGO_ZONE.radius))
      : Math.max(0, Math.round(500 - (c.missDistance - CARGO_ZONE.radius) * 2.4));
    sortie.cargoScore = c.score;
    sortie.events.push(inside ? 'cargo-hit' : 'cargo-miss');
    say(sortie, flight, inside
      ? `Crate in the zone, ${Math.round(c.missDistance)} m from centre  +${c.score}`
      : `Crate down ${Math.round(c.missDistance)} m out  +${c.score} — now bring her home`, 4);
    sortie.stage = 2;
    sortie.events.push('stage');
  }
}

export function scoreLedger(sortie, flight) {
  const fuelBonus = Math.round(flight.fuel * 6);
  const damagePenalty = Math.round(flight.damage * 14);
  const total = Math.max(0,
    sortie.ringScore + sortie.cargoScore + sortie.landingScore + fuelBonus - damagePenalty);
  return {
    rings: sortie.ringScore, cargo: sortie.cargoScore, landing: sortie.landingScore,
    fuelBonus, damagePenalty, total,
  };
}

export function finalGrade(total, crashed) {
  if (crashed) return { letter: 'D', word: 'Wrecked in the valley' };
  if (total >= 7800) return { letter: 'S', word: 'Valley legend' };
  if (total >= 6400) return { letter: 'A', word: 'Emberfall ace' };
  if (total >= 4800) return { letter: 'B', word: 'Steady valley pilot' };
  if (total >= 3000) return { letter: 'C', word: 'Brought her home' };
  return { letter: 'D', word: 'A rough evening' };
}
