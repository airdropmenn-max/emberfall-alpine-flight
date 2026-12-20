// cockpit-hud.js — the heads-up display and overlays. Chase view gets the
// full instrument strip (compass tape, big ALT / SPD / HDG readouts, system
// bars); cockpit view deliberately omits those duplicates because the panel
// gauges already show them, keeping only mission, score and warnings.
// Also owns the target direction arrow, help, pause and final-grade panels.

import { KNOTS, FEET, headingDeg, clamp } from './flight-model.js';
import { MISSION_DEFS, scoreLedger, finalGrade } from './missions.js';

const PANEL = 'rgba(18,22,38,0.68)';
const PANEL_EDGE = 'rgba(255,180,84,0.55)';
const CREAM = '#fff3df';
const AMBER = '#ffb454';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.6; ctx.stroke();
}
function text(ctx, str, x, y, size, color = CREAM, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, width, height, state) {
  const { flight, sortie, mode, time } = state;
  drawMissionPanel(ctx, flight, sortie);
  if (mode === 'chase') {
    drawCompassTape(ctx, width, flight);
    drawFlightDataBoxes(ctx, width, flight);
    drawSystemBars(ctx, height, flight);
    drawConfigIndicators(ctx, width, height, flight);
  }
  drawTargetArrow(ctx, width, height, state);
  drawWarnings(ctx, width, height, flight, time);
  if (sortie.message && flight.time < sortie.messageUntil) {
    drawMessageBanner(ctx, width, height, sortie.message, mode);
  }
  if (mode === 'chase') {
    const hint = 'W/S throttle · arrows or mouse steer · Space cargo · G gear · F flaps · C cockpit · H help';
    ctx.font = '600 14.5px system-ui, sans-serif';
    const hw = ctx.measureText(hint).width + 34;
    panel(ctx, width / 2 - hw / 2, height - 38, hw, 28, 9);
    text(ctx, hint, width / 2, height - 18, 14.5, 'rgba(255,243,223,0.92)', 'center', 600);
  }
  if (state.paused) drawPauseOverlay(ctx, width, height);
  if (state.help) drawHelpOverlay(ctx, width, height);
  if (flight.finished || flight.crashed) drawFinalGrade(ctx, width, height, flight, sortie);
}

function drawMissionPanel(ctx, flight, sortie) {
  const w = 342, h = 104;
  panel(ctx, 18, 16, w, h);
  text(ctx, 'EMBERFALL ALPINE', 34, 42, 17, AMBER);
  const def = MISSION_DEFS[Math.min(sortie.stage, 2)];
  const title = sortie.stage >= 3 ? 'SORTIE COMPLETE' : def.title;
  text(ctx, title, 34, 68, 19, CREAM);
  const goal = sortie.stage >= 3
    ? 'Evening sortie flown — press R to fly again'
    : def.goal;
  text(ctx, goal, 34, 92, 14.5, 'rgba(255,243,223,0.85)', 'left', 600);
  // Stage pips and live score.
  for (let i = 0; i < 3; i++) {
    const done = sortie.stage > i;
    const live = sortie.stage === i;
    ctx.beginPath();
    ctx.arc(292 + i * 24, 36, 8, 0, Math.PI * 2);
    ctx.fillStyle = done ? '#5ee88a' : live ? AMBER : 'rgba(255,243,223,0.25)';
    ctx.fill();
    text(ctx, String(i + 1), 292 + i * 24, 41, 11, '#1c1a22', 'center', 800);
  }
  const ledger = scoreLedger(sortie, flight);
  text(ctx, `SCORE ${ledger.total}`, 34, 114, 15, AMBER);
  if (sortie.stage === 0) {
    text(ctx, `rings ${sortie.ringsHit}/5`, 200, 114, 15, 'rgba(255,243,223,0.9)', 'left', 600);
  }
}

