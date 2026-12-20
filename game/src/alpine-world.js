// alpine-world.js — rendering the Emberfall valley at golden hour: gradient
// sky and low sun, haze-layered ridges, a shaded terrain mesh with snowcaps,
// the reflective river and lake, the lit village and pine forest, runway 36
// with edge and approach lights, the amber ring course and the cargo zone.
// One perspective camera serves both chase and cockpit views.

import {
  terrainHeight, riverCenterX, RUNWAY, CARGO_ZONE, LAKE, RINGS,
  HOUSES, PINES, CLOUDS, PALETTE, makeRng,
} from './world-data.js';
import { clamp, lerp } from './flight-model.js';

const SUN_AZIMUTH = 338 * Math.PI / 180;    // low in the north-west, ahead-left
const SUN_ELEVATION = 0.26;
const SUN_DIR = {
  x: Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  y: Math.sin(SUN_ELEVATION),
  z: Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
};

function norm(v) {
  const m = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / m, y: v.y / m, z: v.z / m };
}
function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

// Camera for 'chase' (behind and above, rolled a little with the bank) or
// 'cockpit' (at the pilot's eyes, rolled fully). project() maps world
// metres to screen pixels with depth and a pixels-per-metre scale.
export function makeCamera(flight, mode, width, height) {
  const fwdH = { x: Math.sin(flight.heading), z: Math.cos(flight.heading) };
  let pos, target, roll;
  if (mode === 'cockpit') {
    pos = { x: flight.x + fwdH.x * 1.5, y: flight.y + 2.6, z: flight.z + fwdH.z * 1.5 };
    const cp = Math.cos(flight.pitch);
    target = {
      x: pos.x + fwdH.x * cp * 400,
      y: pos.y + Math.sin(flight.pitch) * 400 - 58,
      z: pos.z + fwdH.z * cp * 400,
    };
    roll = flight.bank;
  } else {
    pos = {
      x: flight.x - fwdH.x * 46, y: flight.y + 15.5, z: flight.z - fwdH.z * 46,
    };
    target = {
      x: flight.x + fwdH.x * 170, y: flight.y + 4 + Math.sin(flight.pitch) * 60,
      z: flight.z + fwdH.z * 170,
    };
    roll = flight.bank * 0.38;
  }
  const fwd = norm({ x: target.x - pos.x, y: target.y - pos.y, z: target.z - pos.z });
  let right = norm(cross({ x: 0, y: 1, z: 0 }, fwd));
  let up = cross(fwd, right);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const rolledRight = {
    x: right.x * cr - up.x * sr, y: right.y * cr - up.y * sr, z: right.z * cr - up.z * sr,
  };
  const rolledUp = {
    x: right.x * sr + up.x * cr, y: right.y * sr + up.y * cr, z: right.z * sr + up.z * cr,
  };
  right = rolledRight; up = rolledUp;
  const focal = height * (mode === 'cockpit' ? 0.9 : 1.04);
  return {
    pos, fwd, right, up, focal, width, height, mode,
    project(x, y, z) {
      const dx = x - pos.x, dy = y - pos.y, dz = z - pos.z;
      const depth = dx * fwd.x + dy * fwd.y + dz * fwd.z;
      if (depth < 2.5) return null;
      const cx = dx * right.x + dy * right.y + dz * right.z;
      const cy = dx * up.x + dy * up.y + dz * up.z;
      return {
        x: width / 2 + (cx / depth) * focal,
        y: height / 2 - (cy / depth) * focal,
        depth, scale: focal / depth,
      };
    },
  };
}

function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function css(rgb, alpha = 1) {
  return `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${alpha})`;
}
function fogged(rgb, depth) {
  const t = clamp((depth - 650) / 4200, 0, 0.78);
  return mixRgb(rgb, PALETTE.haze, t);
}

export function drawWorld(ctx, cam, flight, sortie, time, trail) {
  drawSky(ctx, cam, time);
  drawRidgeSilhouettes(ctx, cam, flight);
  drawTerrain(ctx, cam);
  drawWater(ctx, cam, time);
  drawRoad(ctx, cam);
  drawRunway(ctx, cam, flight, time);
  drawCargoZone(ctx, cam, time, sortie);
  drawVillageAndForest(ctx, cam, time);
  drawRings(ctx, cam, sortie, time);
  if (sortie.crate) drawCrate(ctx, cam, sortie.crate, time);
  drawTrail(ctx, cam, trail);
  drawClouds(ctx, cam, time);
  drawBirds(ctx, cam, time);
}

