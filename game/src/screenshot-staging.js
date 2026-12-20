// screenshot-staging.js — reproducible scenes reached through the game's own
// ?scene= query parameter, so the maker's screenshots are honest renders of
// real gameplay states (the same states a pilot reaches by flying), never
// edited images. Scenes: cover, cargo, landing, cockpit. No parameter (or
// ?scene=play) starts the ordinary sortie.

import { terrainHeight } from './world-data.js';

// Lay a contrail history behind the aircraft along its recent path so a
// staged frame shows the wake a real flight would have left.
function seedTrail(flight, bend = 0) {
  const trail = [];
  const fwdX = Math.sin(flight.heading), fwdZ = Math.cos(flight.heading);
  const rightX = Math.cos(flight.heading), rightZ = -Math.sin(flight.heading);
  for (let i = 46; i >= 0; i--) {
    const back = i * 13;
    const curve = Math.sin(i / 46 * Math.PI) * bend;
    trail.push({
      x: flight.x - fwdX * back + rightX * curve,
      y: flight.y - i * 0.55 + Math.sin(i * 0.4) * 1.6,
      z: flight.z - fwdZ * back + rightZ * curve,
      rx: rightX, rz: rightZ,
    });
  }
  return trail;
}

export function applyScene(scene, flight, sortie) {
  switch (scene) {
    case 'cover': {
      // Banking through the valley mouth: ring 1 ahead, runway and hangar
      // below-left, the lit village and river to the right, snowcaps beyond.
      Object.assign(flight, {
        x: 92, y: 306, z: -230, heading: -0.19, pitch: 0.02, bank: -0.38,
        speed: 66, throttle: 0.78, fuel: 93, gearDown: false, flaps: 0,
      });
      sortie.ringScore = 0;
      sortie.message = 'Ring 1 ahead — bank through the amber gate';
      sortie.messageUntil = 999;
      return { mode: 'chase', trail: seedTrail(flight, 60), hold: { bank: -0.38, pitch: 0.02 } };
    }
    case 'cargo': {
      // Crate under a bloomed parachute, drifting for the lit meadow zone
      // while the aircraft banks away above the second village.
      Object.assign(flight, {
        x: 52, y: 322, z: 1600, heading: 0.12, pitch: 0.01, bank: 0.32,
        speed: 52, throttle: 0.58, fuel: 71, gearDown: false, flaps: 1,
      });
      sortie.stage = 1;
      sortie.ringIndex = 5; sortie.ringsHit = 5; sortie.ringScore = 4210;
      sortie.crate = {
        x: 286, y: terrainHeight(286, 1960) + 238, z: 1960,
        vx: 4, vy: -5.5, vz: 16, landed: false, chute: 1, score: 0, missDistance: 0,
      };
      sortie.message = 'Crate away — watch it drift to the meadow';
      sortie.messageUntil = 999;
      return { mode: 'chase', trail: seedTrail(flight, -44), hold: { bank: 0.32, pitch: 0.01 } };
    }
    case 'landing': {
      // Final approach to runway 36: gear down, full flaps, PAPI lit, the
      // village sliding past the right wing in the last light.
      Object.assign(flight, {
        x: -148, y: 108, z: -640, heading: -0.06, pitch: -0.04, bank: -0.08,
        speed: 47, throttle: 0.42, fuel: 58, gearDown: true, flaps: 2,
      });
      sortie.stage = 2;
      sortie.ringIndex = 5; sortie.ringsHit = 5;
      sortie.ringScore = 4210; sortie.cargoScore = 1680;
      sortie.crate = {
        x: 318, y: terrainHeight(318, 2142) + 2, z: 2142,
        vx: 0, vy: 0, vz: 0, landed: true, chute: 1, score: 1680, missDistance: 14,
      };
      sortie.message = 'Final, runway 36 — gear down, full flap, 91 knots';
      sortie.messageUntil = 999;
      return { mode: 'chase', trail: seedTrail(flight, 18), hold: { bank: -0.10, pitch: -0.04 } };
    }
    case 'cockpit': {
      // Pilot's eye over the river bend: gauges lit, village and ring ahead
      // through the windscreen, snow ridge filling the horizon.
      Object.assign(flight, {
        x: 165, y: 300, z: 1010, heading: 0.03, pitch: 0.01, bank: -0.12,
        speed: 61, throttle: 0.72, fuel: 84, gearDown: false, flaps: 0,
      });
      sortie.ringIndex = 1; sortie.ringsHit = 1; sortie.ringScore = 940;
      sortie.message = 'Ring 2 over the village — instruments lit, valley ahead';
      sortie.messageUntil = 999;
      return { mode: 'cockpit', trail: seedTrail(flight, 30), hold: { bank: -0.12, pitch: 0.01 } };
    }
    default:
      return { mode: 'chase', trail: [] };
  }
}