function drawCompassTape(ctx, width, flight) {
  const w = 430, x = width / 2 - w / 2, y = 16, h = 46;
  panel(ctx, x, y, w, h, 10);
  const hdg = headingDeg(flight);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 8); ctx.clip();
  const pxPerDeg = 3.1;
  for (let d = -75; d <= 75; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = width / 2 + (d - (hdg % 5)) * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? CREAM : 'rgba(255,243,223,0.5)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(tx, y + h - 8);
    ctx.lineTo(tx, y + h - (major ? 20 : 14));
    ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10).padStart(2, '0');
      text(ctx, label, tx, y + 22, 16, deg % 90 === 0 ? AMBER : CREAM, 'center', 800);
    }
  }
  ctx.restore();
  // Heading bug and numeric readout.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(width / 2, y + h + 2); ctx.lineTo(width / 2 - 8, y + h - 10); ctx.lineTo(width / 2 + 8, y + h - 10);
  ctx.closePath(); ctx.fill();
  panel(ctx, width / 2 - 52, y + h + 6, 104, 34, 8);
  text(ctx, `HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, width / 2, y + h + 30, 19, CREAM, 'center', 800);
}

function drawFlightDataBoxes(ctx, width, flight) {
  const x = width - 196, y = 16;
  panel(ctx, x, y, 178, 118);
  text(ctx, 'ALT', x + 18, y + 32, 15, AMBER);
  text(ctx, `${Math.round(flight.y * FEET).toLocaleString('en-US')} ft`, x + 160, y + 36, 25, CREAM, 'right', 800);
  text(ctx, 'SPD', x + 18, y + 70, 15, AMBER);
  text(ctx, `${Math.round(flight.speed * KNOTS)} kt`, x + 160, y + 74, 25, CREAM, 'right', 800);
  const vsi = Math.round(flight.verticalSpeed * FEET * 60 / 10) * 10;
  text(ctx, 'VSI', x + 18, y + 104, 15, AMBER);
  text(ctx, `${vsi > 0 ? '+' : ''}${vsi}`, x + 160, y + 108, 20,
    vsi < -700 ? '#ff8a70' : '#8ad8ff', 'right', 800);
}

function bar(ctx, x, y, w, label, fraction, color, valueText) {
  text(ctx, label, x, y + 4, 14, AMBER);
  ctx.beginPath(); ctx.roundRect(x + 52, y - 9, w, 13, 6);
  ctx.fillStyle = 'rgba(255,243,223,0.18)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x + 52, y - 9, Math.max(6, w * clamp(fraction, 0, 1)), 13, 6);
  ctx.fillStyle = color; ctx.fill();
  text(ctx, valueText, x + 62 + w, y + 4, 14.5, CREAM, 'left', 700);
}

function drawSystemBars(ctx, height, flight) {
  const x = 18, y = height - 138;
  panel(ctx, x, y, 330, 104);
  bar(ctx, x + 16, y + 30, 150, 'THR', flight.throttle, AMBER, `${Math.round(flight.throttle * 100)}%`);
  bar(ctx, x + 16, y + 60, 150, 'FUEL', flight.fuel / 100,
    flight.fuel < 22 ? '#ff5040' : '#5ee88a', `${Math.round(flight.fuel)}%`);
  bar(ctx, x + 16, y + 90, 150, 'DMG', flight.damage / 100,
    flight.damage > 30 ? '#ff5040' : 'rgba(255,180,84,0.85)', `${Math.round(flight.damage)}%`);
}

function drawConfigIndicators(ctx, width, height, flight) {
  const items = [
    ['GEAR', flight.gearDown ? 'DOWN' : 'UP', flight.gearDown ? '#5ee88a' : 'rgba(255,243,223,0.6)'],
    ['FLAP', flight.flaps === 0 ? 'UP' : flight.flaps === 1 ? '1/2' : 'FULL', flight.flaps ? AMBER : 'rgba(255,243,223,0.6)'],
    ['BRAKE', flight.braking ? 'ON' : 'OFF', flight.braking ? '#ff8a70' : 'rgba(255,243,223,0.6)'],
  ];
  const x = width - 196, y = height - 138;
  panel(ctx, x, y, 178, 104);
  items.forEach(([label, value, color], i) => {
    text(ctx, label, x + 16, y + 32 + i * 30, 14.5, AMBER);
    text(ctx, value, x + 162, y + 32 + i * 30, 16, color, 'right', 800);
  });
}

// Arrow pinned near the flight-path marker, pointing at the live objective
// with its distance — the pilot always knows where the sortie goes next.
function drawTargetArrow(ctx, width, height, state) {
  const { flight, cam, target, mode } = state;
  if (!target || flight.finished || flight.crashed) return;
  const dist = Math.hypot(target.x - flight.x, target.y - flight.y, target.z - flight.z);
  const projected = cam.project(target.x, target.y, target.z);
  const centreY = mode === 'cockpit' ? height * 0.36 : height * 0.42;
  let angle;
  let onScreen = false;
  if (projected && projected.x > 70 && projected.x < width - 70
      && projected.y > 90 && projected.y < height - 150) {
    onScreen = true;
    angle = Math.atan2(projected.y - centreY, projected.x - width / 2);
    // Diamond marker on the objective itself.
    ctx.save();
    ctx.translate(projected.x, projected.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    const label = `${target.label} ${Math.round(dist)}m`;
    ctx.font = '800 15px system-ui, sans-serif';
    const lw = ctx.measureText(label).width + 22;
    panel(ctx, projected.x - lw / 2, projected.y - 52, lw, 27, 8);
    text(ctx, label, projected.x, projected.y - 33, 15, AMBER, 'center', 800);
    if (dist < 420) return;   // close enough: the marker alone speaks
  } else {
    const bearing = Math.atan2(target.x - flight.x, target.z - flight.z);
    let rel = bearing - flight.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    angle = rel - Math.PI / 2 + Math.PI / 2;   // 0 = ahead (up on screen)
    angle = rel;
    // Convert relative bearing to screen angle: ahead = up, right = right.
    angle = Math.atan2(-Math.cos(rel), Math.sin(rel));
    if (projected) angle = Math.atan2(projected.y - centreY, projected.x - width / 2);
  }
  const ax = width / 2 + Math.cos(angle) * 118;
  const ay = centreY + Math.sin(angle) * 86;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fillStyle = AMBER; ctx.fill();
  ctx.strokeStyle = 'rgba(28,26,34,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  if (!onScreen) {
    const label = `${target.label} ${Math.round(dist)}m`;
    ctx.font = '800 15px system-ui, sans-serif';
    const lw = ctx.measureText(label).width + 22;
    panel(ctx, ax - lw / 2, ay + 16, lw, 27, 8);
    text(ctx, label, ax, ay + 35, 15, AMBER, 'center', 800);
  }
  // Flight-path marker at screen centre.
  ctx.strokeStyle = 'rgba(255,243,223,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(width / 2, centreY, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(width / 2 - 26, centreY); ctx.lineTo(width / 2 - 12, centreY);
  ctx.moveTo(width / 2 + 12, centreY); ctx.lineTo(width / 2 + 26, centreY);
  ctx.moveTo(width / 2, centreY - 20); ctx.lineTo(width / 2, centreY - 12);
  ctx.stroke();
}

function drawWarnings(ctx, width, height, flight, time) {
  const warnings = [];
  if (flight.stall) warnings.push(['STALL — nose down, add power', '#ff5040']);
  if (flight.fuel <= 0) warnings.push(['ENGINE STARVED — glide to runway 36', '#ff5040']);
  else if (flight.fuel < 16) warnings.push(['LOW FUEL', AMBER]);
  if (flight.damage > 55) warnings.push(['AIRFRAME CRITICAL', '#ff5040']);
  warnings.forEach(([label, color], i) => {
    if ((time * 2.4 + i * 0.3) % 1 > 0.78) return;   // blink, never strobe-blind
    const w = 430;
    panel(ctx, width / 2 - w / 2, height * 0.205 + i * 44, w, 38, 9);
    text(ctx, label, width / 2, height * 0.205 + 26 + i * 44, 19, color, 'center', 800);
  });
}

function drawMessageBanner(ctx, width, height, message, mode) {
  const y = mode === 'cockpit' ? height * 0.228 : height * 0.852;
  ctx.font = '700 21px system-ui, sans-serif';
  const w = Math.min(width - 80, ctx.measureText(message).width + 56);
  panel(ctx, width / 2 - w / 2, y - 30, w, 44, 11);
  text(ctx, message, width / 2, y, 21, CREAM, 'center', 700);
}

function overlayShade(ctx, width, height) {
  ctx.fillStyle = 'rgba(10,13,26,0.55)';
  ctx.fillRect(0, 0, width, height);
}

function drawPauseOverlay(ctx, width, height) {
  overlayShade(ctx, width, height);
  panel(ctx, width / 2 - 210, height / 2 - 86, 420, 172, 16);
  text(ctx, 'PAUSED', width / 2, height / 2 - 26, 40, AMBER, 'center', 800);
  text(ctx, 'P resume · R restart sortie · H controls', width / 2, height / 2 + 22, 18, CREAM, 'center', 600);
  text(ctx, 'The valley waits. The light, sadly, does not.', width / 2, height / 2 + 54, 16, 'rgba(255,243,223,0.8)', 'center', 600);
}

function drawHelpOverlay(ctx, width, height) {
  overlayShade(ctx, width, height);
  const w = 640, h = 470, x = width / 2 - w / 2, y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 16);
  text(ctx, 'FLYING EMBERFALL', width / 2, y + 52, 30, AMBER, 'center', 800);
  const rows = [
    ['W / S or wheel', 'throttle up / down'],
    ['Arrow keys or A D', 'pitch and bank (bank turns you)'],
    ['Mouse', 'steer by pointing; click for engine sound'],
    ['Space', 'drop the cargo crate (mission 2)'],
    ['G · F · B', 'landing gear · flaps · brake'],
    ['C', 'chase ⇄ cockpit camera'],
    ['P · H · R', 'pause · this help · restart sortie'],
  ];
  rows.forEach(([key, what], i) => {
    text(ctx, key, x + 52, y + 104 + i * 38, 19, AMBER, 'left', 800);
    text(ctx, what, x + 268, y + 104 + i * 38, 19, CREAM, 'left', 600);
  });
  text(ctx, 'Thread 5 rings, drop the crate in the lit meadow, then land on runway 36.',
    width / 2, y + h - 64, 17.5, CREAM, 'center', 600);
  text(ctx, 'Watch fuel, respect the stall, and mind the valley walls.',
    width / 2, y + h - 34, 17.5, 'rgba(255,243,223,0.85)', 'center', 600);
}

function drawFinalGrade(ctx, width, height, flight, sortie) {
  overlayShade(ctx, width, height);
  const ledger = scoreLedger(sortie, flight);
  const grade = finalGrade(ledger.total, flight.crashed);
  const w = 560, h = 470, x = width / 2 - w / 2, y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 18);
  text(ctx, flight.crashed ? 'DOWN IN THE VALLEY' : 'SORTIE COMPLETE', width / 2, y + 56, 30, AMBER, 'center', 800);
  // Big grade letter in a ring.
  ctx.beginPath(); ctx.arc(width / 2, y + 140, 52, 0, Math.PI * 2);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, grade.letter, width / 2, y + 162, 64, CREAM, 'center', 800);
  text(ctx, grade.word, width / 2, y + 222, 21, CREAM, 'center', 700);
  const rows = [
    ['Ring run', ledger.rings],
    ['Cargo drop', ledger.cargo],
    ['Landing grade', ledger.landing],
    ['Fuel remaining bonus', ledger.fuelBonus],
    ['Damage penalty', -ledger.damagePenalty],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, x + 70, y + 266 + i * 32, 18.5, 'rgba(255,243,223,0.9)', 'left', 600);
    text(ctx, String(value), x + w - 70, y + 266 + i * 32, 18.5, CREAM, 'right', 800);
  });
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x + 60, y + 266 + rows.length * 32 - 22); ctx.lineTo(x + w - 60, y + 266 + rows.length * 32 - 22); ctx.stroke();
  text(ctx, 'TOTAL', x + 70, y + h - 34, 21, AMBER, 'left', 800);
  text(ctx, String(ledger.total), x + w - 70, y + h - 34, 25, CREAM, 'right', 800);
  if (flight.touchdown && flight.touchdown.notes.length) {
    text(ctx, flight.touchdown.notes.join(' · '), width / 2, y + h + 34, 16.5, CREAM, 'center', 600);
  }
  text(ctx, 'Press R to fly the evening sortie again', width / 2, y + h + 62, 17, AMBER, 'center', 700);
}