function drawSky(ctx, cam, time) {
  const { width: W, height: H } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.78);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.42, PALETTE.skyMid);
  grad.addColorStop(0.72, PALETTE.skyGlow);
  grad.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Early stars pricking through the indigo overhead.
  const rng = makeRng(777);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 130; i++) {
    const x = rng() * W, y = rng() * H * 0.34;
    ctx.globalAlpha = (1 - y / (H * 0.34)) * (0.35 + 0.4 * Math.abs(Math.sin(time * 0.7 + i)));
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // Sun disc, halo and a whisper of lens flare toward frame centre.
  const sun = cam.project(
    cam.pos.x + SUN_DIR.x * 9000, cam.pos.y + SUN_DIR.y * 9000, cam.pos.z + SUN_DIR.z * 9000);
  if (sun && sun.x > -300 && sun.x < W + 300 && sun.y > -200 && sun.y < H) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 340);
    halo.addColorStop(0, 'rgba(255,214,150,0.85)');
    halo.addColorStop(0.18, 'rgba(255,170,100,0.38)');
    halo.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#fff0cf'; ctx.fill();
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 23, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9e8'; ctx.fill();
    for (const [t, r, a] of [[0.35, 15, 0.10], [0.62, 26, 0.07], [0.9, 11, 0.09]]) {
      const fx = lerp(sun.x, W / 2, t), fy = lerp(sun.y, H / 2, t);
      ctx.beginPath(); ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,205,150,${a + 0.05})`; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = `rgba(255,190,130,${a})`; ctx.fill();
    }
  }
}

// Two hazy ridge layers pinned to the horizon: pure parallax depth cue
// behind the real terrain mesh.
function drawRidgeSilhouettes(ctx, cam, flight) {
  const { width: W, height: H } = cam;
  const horizon = cam.project(cam.pos.x + cam.fwd.x * 9000, cam.pos.y, cam.pos.z + cam.fwd.z * 9000);
  const horizonY = horizon ? horizon.y : H * 0.46;
  const layers = [
    { amp: 92, base: 30, color: 'rgba(140,128,172,0.42)', freq: 0.006, seed: 3.1 },
    { amp: 58, base: 12, color: 'rgba(112,98,146,0.55)', freq: 0.009, seed: 7.7 },
  ];
  for (const layer of layers) {
    ctx.beginPath();
    ctx.moveTo(-4, H);
    for (let x = -4; x <= W + 8; x += 14) {
      const a = flight.heading + (x - W / 2) / cam.focal;
      const n = Math.sin(a * 9 + layer.seed) * 0.55
        + Math.sin(a * 23 + layer.seed * 2) * 0.3
        + Math.sin(a * 47 + layer.seed * 3) * 0.15;
      const peak = Math.pow(Math.abs(n), 1.4) * layer.amp;
      ctx.lineTo(x, horizonY - layer.base - peak);
    }
    ctx.lineTo(W + 4, H);
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
  }
}

function terrainColor(x, z, h, slope, depth) {
  let rgb;
  if (h < 70 && slope < 0.32) {
    // Patchwork valley fields: meadow, dry gold, ploughed umber.
    const cell = Math.abs(Math.sin(Math.floor(x / 135) * 12.9898 + Math.floor(z / 135) * 78.233) * 43758.5) % 1;
    rgb = cell < 0.45 ? PALETTE.meadow : cell < 0.8 ? PALETTE.meadowDry : [128, 96, 66];
  } else if (h < 300) {
    rgb = mixRgb(PALETTE.forestFloor, [86, 104, 72], clamp(h / 300, 0, 1));
  } else if (h < 520) {
    rgb = mixRgb([86, 96, 84], PALETTE.rock, clamp((h - 300) / 220, 0, 1));
  } else {
    rgb = mixRgb(PALETTE.rock, PALETTE.snow, clamp((h - 520) / 230, 0, 1));
  }
  if (slope > 0.85 && h > 240) rgb = mixRgb(rgb, PALETTE.rockWarm, 0.55);
  return fogged(rgb, depth);
}

function drawTerrain(ctx, cam) {
  const step = 95, radius = 2950;
  const cx = Math.round(cam.pos.x / step) * step;
  const cz = Math.round(cam.pos.z / step) * step;
  const n = Math.floor(radius * 2 / step);
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      heights[j * (n + 1) + i] = terrainHeight(cx - radius + i * step, cz - radius + j * step);
    }
  }
  const quads = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x0 = cx - radius + i * step, z0 = cz - radius + j * step;
      const h00 = heights[j * (n + 1) + i], h10 = heights[j * (n + 1) + i + 1];
      const h01 = heights[(j + 1) * (n + 1) + i], h11 = heights[(j + 1) * (n + 1) + i + 1];
      const midH = (h00 + h10 + h01 + h11) / 4;
      const mid = cam.project(x0 + step / 2, midH, z0 + step / 2);
      if (!mid || mid.depth > 5600) continue;
      if (mid.x < -260 || mid.x > cam.width + 260 || mid.y < -200 || mid.y > cam.height + 260) continue;
      quads.push({ x0, z0, h00, h10, h01, h11, midH, depth: mid.depth });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const corners = [
      cam.project(q.x0, q.h00, q.z0), cam.project(q.x0 + step, q.h10, q.z0),
      cam.project(q.x0 + step, q.h11, q.z0 + step), cam.project(q.x0, q.h01, q.z0 + step),
    ];
    if (corners.some((c) => !c)) continue;
    const slope = Math.max(Math.abs(q.h10 - q.h00), Math.abs(q.h01 - q.h00)) / step;
    // Sun shading from the mesh gradient: west faces catch the last light.
    const gx = (q.h10 + q.h11 - q.h00 - q.h01) / (2 * step);
    const gz = (q.h01 + q.h11 - q.h00 - q.h10) / (2 * step);
    const inv = 1 / Math.hypot(gx, 1, gz);
    const lit = clamp((-gx * SUN_DIR.x + SUN_DIR.y - gz * SUN_DIR.z) * inv, -0.4, 1);
    const shade = 0.76 + lit * 0.5;
    const base = terrainColor(q.x0 + step / 2, q.z0 + step / 2, q.midH, slope, q.depth);
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let k = 1; k < 4; k++) ctx.lineTo(corners[k].x, corners[k].y);
    ctx.closePath();
    ctx.fillStyle = css([base[0] * shade, base[1] * shade, base[2] * shade]);
    ctx.fill();
  }
}

function groundPolygon(ctx, cam, points, fill) {
  const projected = points.map(([x, y, z]) => cam.project(x, y, z));
  if (projected.some((p) => !p)) return null;
  ctx.beginPath();
  ctx.moveTo(projected[0].x, projected[0].y);
  for (let i = 1; i < projected.length; i++) ctx.lineTo(projected[i].x, projected[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return projected;
}

function drawWater(ctx, cam, time) {
  // River ribbon down the valley, catching amber glitter from the sun.
  const left = [], right = [];
  for (let z = cam.pos.z - 1500; z <= cam.pos.z + 3800; z += 130) {
    const cx = riverCenterX(z);
    const y = Math.max(5, terrainHeight(cx, z) + 1.1);
    left.push([cx - 20, y, z]); right.push([cx + 20, y, z]);
  }
  groundPolygon(ctx, cam, [...left, ...right.reverse()], 'rgba(58,104,134,0.94)');
  ctx.strokeStyle = 'rgba(250,190,120,0.5)';
  for (let z = cam.pos.z - 1200; z <= cam.pos.z + 3400; z += 95) {
    const cx = riverCenterX(z) + Math.sin(z * 0.7 + time * 1.6) * 7;
    const y = Math.max(5, terrainHeight(cx, z) + 1.6);
    const a = cam.project(cx - 9, y, z), b = cam.project(cx + 9, y, z + 26);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1, a.scale * 1.6);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Mirror lake under the fourth ring.
  const lakePts = [];
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    lakePts.push([LAKE.x + Math.cos(a) * LAKE.rx, 9, LAKE.z + Math.sin(a) * LAKE.rz]);
  }
  groundPolygon(ctx, cam, lakePts, 'rgba(66,112,142,0.95)');
  const glint = cam.project(LAKE.x - 90, 10, LAKE.z + 60);
  if (glint) {
    const g = ctx.createRadialGradient(glint.x, glint.y, 0, glint.x, glint.y, 90 * glint.scale * 10);
    g.addColorStop(0, 'rgba(255,196,130,0.34)');
    g.addColorStop(1, 'rgba(255,196,130,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(glint.x, glint.y, Math.max(14, 84 * glint.scale), Math.max(4, 20 * glint.scale), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRoad(ctx, cam) {
  // Village road west across the river bridge to the airfield.
  const pts = [[430, 420], [330, 300], [205, 235], [60, 205], [-90, 190], [-168, 175]];
  ctx.lineCap = 'round';
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const a = cam.project(x1, terrainHeight(x1, z1) + 1.4, z1);
    const b = cam.project(x2, terrainHeight(x2, z2) + 1.4, z2);
    if (!a || !b) continue;
    ctx.strokeStyle = 'rgba(74,70,78,0.9)';
    ctx.lineWidth = Math.max(1.2, a.scale * 7);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
}

function drawRunway(ctx, cam, flight, time) {
  const { x, z, length, width } = RUNWAY;
  const y = RUNWAY.elevation + 0.6;
  const z0 = z - length / 2, z1 = z + length / 2;
  // Apron and shoulder first, then the asphalt strip itself.
  groundPolygon(ctx, cam, [
    [x - width / 2 - 16, y - 0.3, z0 - 26], [x + width / 2 + 16, y - 0.3, z0 - 26],
    [x + width / 2 + 16, y - 0.3, z1 + 26], [x - width / 2 - 16, y - 0.3, z1 + 26],
  ], 'rgba(112,104,92,0.95)');
  groundPolygon(ctx, cam, [
    [x - width / 2, y, z0], [x + width / 2, y, z0],
    [x + width / 2, y, z1], [x - width / 2, y, z1],
  ], PALETTE.asphalt);
  // Bright edge stripes so the strip reads at a glance from any approach.
  for (const side of [-1, 1]) {
    groundPolygon(ctx, cam, [
      [x + side * (width / 2 - 2.2), y + 0.12, z0], [x + side * width / 2, y + 0.12, z0],
      [x + side * width / 2, y + 0.12, z1], [x + side * (width / 2 - 2.2), y + 0.12, z1],
    ], 'rgba(250,246,236,0.95)');
  }

  // Threshold piano keys, centreline dashes and touchdown-zone bars.
  ctx.fillStyle = 'rgba(245,242,235,0.92)';
  for (const endZ of [z0 + 8, z1 - 38]) {
    for (let i = 0; i < 6; i++) {
      const kx = x - width / 2 + 4 + i * (width - 8) / 6;
      groundPolygon(ctx, cam, [[kx, y + 0.15, endZ], [kx + 3.4, y + 0.15, endZ],
        [kx + 3.4, y + 0.15, endZ + 30], [kx, y + 0.15, endZ + 30]], 'rgba(245,242,235,0.92)');
    }
  }
  for (let dz = z0 + 70; dz < z1 - 60; dz += 72) {
    groundPolygon(ctx, cam, [[x - 1.1, y + 0.15, dz], [x + 1.1, y + 0.15, dz],
      [x + 1.1, y + 0.15, dz + 34], [x - 1.1, y + 0.15, dz + 34]], 'rgba(245,242,235,0.85)');
  }
  for (const dz of [z0 + 150, z0 + 230]) {
    for (const side of [-1, 1]) {
      groundPolygon(ctx, cam, [[x + side * 9, y + 0.15, dz], [x + side * 15, y + 0.15, dz],
        [x + side * 15, y + 0.15, dz + 42], [x + side * 9, y + 0.15, dz + 42]], 'rgba(245,242,235,0.8)');
    }
  }
  // Runway designator, laid flat on the asphalt.
  const num = cam.project(x, y + 0.2, z0 + 92);
  if (num && num.depth < 2600) {
    ctx.save();
    ctx.translate(num.x, num.y);
    ctx.scale(num.scale * 0.62, num.scale * 0.30);
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(245,242,235,0.95)';
    ctx.fillText('36', 0, 0);
    ctx.restore();
  }
  // Edge lights and sequenced approach flashers guiding the eye home.
  for (let dz = z0; dz <= z1; dz += 82) {
    for (const side of [-1, 1]) {
      const p = cam.project(x + side * (width / 2 + 3), y + 1.2, dz);
      if (!p) continue;
      glowDot(ctx, p.x, p.y, Math.max(2.2, p.scale * 2.1), '255,214,140', 0.95);
    }
  }
  for (let i = 1; i <= 6; i++) {
    const p = cam.project(x, y + 1, z0 - i * 62);
    if (!p) continue;
    const flash = (time * 1.6 - i * 0.16) % 1 < 0.18;
    glowDot(ctx, p.x, p.y, Math.max(1.6, p.scale * (flash ? 2.6 : 1.4)), '255,240,210', flash ? 1 : 0.45);
  }
  // PAPI glidepath lights beside the threshold: white = high, red = low.
  const glide = Math.atan2(Math.max(0, flight.y - y), Math.max(60, (z0 + 190) - flight.z));
  const onPath = glide > 0.052;
  for (let i = 0; i < 4; i++) {
    const p = cam.project(x - width / 2 - 12 - i * 5, y + 1.4, z0 + 190);
    if (!p) continue;
    const white = onPath ? i < 2 : i < 1;
    glowDot(ctx, p.x, p.y, Math.max(2, p.scale * 1.8), white ? '255,250,235' : '255,70,60', 1);
  }
  // Hangar, fuel drums and the windsock east of the strip.
  drawHangar(ctx, cam, x + 105, z - 190, time);
}

function glowDot(ctx, x, y, r, rgb, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.35, `rgba(${rgb},${alpha * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(${rgb},${alpha})`;
  ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
}

function drawHangar(ctx, cam, hx, hz, time) {
  const baseY = terrainHeight(hx, hz);
  const w = 58, d = 44, h = 17;
  const c = [
    [hx - w / 2, baseY, hz - d / 2], [hx + w / 2, baseY, hz - d / 2],
    [hx + w / 2, baseY, hz + d / 2], [hx - w / 2, baseY, hz + d / 2],
  ];
  const top = c.map(([x, , z]) => [x, baseY + h, z]);
  groundPolygon(ctx, cam, [c[0], c[1], top[1], top[0]], '#7a5c4a');
  groundPolygon(ctx, cam, [c[1], c[2], top[2], top[1]], '#8d6b55');
  const ridgeA = [hx - w / 2, baseY + h + 9, hz], ridgeB = [hx + w / 2, baseY + h + 9, hz];
  groundPolygon(ctx, cam, [top[0], top[1], ridgeB, ridgeA], '#5d4638');
  groundPolygon(ctx, cam, [top[3], top[2], ridgeB, ridgeA], '#6d5340');
  // Lit hangar mouth.
  groundPolygon(ctx, cam, [
    [hx - 17, baseY + 0.5, hz - d / 2 - 0.4], [hx + 17, baseY + 0.5, hz - d / 2 - 0.4],
    [hx + 17, baseY + 13, hz - d / 2 - 0.4], [hx - 17, baseY + 13, hz - d / 2 - 0.4],
  ], 'rgba(255,196,120,0.92)');
  // Windsock swinging in the valley breeze.
  const poleBase = cam.project(hx - 62, baseY, hz + 60);
  const poleTop = cam.project(hx - 62, baseY + 15, hz + 60);
  if (poleBase && poleTop) {
    ctx.strokeStyle = 'rgba(240,238,230,0.9)';
    ctx.lineWidth = Math.max(1, poleTop.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const sway = Math.sin(time * 1.7) * 0.22;
    const tip = cam.project(hx - 62 + Math.cos(sway) * 11, baseY + 14.2 + Math.sin(time * 2.3) * 0.8, hz + 60 + Math.sin(sway) * 11);
    if (tip) {
      ctx.strokeStyle = '#ff7a3c';
      ctx.lineWidth = Math.max(2, poleTop.scale * 1.7);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(poleTop.x, poleTop.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    }
  }
}

function drawCargoZone(ctx, cam, time, sortie) {
  const { x, z, radius } = CARGO_ZONE;
  const y = terrainHeight(x, z) + 1.2;
  const pulse = 0.75 + 0.25 * Math.sin(time * 3.2);
  const ringPts = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ringPts.push([x + Math.cos(a) * radius, y, z + Math.sin(a) * radius]);
  }
  groundPolygon(ctx, cam, ringPts, `rgba(255,180,84,${sortie.stage === 1 ? 0.20 * pulse : 0.08})`);
  const projected = ringPts.map(([px, py, pz]) => cam.project(px, py, pz));
  if (projected.every(Boolean)) {
    ctx.beginPath();
    projected.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = `rgba(255,196,110,${0.55 + 0.4 * pulse})`;
    ctx.lineWidth = Math.max(1.6, projected[0].scale * 2.4);
    ctx.stroke();
  }
  // Corner flares with rising smoke columns mark the zone from far off.
  for (const [fx, fz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const px = x + fx * radius * 0.82, pz = z + fz * radius * 0.82;
    const base = cam.project(px, terrainHeight(px, pz) + 1, pz);
    if (!base) continue;
    glowDot(ctx, base.x, base.y, Math.max(2, base.scale * 2.2), '255,150,70', 0.95);
    for (let s = 0; s < 4; s++) {
      const rise = ((time * 0.55 + s * 0.27 + fx * 0.13) % 1);
      const smoke = cam.project(px + rise * 9, terrainHeight(px, pz) + 3 + rise * 34, pz);
      if (!smoke) continue;
      ctx.fillStyle = `rgba(255,170,110,${0.20 * (1 - rise)})`;
      ctx.beginPath();
      ctx.arc(smoke.x, smoke.y, Math.max(2, smoke.scale * (3 + rise * 8)), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const centre = cam.project(x, y + 1, z);
  if (centre && centre.depth < 2400) {
    ctx.fillStyle = 'rgba(255,230,190,0.95)';
    ctx.font = `700 ${Math.max(11, centre.scale * 15)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('DROP', centre.x, centre.y);
  }
}

function drawVillageAndForest(ctx, cam, time) {
  const items = [];
  for (const house of HOUSES) {
    const baseY = terrainHeight(house.x, house.z);
    const p = cam.project(house.x, baseY + house.h / 2, house.z);
    if (p && p.depth < 3600 && p.x > -120 && p.x < cam.width + 120) {
      items.push({ kind: 'house', house, baseY, depth: p.depth });
    }
  }
  for (const pine of PINES) {
    const p = cam.project(pine.x, pine.h + pine.size / 2, pine.z);
    if (p && p.depth < 3400 && p.x > -60 && p.x < cam.width + 60 && p.scale * pine.size > 2.4) {
      items.push({ kind: 'pine', pine, depth: p.depth });
    }
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) {
    if (item.kind === 'pine') drawPine(ctx, cam, item.pine);
    else drawHouse(ctx, cam, item.house, item.baseY, time);
  }
}

function drawPine(ctx, cam, pine) {
  const base = cam.project(pine.x, pine.h, pine.z);
  const top = cam.project(pine.x, pine.h + pine.size, pine.z);
  if (!base || !top) return;
  const hPx = Math.max(2.5, base.y - top.y);
  const wPx = hPx * 0.34;
  const shade = 0.75 + pine.tint * 0.5;
  const fogT = clamp((base.depth - 650) / 4200, 0, 0.78);
  const rgb = mixRgb([30 * shade, 62 * shade, 50 * shade], PALETTE.haze, fogT);
  ctx.fillStyle = css(rgb);
  for (let layer = 0; layer < 3; layer++) {
    const ly = base.y - hPx * (0.18 + layer * 0.27);
    const lw = wPx * (1 - layer * 0.26);
    ctx.beginPath();
    ctx.moveTo(base.x - lw, ly);
    ctx.lineTo(base.x, ly - hPx * 0.42);
    ctx.lineTo(base.x + lw, ly);
    ctx.closePath(); ctx.fill();
  }
  if (hPx > 16) {   // snow-dusted tip catching the last light
    ctx.fillStyle = 'rgba(252,238,226,0.85)';
    ctx.beginPath();
    ctx.moveTo(base.x - wPx * 0.16, base.y - hPx * 0.86);
    ctx.lineTo(base.x, base.y - hPx);
    ctx.lineTo(base.x + wPx * 0.16, base.y - hPx * 0.86);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(ctx, cam, house, baseY, time) {
  const { x, z, w, d, h, roof } = house;
  const wallWarm = house.church ? '#e8ddcb' : (house.warm > 0.5 ? '#c9a37e' : '#b08a68');
  const wallShade = house.church ? '#cbbda4' : '#8f6f52';
  const roofColor = house.church ? '#4c5a72' : '#6e4636';
  const sw = [x - w / 2, baseY, z - d / 2], se = [x + w / 2, baseY, z - d / 2];
  const ne = [x + w / 2, baseY, z + d / 2], nw = [x - w / 2, baseY, z + d / 2];
  const up = ([px, , pz]) => [px, baseY + h, pz];
  groundPolygon(ctx, cam, [sw, se, up(se), up(sw)], wallWarm);          // south wall
  groundPolygon(ctx, cam, [se, ne, up(ne), up(se)], wallShade);         // east wall
  groundPolygon(ctx, cam, [nw, sw, up(sw), up(nw)], wallShade);         // west wall
  const ridgeS = [x, baseY + h + roof, z - d / 2], ridgeN = [x, baseY + h + roof, z + d / 2];
  groundPolygon(ctx, cam, [up(sw), up(se), ridgeS], roofColor);         // gable
  groundPolygon(ctx, cam, [up(se), up(ne), ridgeN, ridgeS], roofColor); // roof slope
  groundPolygon(ctx, cam, [up(nw), up(sw), ridgeS, ridgeN], '#7d5240');
  if (house.church) {
    const spireBase = cam.project(x, baseY + h + roof, z);
    const spireTip = cam.project(x, baseY + h + roof + 26, z);
    if (spireBase && spireTip) {
      const halfW = Math.max(2, spireBase.scale * 5);
      ctx.fillStyle = '#3d4a63';
      ctx.beginPath();
      ctx.moveTo(spireBase.x - halfW, spireBase.y);
      ctx.lineTo(spireTip.x, spireTip.y);
      ctx.lineTo(spireBase.x + halfW, spireBase.y);
      ctx.closePath(); ctx.fill();
      glowDot(ctx, spireTip.x, spireTip.y, Math.max(1.6, spireTip.scale * 1.4), '255,220,160', 0.9);
    }
  }
  // Windows lit against the dusk — the village reads inhabited, not modelled.
  const centre = cam.project(x, baseY + h * 0.55, z - d / 2 - 0.3);
  if (centre && centre.scale * w > 7) {
    const rng = makeRng(Math.floor(x * 10 + z));
    for (let i = 0; i < 4; i++) {
      const wx = x - w / 2 + (0.2 + 0.6 * rng()) * w;
      const wy = baseY + h * (0.3 + 0.45 * rng());
      const p = cam.project(wx, wy, z - d / 2 - 0.4);
      if (!p) continue;
      const flicker = 0.82 + 0.18 * Math.sin(time * 2.4 + i * 1.7 + x);
      glowDot(ctx, p.x, p.y, Math.max(1.3, p.scale * 1.15), '255,196,110', flicker);
    }
  }
}

function drawRings(ctx, cam, sortie, time) {
  RINGS.forEach((ring, index) => {
    const state = index < sortie.ringIndex ? 'done' : index === sortie.ringIndex && sortie.stage === 0 ? 'live' : 'next';
    if (sortie.stage > 0) return;   // gates belong to mission 1 only
    if (state === 'done') return;
    if (state === 'next' && index > sortie.ringIndex + 1) return;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const p = cam.project(ring.x + Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, ring.z);
      if (!p) return;
      pts.push(p);
    }
    const depth = pts[0].depth;
    const lineW = clamp(pts[0].scale * 3.4, 2, 17);
    const pulse = state === 'live' ? 0.8 + 0.2 * Math.sin(time * 4) : 1;
    const color = state === 'done' ? '120,230,160' : state === 'live' ? '255,180,84' : '255,205,140';
    const alpha = state === 'live' ? 0.98 * pulse : state === 'done' ? 0.4 : 0.5;
    // Soft inner disc, outer glow pass, then the bright core with moving dashes.
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = `rgba(${color},${state === 'live' ? 0.10 : 0.04})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(${color},${alpha * 0.35})`;
    ctx.lineWidth = lineW * 2.6;
    ctx.stroke();
    ctx.strokeStyle = `rgba(${color},${alpha})`;
    ctx.lineWidth = lineW;
    ctx.setLineDash([lineW * 2.2, lineW * 1.1]);
    ctx.lineDashOffset = -time * 46;
    ctx.stroke();
    ctx.setLineDash([]);
    // Beacon posts of light at the ring's cardinal points.
    if (state === 'live' && depth < 2600) {
      for (const i of [0, 10, 20, 30]) glowDot(ctx, pts[i].x, pts[i].y, Math.max(2, lineW * 0.5), color, 0.95);
      const centre = cam.project(ring.x, ring.y, ring.z);
      if (centre) {
        ctx.fillStyle = 'rgba(255,240,215,0.95)';
        ctx.font = `700 ${clamp(centre.scale * 17, 12, 30)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`${index + 1}`, centre.x, centre.y - ring.r * centre.scale - 12);
      }
    }
  });
}

function drawCrate(ctx, cam, crate, time) {
  const shadow = cam.project(crate.x, terrainHeight(crate.x, crate.z) + 0.8, crate.z);
  if (shadow && !crate.landed) {
    ctx.fillStyle = 'rgba(30,30,40,0.35)';
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, Math.max(3, shadow.scale * 5), Math.max(1.5, shadow.scale * 2), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const p = cam.project(crate.x, crate.y, crate.z);
  if (!p) return;
  const s = Math.max(3, p.scale * 4.6);
  if (crate.chute > 0.05 && !crate.landed) {
    const canopyY = p.y - s * 2.6;
    const canopyW = s * (1.6 + crate.chute * 1.5);
    ctx.strokeStyle = 'rgba(255,240,220,0.85)';
    ctx.lineWidth = Math.max(1, s * 0.08);
    for (const side of [-1, -0.4, 0.4, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + side * canopyW, canopyY + Math.abs(side) * s * 0.35);
      ctx.lineTo(p.x, p.y - s * 0.4);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(p.x, canopyY, canopyW, s * 0.72, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = '#e8643c';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x, canopyY, canopyW * 0.45, s * 0.72, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = '#f6ead6';
    ctx.fill();
  }
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 0.92);
  ctx.strokeStyle = '#5f4630';
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s * 0.92);
  ctx.beginPath();
  ctx.moveTo(p.x - s / 2, p.y - s / 2); ctx.lineTo(p.x + s / 2, p.y + s * 0.42);
  ctx.moveTo(p.x + s / 2, p.y - s / 2); ctx.lineTo(p.x - s / 2, p.y + s * 0.42);
  ctx.stroke();
  if (crate.landed) glowDot(ctx, p.x, p.y - s, Math.max(2, s * 0.3), '140,255,170', 0.8 + 0.2 * Math.sin(time * 5));
}

// Wingtip contrails: a fading ribbon of past positions in world space.
function drawTrail(ctx, cam, trail) {
  if (!trail || trail.length < 2) return;
  for (const side of [-1, 1]) {
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      const pa = cam.project(a.x + a.rx * side * 5.4, a.y, a.z + a.rz * side * 5.4);
      const pb = cam.project(b.x + b.rx * side * 5.4, b.y, b.z + b.rz * side * 5.4);
      if (!pa || !pb) continue;
      const fade = i / trail.length;
      ctx.strokeStyle = `rgba(255,244,230,${fade * 0.20})`;
      ctx.lineWidth = Math.max(1, pb.scale * (0.4 + (1 - fade) * 1.7));
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
  }
}

function drawClouds(ctx, cam, time) {
  const sorted = CLOUDS
    .map((cloud) => ({ cloud, p: cam.project(cloud.x + (time * 4) % 600, cloud.y, cloud.z) }))
    .filter((entry) => entry.p && entry.p.depth > 620 && entry.p.depth < 6500)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { cloud, p } of sorted) {
    const wPx = clamp(cloud.w * p.scale, 26, 440);
    const alpha = clamp(0.95 - p.depth / 6500, 0.14, 0.62);
    const rng = makeRng(Math.floor(cloud.seed * 1000));
    for (let i = 0; i < cloud.puffs; i++) {
      const ox = (rng() * 2 - 1) * wPx * 0.36;
      const oy = (rng() * 2 - 1) * wPx * 0.07;
      const rx = wPx * (0.2 + rng() * 0.22), ry = rx * 0.34;
      const grad = ctx.createRadialGradient(p.x + ox, p.y + oy - ry * 0.4, 0, p.x + ox, p.y + oy, rx);
      grad.addColorStop(0, `rgba(255,238,226,${alpha})`);
      grad.addColorStop(0.65, `rgba(248,196,178,${alpha * 0.75})`);
      grad.addColorStop(1, 'rgba(240,180,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBirds(ctx, cam, time) {
  ctx.strokeStyle = 'rgba(40,38,58,0.75)';
  ctx.lineWidth = 1.8;
  for (let flock = 0; flock < 2; flock++) {
    const bx = Math.sin(time * 0.05 + flock * 2.4) * 900 + (flock ? 500 : -650);
    const bz = cam.pos.z + 1500 + flock * 700;
    const by = 520 + flock * 90 + Math.sin(time * 0.4 + flock) * 14;
    for (let i = 0; i < 7; i++) {
      const p = cam.project(bx + (i % 4) * 26 - 40, by + Math.floor(i / 4) * 12, bz + i * 18);
      if (!p || p.depth > 3200) continue;
      const s = Math.max(2.5, p.scale * 3.4);
      const flap = Math.sin(time * 7 + i * 1.3) * s * 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y + flap);
      ctx.quadraticCurveTo(p.x, p.y - s * 0.3, p.x + s, p.y + flap);
      ctx.stroke();
    }
  }
}
