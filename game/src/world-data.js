// world-data.js — the Emberfall valley itself: seeded terrain heightfield,
// the runway, village, river, lake, pine forest, ring course and cargo zone.
// Everything is deterministic (one seeded RNG) so every flight, and every
// screenshot staged from a query parameter, sees the same valley.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value noise on a coarse lattice; the valley's ridges come from
// stacking a few octaves of this with a ridged (1 - |n|) fold.
function latticeHash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function valueNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = latticeHash(ix, iz), b = latticeHash(ix + 1, iz);
  const c = latticeHash(ix, iz + 1), d = latticeHash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// Valley runs north-south (z). Floor near x=0 stays low and flyable; walls
// climb steeply past |x| ~ 380 m into snow-capped ridges. The far north and
// south ends rise too, so the bowl always reads as enclosed alpine terrain.
export function terrainHeight(x, z) {
  const wall = Math.max(0, Math.abs(x) - 540) / 1280;
  let h = Math.pow(wall, 1.5) * 1180;
  const endWall = Math.max(0, Math.abs(z) - 4600) / 1300;
  h += Math.pow(endWall, 1.7) * 900;
  const ridge = 1 - Math.abs(2 * valueNoise(x, z, 1500) - 1);
  const detail = valueNoise(x, z, 420) * 0.6 + valueNoise(x, z, 150) * 0.4;
  const crag = valueNoise(x, z, 210) * 0.55 + valueNoise(x, z, 84) * 0.45;
  h += (ridge * ridge * 380 + detail * 110 + crag * 72) * Math.min(1, wall * 2.0 + endWall);
  h += valueNoise(x, z, 260) * 14;                    // gentle floor undulation
  // Flatten the airfield bench and the village terrace into the floor.
  h = blendFlat(h, x, z, RUNWAY.x, RUNWAY.z, 560, 6);
  h = blendFlat(h, x, z, 300, 150, 620, 10);
  h = blendFlat(h, x, z, CARGO_ZONE.x, CARGO_ZONE.z, 300, 8);
  return h;
}
function blendFlat(h, x, z, cx, cz, radius, flatH) {
  const d = Math.hypot(x - cx, z - cz) / radius;
  if (d >= 1) return h;
  const t = d * d * (3 - 2 * d);
  return flatH + (h - flatH) * t;
}

export const RUNWAY = { x: -210, z: 120, length: 980, width: 58, headingDeg: 360, elevation: 6 };
export const CARGO_ZONE = { x: 330, z: 2150, radius: 85 };
export const LAKE = { x: -330, z: 3050, rx: 300, rz: 460 };

// Ring course: five gates threading the valley northward, alternating sides
// so the pilot must bank, climb and descend — never a straight line.
export const RINGS = [
  { x: 30, y: 235, z: 760, r: 58 },
  { x: 300, y: 330, z: 1520, r: 56 },
  { x: -190, y: 420, z: 2280, r: 54 },
  { x: 210, y: 320, z: 3040, r: 52 },
  { x: -40, y: 250, z: 3780, r: 50 },
];

// River centreline: a lazy S down the valley floor, east of the runway.
export function riverCenterX(z) { return 150 + Math.sin(z / 780) * 120 + Math.sin(z / 310) * 34; }

// Village: two clusters of chalets on the east terrace and by the cargo
// meadow. Each house gets a footprint, roof pitch and a warm window seed.
export const HOUSES = buildVillage();
function buildVillage() {
  const rng = makeRng(20261220);
  const houses = [];
  const clusters = [
    { cx: 320, cz: 60, spreadX: 190, spreadZ: 560, count: 46 },
    { cx: 430, cz: 2050, spreadX: 150, spreadZ: 380, count: 26 },
    { cx: -420, cz: -780, spreadX: 130, spreadZ: 300, count: 14 },
  ];
  for (const c of clusters) {
    for (let i = 0; i < c.count; i++) {
      const x = c.cx + (rng() * 2 - 1) * c.spreadX;
      const z = c.cz + (rng() * 2 - 1) * c.spreadZ;
      if (Math.abs(x - riverCenterX(z)) < 55) continue;
      houses.push({
        x, z, w: 16 + rng() * 14, d: 14 + rng() * 12, h: 9 + rng() * 8,
        roof: 5 + rng() * 5, warm: rng(), church: false,
      });
    }
  }
  // One church spire anchors the main village — a landmark to steer by.
  houses.push({ x: 335, z: 210, w: 20, d: 34, h: 26, roof: 30, warm: 0.9, church: true });
  return houses;
}

// Pine forest: dense on the lower slopes and valley edges, thinning with
// altitude, never on the runway bench, river or village terraces.
export const PINES = buildForest();
function buildForest() {
  const rng = makeRng(99173);
  const pines = [];
  for (let i = 0; i < 2600 && pines.length < 1500; i++) {
    const x = (rng() * 2 - 1) * 2400;
    const z = (rng() * 2 - 1) * 4800;
    const h = terrainHeight(x, z);
    if (h > 560 || h < 4) continue;
    if (Math.abs(x - RUNWAY.x) < 150 && Math.abs(z - RUNWAY.z) < 700) continue;
    if (Math.abs(x - riverCenterX(z)) < 60) continue;
    if (Math.hypot(x - 320, z - 60) < 330 || Math.hypot(x - CARGO_ZONE.x, z - CARGO_ZONE.z) < 170) continue;
    const density = 1 - Math.abs(h - 180) / 520;
    if (rng() > density) continue;
    pines.push({ x, z, h, size: 13 + rng() * 15, tint: rng() });
  }
  return pines;
}

// Clouds: layered billboards drifting slowly east, lit pink from below.
export const CLOUDS = buildClouds();
function buildClouds() {
  const rng = makeRng(4242);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() * 2 - 1) * 3200, z: (rng() * 2 - 1) * 5200,
      y: 980 + rng() * 560, w: 340 + rng() * 460, puffs: 5 + (rng() * 4 | 0), seed: rng() * 9,
    });
  }
  return clouds;
}

// Golden-hour palette, shared by world, aircraft and HUD so the whole frame
// sits in one light.
export const PALETTE = {
  skyTop: '#3d4f86', skyMid: '#8296c4', skyGlow: '#f2a56b', horizon: '#ffd9a0',
  haze: [250, 205, 150],
  meadow: [150, 156, 86], meadowDry: [190, 162, 94], forestFloor: [54, 88, 64],
  rock: [98, 94, 122], rockWarm: [126, 104, 108], snow: [253, 240, 228],
  water: [64, 110, 138], waterGlow: [250, 178, 110],
  asphalt: '#33373f', amber: '#ffb454', cream: '#fff3df',
};
