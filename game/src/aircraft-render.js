// aircraft-render.js — the aeroplane itself, drawn big and built-looking:
// a cream-and-ember taildragger seen from a banking three-quarter chase
// view (prop blur disc, canopy glass, nav lights, gear and flaps that move),
// its shadow racing over the terrain, and the lit cockpit interior with six
// working gauges for the pilot's-eye view.

import { terrainHeight } from './world-data.js';
import { clamp, KNOTS, FEET, headingDeg } from './flight-model.js';

export function drawAircraftShadow(ctx, cam, flight) {
  const groundY = terrainHeight(flight.x, flight.z);
  const agl = flight.y - groundY;
  const p = cam.project(flight.x + 14, groundY + 0.9, flight.z + 10);
  if (!p || agl > 950) return;
  const alpha = clamp(0.44 - agl / 1600, 0.05, 0.44);
  const rx = Math.max(6, p.scale * 8.5), ry = rx * 0.3;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(clamp((flight.heading % (Math.PI * 2)), -0.6, 0.6) * 0.4);
  ctx.fillStyle = `rgba(24,26,44,${alpha})`;
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.34, ry * 1.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawChaseAircraft(ctx, width, height, flight, time) {
  const cx = width / 2 + Math.sin(flight.bank) * -26;
  const cy = height * 0.635 - flight.pitch * 90 + Math.sin(time * 2.1) * 2.2
    + (flight.buffet > 0 ? Math.sin(time * 47) * 3.4 * flight.buffet : 0);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(flight.bank * 0.88);
  const s = Math.min(width, height * 1.55) / 1180;   // ~430 px wingspan at 1280x800
  ctx.scale(s, s);

  // --- wings (behind fuselage), ember tips, aileron and flap lines ---
  for (const side of [-1, 1]) {
    const wingGrad = ctx.createLinearGradient(side * 30, 0, side * 225, 0);
    wingGrad.addColorStop(0, side < 0 ? '#f3e3c2' : '#e2cba4');
    wingGrad.addColorStop(1, side < 0 ? '#e8d3ac' : '#cdb088');
    poly(ctx, [
      [side * 26, -26], [side * 150, -12], [side * 224, 4],
      [side * 224, 30], [side * 140, 34], [side * 26, 30],
    ], wingGrad);
    // Ember tip cap.
    poly(ctx, [[side * 196, -2], [side * 224, 4], [side * 224, 30], [side * 196, 31]], '#c84b32');
    // Sun-roundel emblem, this valley's own marking.
    ctx.beginPath(); ctx.arc(side * 128, 11, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#2e4a63'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 128, 11, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffb454'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 128, 11, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3df'; ctx.fill();
    // Aileron hinge line and flap, drooping when flaps are set.
    ctx.strokeStyle = 'rgba(90,66,44,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side * 140, 22); ctx.lineTo(side * 220, 20); ctx.stroke();
    const droop = flight.flaps * 9;
    poly(ctx, [
      [side * 34, 28], [side * 108, 30], [side * 108, 36 + droop], [side * 34, 36 + droop],
    ], side < 0 ? '#dcc39c' : '#c3a87e');
    // Wing struts down to the fuselage.
    ctx.strokeStyle = 'rgba(70,52,38,0.8)'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(side * 118, 26); ctx.lineTo(side * 22, 74); ctx.stroke();
  }

  // --- tailplane and fin ---
  for (const side of [-1, 1]) {
    poly(ctx, [
      [side * 8, 104], [side * 84, 112], [side * 84, 130], [side * 8, 132],
    ], side < 0 ? '#e9d6b0' : '#d3ba90');
    poly(ctx, [[side * 66, 110], [side * 84, 112], [side * 84, 130], [side * 66, 130]], '#c84b32');
  }
  // Vertical fin rising behind the canopy, ember with a cream flash.
  ctx.beginPath();
  ctx.moveTo(-9, 128);
  ctx.quadraticCurveTo(-13, 66, -4, 40);
  ctx.quadraticCurveTo(2, 26, 13, 34);
  ctx.quadraticCurveTo(20, 74, 15, 128);
  ctx.closePath();
  const finGrad = ctx.createLinearGradient(-12, 0, 18, 0);
  finGrad.addColorStop(0, '#d65a3a'); finGrad.addColorStop(1, '#a83c26');
  ctx.fillStyle = finGrad; ctx.fill();
  poly(ctx, [[-8, 84], [16, 74], [17, 92], [-7, 102]], '#fff3df');
  ctx.save();
  ctx.translate(3, 118); ctx.rotate(-Math.PI / 2);
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,243,223,0.92)';
  ctx.fillText('EV-36', 0, 4);
  ctx.restore();
  // Rudder hinge.
  ctx.strokeStyle = 'rgba(70,30,20,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(9, 44); ctx.lineTo(11, 126); ctx.stroke();

  // --- fuselage: cowling far ahead, tail cone close to camera ---
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, '#f7e8c8');
  bodyGrad.addColorStop(0.45, '#efdcb6');
  bodyGrad.addColorStop(1, '#c9ab7e');
  ctx.beginPath();
  ctx.moveTo(-30, -96);
  ctx.quadraticCurveTo(-44, -40, -42, 6);
  ctx.quadraticCurveTo(-38, 66, -15, 122);
  ctx.quadraticCurveTo(0, 136, 15, 122);
  ctx.quadraticCurveTo(38, 66, 42, 6);
  ctx.quadraticCurveTo(44, -40, 30, -96);
  ctx.quadraticCurveTo(0, -112, -30, -96);
  ctx.closePath();
  ctx.fillStyle = bodyGrad; ctx.fill();
  // Ember cheatline sweeping along both flanks.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 33, -88);
    ctx.quadraticCurveTo(side * 43, -20, side * 38, 40);
    ctx.quadraticCurveTo(side * 30, 92, side * 14, 120);
    ctx.lineTo(side * 9, 116);
    ctx.quadraticCurveTo(side * 26, 60, side * 31, -6);
    ctx.quadraticCurveTo(side * 33, -52, side * 26, -90);
    ctx.closePath();
    ctx.fillStyle = 'rgba(200,75,50,0.92)';
    ctx.fill();
  }
  // Panel lines and exhaust stubs.
  ctx.strokeStyle = 'rgba(96,72,48,0.4)'; ctx.lineWidth = 1.6;
  for (const y of [-78, -8, 52, 96]) {
    ctx.beginPath();
    ctx.moveTo(-40 + Math.abs(y) * 0.12, y);
    ctx.quadraticCurveTo(0, y + 7, 40 - Math.abs(y) * 0.12, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#4a3a30';
  ctx.fillRect(-40, -84, 9, 16); ctx.fillRect(31, -84, 9, 16);

  // --- canopy glass with the pilot inside ---
  const glassGrad = ctx.createLinearGradient(-26, -96, 26, -6);
  glassGrad.addColorStop(0, 'rgba(190,225,245,0.95)');
  glassGrad.addColorStop(0.45, 'rgba(96,140,175,0.92)');
  glassGrad.addColorStop(1, 'rgba(52,84,120,0.95)');
  ctx.beginPath();
  ctx.ellipse(0, -48, 27, 46, 0, 0, Math.PI * 2);
  ctx.fillStyle = glassGrad; ctx.fill();
  // Pilot: helmet, visor, shoulders — seen from behind, mostly silhouette.
  ctx.beginPath(); ctx.arc(0, -56, 11.5, 0, Math.PI * 2);
  ctx.fillStyle = '#cfc4ae'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -62, 9.5, 5.5, 0, Math.PI, 0);
  ctx.fillStyle = '#8a7a5e'; ctx.fill();
  ctx.fillStyle = '#c84b32';
  ctx.fillRect(-11.5, -58, 23, 4);
  ctx.beginPath(); ctx.ellipse(0, -30, 19, 13, 0, Math.PI, 0);
  ctx.fillStyle = '#5a4632'; ctx.fill();
  // Glass highlight streak and frame.
  ctx.beginPath(); ctx.ellipse(-11, -66, 6, 26, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -48, 27, 46, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(60,44,30,0.85)'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-26, -44); ctx.quadraticCurveTo(0, -36, 26, -44);
  ctx.strokeStyle = 'rgba(60,44,30,0.6)'; ctx.lineWidth = 2.4; ctx.stroke();

  // --- cowling, spinner and the blurred prop disc ---
  ctx.beginPath(); ctx.ellipse(0, -102, 31, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#c84b32'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-8, -110, 15, 8, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,210,170,0.65)'; ctx.fill();
  const propR = 66;
  ctx.beginPath(); ctx.arc(0, -108, propR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,36,44,0.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(50,44,52,0.35)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -108, propR, 0, Math.PI * 2); ctx.stroke();
  // Blade streaks frozen by the eye at two angles, plus the amber tips arc.
  for (let blade = 0; blade < 3; blade++) {
    const a = flight.propAngle + blade * (Math.PI * 2 / 3);
    ctx.save();
    ctx.translate(0, -108); ctx.rotate(a);
    const bladeGrad = ctx.createLinearGradient(0, 0, 0, -propR);
    bladeGrad.addColorStop(0, 'rgba(52,46,54,0.75)');
    bladeGrad.addColorStop(0.82, 'rgba(52,46,54,0.4)');
    bladeGrad.addColorStop(1, 'rgba(255,180,84,0.85)');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(-5.5, -8); ctx.lineTo(5.5, -8); ctx.lineTo(3.4, -propR); ctx.lineTo(-3.4, -propR);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.beginPath(); ctx.ellipse(0, -108, 11, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f3e3c2'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-3, -113, 4, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();

  // --- landing gear, down or tucked away ---
  if (flight.gearDown || flight.onGround) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(side * 30, 58); ctx.lineTo(side * 52, 108); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(side * 54, 118, 13, 17, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#26242c'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(side * 54, 118, 6, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c9b896'; ctx.fill();
    }
    ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 126); ctx.lineTo(0, 142); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 146, 6, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#26242c'; ctx.fill();
  }

  // --- navigation lights, beacon and strobes ---
  const beacon = (time * 1.1) % 1 < 0.14;
  const strobe = (time * 1.4) % 1 < 0.05 || ((time * 1.4) % 1 > 0.11 && (time * 1.4) % 1 < 0.16);
  lightDot(ctx, -224, 17, 7, '255,60,50', 0.95);
  lightDot(ctx, 224, 17, 7, '70,255,140', 0.95);
  if (beacon) lightDot(ctx, 0, -2, 6, '255,70,55', 0.9);   // dorsal beacon behind canopy
  if (strobe) { lightDot(ctx, -224, 17, 11, '255,255,255', 1); lightDot(ctx, 224, 17, 11, '255,255,255', 1); }
  lightDot(ctx, 0, 134, 5, '255,250,235', 0.9);

  // Damage smoke when the airframe is hurt.
  if (flight.damage > 38 && !flight.crashed) {
    for (let i = 0; i < 5; i++) {
      const t = ((time * 0.9 + i * 0.2) % 1);
      ctx.fillStyle = `rgba(70,66,74,${0.4 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(-16 - t * 30, -80 + t * 60, 7 + t * 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function lightDot(ctx, x, y, r, rgb, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(${rgb},${alpha})`;
  ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, Math.PI * 2); ctx.fill();
}

// ---------------------------------------------------------------- cockpit
export function drawCockpit(ctx, width, height, flight, time) {
  const W = width, H = height;
  const panelTop = H * 0.655;
  // Window pillars and the glareshield brow.
  poly(ctx, [[0, 0], [W * 0.085, 0], [W * 0.155, panelTop + 26], [0, H]], '#23202a');
  poly(ctx, [[W, 0], [W * 0.915, 0], [W * 0.845, panelTop + 26], [W, H]], '#23202a');
  ctx.fillStyle = 'rgba(255,196,140,0.20)';
  ctx.fillRect(W * 0.085, 0, 3, panelTop);
  ctx.fillRect(W * 0.915 - 3, 0, 3, panelTop);
  // Centre post with the compass ball.
  ctx.fillStyle = '#23202a';
  ctx.fillRect(W / 2 - 7, 0, 14, H * 0.13);
  drawCompassBall(ctx, W / 2, H * 0.155, 30, flight);

  // Instrument panel: dark crackle finish, amber backlighting.
  const panelGrad = ctx.createLinearGradient(0, panelTop, 0, H);
  panelGrad.addColorStop(0, '#35313e');
  panelGrad.addColorStop(0.14, '#27242f');
  panelGrad.addColorStop(1, '#17151e');
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, panelTop + 34);
  ctx.quadraticCurveTo(W * 0.5, panelTop - 34, W, panelTop + 34);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = panelGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,84,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelTop + 34);
  ctx.quadraticCurveTo(W * 0.5, panelTop - 34, W, panelTop + 34);
  ctx.stroke();

  // Six gauges across the panel, all live.
  const gy = panelTop + (H - panelTop) * 0.46;
  const gr = Math.min(74, (H - panelTop) * 0.34);
  const slots = [0.155, 0.315, 0.475, 0.635, 0.775, 0.895];
  drawAirspeedGauge(ctx, W * slots[0], gy, gr, flight);
  drawAttitudeGauge(ctx, W * slots[1], gy, gr, flight);
  drawAltimeterGauge(ctx, W * slots[2], gy, gr, flight);
  drawHeadingGauge(ctx, W * slots[3], gy, gr, flight);
  drawVerticalSpeedGauge(ctx, W * slots[4], gy, gr * 0.86, flight);
  drawFuelGauge(ctx, W * slots[5], gy, gr * 0.86, flight, time);

  // Warning annunciators above the gauges.
  const warnings = [
    ['STALL', flight.stall, '#ff5040'],
    ['GEAR', flight.gearDown, '#5ee88a'],
    ['FLAP', flight.flaps > 0, '#ffb454'],
    ['FUEL', flight.fuel < 22, '#ffb454'],
    ['DMG', flight.damage > 30, '#ff5040'],
  ];
  warnings.forEach(([label, lit, color], i) => {
    const x = W * (0.36 + i * 0.07), y = panelTop + 26;
    ctx.fillStyle = lit ? color : 'rgba(70,66,80,0.85)';
    ctx.beginPath(); ctx.roundRect(x - 27, y - 12, 54, 24, 5); ctx.fill();
    ctx.fillStyle = lit ? '#1c1a22' : 'rgba(200,196,210,0.55)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 1);
  });

  // Yoke and throttle quadrant in the foreground.
  drawYoke(ctx, W * 0.315, H * 1.02, flight);
  drawThrottleQuadrant(ctx, W * 0.635, H * 0.965, flight);
  ctx.fillStyle = 'rgba(255,220,175,0.75)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBERFALL EV-36', W * 0.075, panelTop + 30);
}

