// The island itself: elevation field, terrain classification, and the
// pre-placed scenery (pine forest, villages, terrace contour anchors,
// strip buoys). Pure functions of position — the renderer samples this
// field as a projected mesh, the simulation samples it for ground height.

import { LAKES, WORLD } from './config.js';
import { makeNoise, makeRng, clamp, lerp } from './random.js';

const hills = makeNoise(1337);
const detail = makeNoise(7331);
const mask = makeNoise(4242);

// Elevation in metres at world (x, y). Volcano cone with a crater dip,
// island mound falling to sea, rolling hills, and six lake basins
// flattened just below their water level.
export function elevation(x, y) {
  const v = WORLD.volcano;
  const dv = Math.hypot(x - v.x, y - v.y);
  // Cone with concave flanks; crater bowl inside 210 m.
  let e = v.peak * Math.pow(clamp(1 - dv / v.base, 0, 1), 1.85);
  if (dv < 240) e -= (240 - dv) * 0.3;                    // crater dip
  const dIsland = Math.hypot(x, y + 120);
  e += 95 * Math.pow(clamp(1 - dIsland / WORLD.radius, 0, 1), 1.3); // island mound
  e += (hills(x / 620, y / 620) - 0.5) * 74;               // rolling hills
  e += (detail(x / 190, y / 190) - 0.5) * 17;              // detail
  // Coast: fade everything under the sea past the shoreline wobble.
  const shore = WORLD.radius * (0.9 + 0.14 * hills(x / 900 + 9, y / 900));
  if (dIsland > shore) e = lerp(e, -6, clamp((dIsland - shore) / 260, 0, 1));
  // Lake basins: blend toward just below water level inside the ellipse.
  for (const lake of LAKES) {
    const q = ((x - lake.x) / lake.rx) ** 2 + ((y - lake.y) / lake.ry) ** 2;
    if (q < 1.44) {
      const t = clamp((1.2 - Math.sqrt(q)) / 0.45, 0, 1);
      e = lerp(e, lake.level - 4, t * t * (3 - 2 * t));
    }
  }
  return e;
}

// Which lake (if any) covers this point, and how deep inside it is.
export function lakeAt(x, y) {
  for (const lake of LAKES) {
    const q = ((x - lake.x) / lake.rx) ** 2 + ((y - lake.y) / lake.ry) ** 2;
    if (q < 0.92) return lake;
  }
  return null;
}

export const isSea = (x, y) => elevation(x, y) < 1.5 && !lakeAt(x, y);

// Terrain kind for colouring. Rice terraces occupy the gentle, wet
// south-eastern slopes; pine forest the high ground; ash near the crater.
export function terrainKind(x, y, e) {
  const lake = lakeAt(x, y);
  if (lake && e < lake.level + 1) return 'lake';
  if (e < 1.5) return 'sea';
  if (e < 7) return 'sand';
  const dv = Math.hypot(x - WORLD.volcano.x, y - WORLD.volcano.y);
  if (e > 330 || (dv < 330 && e > 260)) return 'ash';
  if (e > 250) return 'rock';
  const terraceMask = mask(x / 520 + 3, y / 520);
  if (e > 12 && e < 165 && terraceMask > 0.44 && y > -700) return 'terrace';
  if (e > 55 && mask(x / 380, y / 380 + 7) > 0.42) return 'forest';
  if (e > 130) return 'forest';
  return 'grass';
}

// Colour for a terrain sample. Terrace bands quantise elevation into
// flooded steps — the contour lines the eye reads as rice terraces.
// `shade` (0..1) is a cheap slope light from the mesh.
export function terrainColor(x, y, e, shade) {
  const kind = terrainKind(x, y, e);
  let r, g, b;
  switch (kind) {
    case 'sea':    [r, g, b] = [26, 110, 138]; break;
    case 'lake':   [r, g, b] = [44, 158, 178]; break;
    case 'sand':   [r, g, b] = [226, 205, 150]; break;
    case 'ash':    [r, g, b] = [122, 104, 96]; break;
    case 'rock':   [r, g, b] = [128, 116, 104]; break;
    case 'forest': [r, g, b] = [42, 108, 60]; break;
    case 'grass':  [r, g, b] = [104, 168, 74]; break;
    case 'terrace': {
      const band = Math.floor(e / 7);
      const flooded = band % 3 === 0;
      [r, g, b] = flooded ? [96, 190, 170] : band % 2 ? [122, 196, 84] : [84, 172, 66];
      // Dark contour lip at each step edge.
      if (e / 7 - band < 0.16) { r *= 0.62; g *= 0.72; b *= 0.6; }
      break;
    }
    default: [r, g, b] = [100, 160, 80];
  }
  // Speckle so big flat quads still read as ground, not plastic.
  const sp = 0.92 + detail(x / 60, y / 60) * 0.16;
  const s = shade * sp;
  return `rgb(${Math.round(r * s)},${Math.round(g * s)},${Math.round(b * s)})`;
}

// ---- Pre-placed scenery (seeded, identical every load) ----------------

function scatter(count, accept) {
  const rng = makeRng(20261219);
  const out = [];
  let guard = count * 40;
  while (out.length < count && guard-- > 0) {
    const x = (rng() * 2 - 1) * 2150;
    const y = (rng() * 2 - 1) * 2150 - 100;
    const e = elevation(x, y);
    const item = accept(x, y, e, rng);
    if (item) out.push(item);
  }
  return out;
}

// Pine forest: dark cones on the high ground and around the lakes.
export const TREES = scatter(1500, (x, y, e, rng) => {
  const kind = terrainKind(x, y, e);
  if (kind !== 'forest' && !(kind === 'grass' && rng() < 0.25)) return null;
  return { x, y, e, s: 0.8 + rng() * 0.9, hue: rng() };
});

// Villages: clusters of roofed houses near the fire fronts they threaten.
const VILLAGE_SITES = [
  { x: -300, y: 60 }, { x: 430, y: 330 }, { x: 700, y: 200 }, { x: -760, y: -520 },
  { x: 620, y: -700 }, { x: -40, y: 1080 }, { x: 760, y: 1120 }, { x: -540, y: 300 },
  { x: 1080, y: -300 }, { x: 180, y: -260 },
];
export const HOUSES = (() => {
  const rng = makeRng(777);
  const out = [];
  for (const site of VILLAGE_SITES) {
    const n = 9 + Math.floor(rng() * 7);
    for (let i = 0; i < n; i++) {
      const x = site.x + (rng() - 0.5) * 260;
      const y = site.y + (rng() - 0.5) * 200;
      const e = elevation(x, y);
      if (e < 6 || e > 185 || lakeAt(x, y)) continue;
      out.push({ x, y, e, s: 0.8 + rng() * 0.7, roof: rng(), rot: rng() * Math.PI });
    }
  }
  return out;
})();

// Buoy runway on Danau Tirta: two lines of orange floats marking the
// refuel / repair strip, plus a jetty and fuel drums at the south end.
export const BUOYS = (() => {
  const s = WORLD.strip;
  const fx = Math.sin(s.heading), fy = -Math.cos(s.heading);
  const rx = Math.cos(s.heading), ry = Math.sin(s.heading);
  const out = [];
  for (let i = 0; i <= 8; i++) {
    const along = -s.length / 2 + (i / 8) * s.length;
    for (const side of [-46, 46]) {
      out.push({ x: s.x + fx * along + rx * side, y: s.y + fy * along + ry * side });
    }
  }
  return out;
})();

// Smoke vent on the crater rim — the volcano breathes all game.
export const VENT = { x: WORLD.volcano.x + 40, y: WORLD.volcano.y - 30, e: 404 };
