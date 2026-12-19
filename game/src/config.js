// TIRTA — Water-Bomber of the Volcano Lakes.
// Static configuration: the island, its six scoop lakes, twelve named
// fire fronts, four missions, upgrades and difficulty levels. Everything
// here is data; behaviour lives in state.js, drawing in render.js.

export const VIEW = { w: 1280, h: 720 };

// World units are metres. North is -y, east is +x. The island is a
// volcanic cone roughly 4.4 km across, ringed by sea.
export const WORLD = {
  radius: 2300,          // beyond this: open sea
  volcano: { x: 60, y: -760, peak: 540, base: 1080 },
  strip: { x: -760, y: 560, heading: 0.32, length: 620 }, // buoy runway on Danau Tirta
};

// Six scoop lakes. `level` is the water surface elevation; terrain inside
// the ellipse is flattened just below it (see world.js). Skim any of them
// low and slow to fill the belly tank.
export const LAKES = [
  { name: 'Danau Tirta',   x: -760, y: 560,  rx: 520, ry: 380, level: 10,  note: 'home strip · fuel + repairs' },
  { name: 'Danau Kawah',   x: 60,   y: -760, rx: 215, ry: 175, level: 372, note: 'crater lake · thin air, short scoop' },
  { name: 'Danau Sari',    x: 880,  y: 330,  rx: 360, ry: 270, level: 16,  note: 'rice-bowl lake' },
  { name: 'Danau Lintang', x: -1080, y: -300, rx: 330, ry: 250, level: 22, note: 'west pine shore' },
  { name: 'Danau Embun',   x: 760,  y: -1080, rx: 300, ry: 230, level: 48, note: 'mist lake, high valley' },
  { name: 'Danau Segara',  x: 260,  y: 1180, rx: 430, ry: 300, level: 8,   note: 'south lagoon' },
];

// Twelve named fire fronts. Each mission lights a subset; intensity grows
// and spreads toward its village if left alone.
export const FIRES = [
  { name: 'Pine Ridge Front',    x: -420, y: -60,   village: 'Kampung Pinus' },
  { name: 'Terrace Edge Fire',   x: 330,  y: 210,   village: 'Sawah Lestari' },
  { name: 'Crater Shoulder Burn',x: -330, y: -980,  village: 'Pos Kawah' },
  { name: 'Sari Shore Fire',     x: 620,  y: 90,    village: 'Tepi Sari' },
  { name: 'Lintang Timber Fire', x: -880, y: -620,  village: 'Hutan Lintang' },
  { name: 'Embun Valley Fire',   x: 520,  y: -820,  village: 'Lembah Embun' },
  { name: 'South Grove Fire',    x: -120, y: 980,   village: 'Kebun Selatan' },
  { name: 'Segara Dune Fire',    x: 640,  y: 1010,  village: 'Pesisir Segara' },
  { name: 'North Slope Fire',    x: 240,  y: -1420, village: 'Lereng Utara' },
  { name: 'Coffee Slope Fire',   x: -640, y: 180,   village: 'Kebun Kopi' },
  { name: 'East Ridge Fire',     x: 1180, y: -420,  village: 'Punggung Timur' },
  { name: 'Monsoon Wall Fire',   x: 90,   y: -380,  village: 'Kaki Gunung' },
];

// Four missions of rising wind, fire count and spread rate.
export const MISSIONS = [
  { name: 'Mission 1 · First Smoke over Pinus', fires: [0, 1, 9],        wind: 4,  gust: 3,  spread: 0.3, brief: 'Three fronts in the home valleys. Scoop Danau Tirta, learn the drop.' },
  { name: 'Mission 2 · The Rice Bowl Burns',    fires: [3, 6, 7, 1],     wind: 8,  gust: 6,  spread: 0.42,  brief: 'Four fronts around Danau Sari and the south groves. Watch the crosswind.' },
  { name: 'Mission 3 · High Lakes, Thin Air',   fires: [2, 4, 5, 8, 10], wind: 12, gust: 9,  spread: 0.55, brief: 'Five fronts on the volcano shoulders. The crater lake is close — and high.' },
  { name: 'Mission 4 · The Monsoon Wall',       fires: [11, 2, 5, 0, 3, 10], wind: 17, gust: 14, spread: 0.7, brief: 'Six fronts, one wall of fire under the crater. Hold the island until the rain.' },
];

// Between missions the ground crew offers one of three refits.
export const UPGRADES = [
  { id: 'tank',   name: 'Belly Tank XL',   desc: '+45% water per scoop. Bigger splash, fewer trips.' },
  { id: 'engine', name: 'Monsoon Engine',  desc: '+18% thrust and climb. Punch through gusts.' },
  { id: 'hull',   name: 'Riveted Hull',    desc: '+40 hull, repaired free. Forgives hard water.' },
  { id: 'scoop',  name: 'Ram Scoops',      desc: 'Tank fills 70% faster at skim height.' },
  { id: 'sight',  name: 'Drift Sight',     desc: 'Drop reticle predicts wind drift exactly.' },
  { id: 'crew',   name: 'Village Crew',    desc: 'Refuel + repair twice as fast on the strip.' },
];

export const DIFFICULTIES = [
  { id: 'calm',    name: 'Calm Season',  spreadMul: 0.7,  windMul: 0.7,  fuelMul: 0.75, scoreMul: 1 },
  { id: 'standard',name: 'Fire Season',  spreadMul: 1.0,  windMul: 1.0,  fuelMul: 1.0,  scoreMul: 1.5 },
  { id: 'monsoon', name: 'Monsoon Fury', spreadMul: 1.35, windMul: 1.35, fuelMul: 1.25, scoreMul: 2.2 },
];

export const PLANE = {
  name: 'TIRTA-1 “Kakatua”',
  tankMax: 100,        // hectolitres of lake water
  fuelMax: 100,
  hullMax: 100,
  stallKnots: 62,
  maxKnots: 178,
};