function gaugeFace(ctx, x, y, r, label) {
  ctx.beginPath(); ctx.arc(x, y, r + 7, 0, Math.PI * 2);
  ctx.fillStyle = '#100f16'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,120,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  face.addColorStop(0, '#2b3040'); face.addColorStop(1, '#14161f');
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = face; ctx.fill();
  ctx.fillStyle = 'rgba(255,214,160,0.9)';
  ctx.font = `700 ${Math.max(11, r * 0.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.62);
  // Glass sheen.
  ctx.beginPath(); ctx.ellipse(x - r * 0.34, y - r * 0.42, r * 0.4, r * 0.2, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
}
function needle(ctx, x, y, r, angle, color = '#ffb454') {
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(2.4, r * 0.055); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * r * 0.18, y - Math.sin(angle) * r * 0.18);
  ctx.lineTo(x + Math.cos(angle) * r * 0.8, y + Math.sin(angle) * r * 0.8);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = '#e8e2d4'; ctx.fill();
}
function dialTicks(ctx, x, y, r, count, startAngle, sweep, labels) {
  ctx.fillStyle = 'rgba(240,234,220,0.92)';
  ctx.strokeStyle = 'rgba(240,234,220,0.8)';
  ctx.font = `600 ${Math.max(10, r * 0.21)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= count; i++) {
    const a = startAngle + (i / count) * sweep;
    ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
    ctx.lineTo(x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97);
    ctx.stroke();
    if (labels && labels[i] !== undefined) {
      ctx.fillText(labels[i], x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
    }
  }
}

function drawAirspeedGauge(ctx, x, y, r, flight) {
  gaugeFace(ctx, x, y, r, 'KNOTS');
  const start = Math.PI * 0.75, sweep = Math.PI * 1.5;
  // Green arc and the red stall band.
  ctx.lineWidth = r * 0.09;
  ctx.strokeStyle = 'rgba(94,232,138,0.75)';
  ctx.beginPath(); ctx.arc(x, y, r * 0.9, start + sweep * (55 / 200), start + sweep * (165 / 200)); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,80,64,0.85)';
  ctx.beginPath(); ctx.arc(x, y, r * 0.9, start, start + sweep * (52 / 200)); ctx.stroke();
  dialTicks(ctx, x, y, r, 10, start, sweep, ['0', '', '40', '', '80', '', '120', '', '160', '', '200']);
  needle(ctx, x, y, r, start + sweep * clamp(flight.speed * KNOTS / 200, 0, 1));
}
function drawAltimeterGauge(ctx, x, y, r, flight) {
  gaugeFace(ctx, x, y, r, 'ALT FT');
  dialTicks(ctx, x, y, r, 10, -Math.PI / 2, Math.PI * 2, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '']);
  const feet = flight.y * FEET;
  needle(ctx, x, y, r, -Math.PI / 2 + (feet % 1000) / 1000 * Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,240,215,0.9)'; ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
  const a = -Math.PI / 2 + (feet % 10000) / 10000 * Math.PI * 2;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5); ctx.stroke();
}
function drawAttitudeGauge(ctx, x, y, r, flight) {
  ctx.beginPath(); ctx.arc(x, y, r + 7, 0, Math.PI * 2);
  ctx.fillStyle = '#100f16'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,120,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-flight.bank);
  const pitchPx = clamp(flight.pitch, -0.6, 0.6) * r * 1.15;
  ctx.fillStyle = '#4a7db5'; ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#8a5f3d'; ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#fff3df'; ctx.fillRect(-r * 1.5, pitchPx - 1.6, r * 3, 3.2);
  ctx.strokeStyle = 'rgba(255,243,223,0.85)'; ctx.lineWidth = 2;
  for (const step of [-0.35, -0.18, 0.18, 0.35]) {
    const yy = pitchPx + step * r * 1.15;
    ctx.beginPath(); ctx.moveTo(-r * 0.3, yy); ctx.lineTo(r * 0.3, yy); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol and bank pointer.
  ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.52, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x - r * 0.16, y + r * 0.1);
  ctx.moveTo(x + r * 0.52, y); ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.16, y + r * 0.1);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fillStyle = '#ffb454'; ctx.fill();
  ctx.fillStyle = 'rgba(255,214,160,0.9)';
  ctx.font = `700 ${Math.max(11, r * 0.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r * 0.78);
}
function drawHeadingGauge(ctx, x, y, r, flight) {
  gaugeFace(ctx, x, y, r, 'HEADING');
  const hdg = headingDeg(flight);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-hdg * Math.PI / 180);
  const labels = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  ctx.fillStyle = 'rgba(240,234,220,0.95)';
  ctx.font = `700 ${Math.max(11, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  labels.forEach((label, i) => {
    const a = -Math.PI / 2 + i * Math.PI / 6;
    ctx.fillText(label, Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68);
  });
  ctx.restore();
  ctx.fillStyle = '#ffb454';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.98); ctx.lineTo(x - 7, y - r * 0.8); ctx.lineTo(x + 7, y - r * 0.8);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y, r * 0.3, r * 0.16, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,180,84,0.9)'; ctx.lineWidth = 2.6; ctx.stroke();
}
function drawVerticalSpeedGauge(ctx, x, y, r, flight) {
  gaugeFace(ctx, x, y, r, 'VSI');
  dialTicks(ctx, x, y, r, 8, Math.PI * 0.75, Math.PI * 1.5, ['-2', '', '-1', '', '0', '', '1', '', '2']);
  const fpm = clamp(flight.verticalSpeed * FEET * 60 / 2000, -1, 1);
  needle(ctx, x, y, r, Math.PI * 1.5 + fpm * Math.PI * 0.75, '#8ad8ff');
}
function drawFuelGauge(ctx, x, y, r, flight, time) {
  gaugeFace(ctx, x, y, r, 'FUEL');
  const start = Math.PI * 0.8, sweep = Math.PI * 1.4;
  ctx.lineWidth = r * 0.1;
  ctx.strokeStyle = 'rgba(255,80,64,0.85)';
  ctx.beginPath(); ctx.arc(x, y, r * 0.9, start, start + sweep * 0.18); ctx.stroke();
  dialTicks(ctx, x, y, r, 4, start, sweep, ['E', '1/4', '1/2', '3/4', 'F']);
  needle(ctx, x, y, r, start + sweep * clamp(flight.fuel / 100, 0, 1),
    flight.fuel < 22 && (time * 2) % 1 < 0.6 ? '#ff5040' : '#ffb454');
}
function drawCompassBall(ctx, x, y, r, flight) {
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#100f16'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,120,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#1d2738'; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const hdg = headingDeg(flight);
  ctx.fillStyle = '#fff3df';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let d = -60; d <= 60; d += 30) {
    const deg = ((Math.round(hdg / 30) * 30 + d) % 360 + 360) % 360;
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
    ctx.fillText(label, x + (d - (hdg % 30)) * 0.95, y);
  }
  ctx.restore();
  ctx.fillStyle = '#ffb454';
  ctx.beginPath(); ctx.moveTo(x, y - r - 4); ctx.lineTo(x - 5, y - r + 5); ctx.lineTo(x + 5, y - r + 5);
  ctx.closePath(); ctx.fill();
}
function drawYoke(ctx, x, y, flight) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(flight.bank * 0.55);
  ctx.strokeStyle = '#1b1922'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, -52); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-86, -96);
  ctx.quadraticCurveTo(-88, -44, -30, -46);
  ctx.lineTo(30, -46);
  ctx.quadraticCurveTo(88, -44, 86, -96);
  ctx.stroke();
  ctx.fillStyle = '#2c2836';
  ctx.beginPath(); ctx.ellipse(0, -48, 30, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,196,140,0.85)';
  ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('EV', 0, -44);
  ctx.restore();
}
function drawThrottleQuadrant(ctx, x, y, flight) {
  ctx.fillStyle = '#1d1a24';
  ctx.beginPath(); ctx.roundRect(x - 26, y - 96, 52, 108, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,120,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(240,234,220,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y - 82); ctx.lineTo(x, y - 8); ctx.stroke();
  const leverY = y - 8 - flight.throttle * 74;
  ctx.strokeStyle = '#0f0e14'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x, leverY); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, leverY, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#c84b32'; ctx.fill();
  ctx.fillStyle = 'rgba(255,220,175,0.9)';
  ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('THR', x, y - 104 + 14);
}
