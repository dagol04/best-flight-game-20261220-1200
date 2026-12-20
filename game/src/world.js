// world.js — the Kestrel Ridge valley: deterministic terrain, the home
// runway, target rings, trees, clouds and the three sorties (missions).
// Coordinates: x east, z north, y up, all in metres. Heading 0 = north.

export const RUNWAY = { x: 0, z0: -420, z1: 420, halfWidth: 26, heading: 0 };
export const WORLD_RADIUS = 5200;

function ridge(x, z) {
  // Layered sine ridges make a valley that runs roughly north-south,
  // with higher ground to the east and west shoulders.
  const shoulder = Math.pow(Math.min(1, Math.abs(x) / 2600), 2) * 420;
  const swell = 90 * Math.sin(x * 0.0009 + 1.7) * Math.cos(z * 0.0007 - 0.4);
  const folds = 46 * Math.sin((x + z) * 0.0021) + 28 * Math.sin(z * 0.0037 - x * 0.0016);
  const detail = 9 * Math.sin(x * 0.021) * Math.sin(z * 0.017);
  const far = Math.max(0, (Math.hypot(x, z) - 3400) / 1800) * 260;
  return shoulder + swell + folds + detail + far;
}

export function terrainHeight(x, z) {
  let h = ridge(x, z);
  // Flatten a bench for the airfield so the runway sits on level ground.
  const dx = Math.max(0, Math.abs(x) - 90);
  const dz = Math.max(0, Math.abs(z) - 560);
  const d = Math.hypot(dx, dz);
  const blend = Math.min(1, d / 520);
  const smooth = blend * blend * (3 - 2 * blend);
  h = 18 * (1 - smooth) + h * smooth;
  return Math.max(2, h);
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && z >= RUNWAY.z0 && z <= RUNWAY.z1;
}

export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Scattered pines, farm plots and clouds, generated once from fixed seeds
// so every pilot flies over the same valley.
export function buildScenery() {
  const rnd = seededRandom(20261220);
  const trees = [];
  for (let i = 0; i < 900; i++) {
    const x = (rnd() - 0.5) * 8200;
    const z = (rnd() - 0.5) * 8200;
    if (Math.abs(x) < 150 && Math.abs(z) < 700) continue; // keep the field clear
    const h = terrainHeight(x, z);
    if (h > 330) continue; // no pines above the snowline shoulder
    trees.push({ x, z, h, size: 9 + rnd() * 13, tone: rnd() });
  }
  const farms = [];
  for (let i = 0; i < 46; i++) {
    const x = (rnd() - 0.5) * 3600;
    const z = (rnd() - 0.5) * 5600;
    if (Math.abs(x) < 220 && Math.abs(z) < 800) continue;
    farms.push({ x, z, w: 120 + rnd() * 180, d: 110 + rnd() * 170, rot: rnd() * 0.9 - 0.45, tone: rnd() });
  }
  const clouds = [];
  for (let i = 0; i < 70; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 9000,
      z: (rnd() - 0.5) * 9000,
      y: 520 + rnd() * 420,
      r: 90 + rnd() * 190,
      puffs: 4 + Math.floor(rnd() * 4),
      seed: rnd() * 100,
    });
  }
  const houses = [];
  for (let i = 0; i < 26; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (190 + rnd() * 320);
    const z = -700 + rnd() * 1500;
    houses.push({ x, z, h: terrainHeight(x, z), rot: rnd() * Math.PI, tone: rnd() });
  }
  return { trees, farms, clouds, houses };
}

// A ring is a gate the plane must pass through, in order. `heading` is the
// direction of travel the gate expects, which is how a pass is detected.
function ring(x, y, z, heading, radius = 46) {
  return { x, y, z, heading, radius, passed: false, missed: false };
}

export const MISSIONS = [
  {
    id: "circuit",
    name: "1 · Ridge Circuit",
    brief: "Thread all 8 amber rings around the valley, then land back on runway 36.",
    fuel: 100, par: 210,
    start: { x: 0, y: 240, z: -1500, heading: 0, speed: 62 },
    rings: () => [
      ring(0, 250, -700, 0), ring(420, 300, 150, 0.5), ring(980, 380, 950, 0.9),
      ring(700, 460, 1900, 2.6), ring(-150, 520, 2400, 3.14), ring(-950, 430, 1650, -2.4),
      ring(-1050, 340, 650, -1.2), ring(-420, 280, -350, -0.5),
    ],
  },
  {
    id: "slalom",
    name: "2 · Canyon Slalom",
    brief: "Six low gates hug the river bends. Stay fast, stay low, mind the shoulders.",
    fuel: 78, par: 150,
    start: { x: -300, y: 200, z: -1900, heading: 0.15, speed: 74 },
    rings: () => [
      ring(-180, 190, -1050, 0.1, 40), ring(260, 175, -250, 0.55, 40),
      ring(520, 210, 620, 0.35, 40), ring(120, 185, 1400, -0.5, 40),
      ring(-420, 230, 2050, -0.7, 42), ring(-650, 300, 2900, -0.3, 44),
    ],
  },
  {
    id: "landing",
    name: "3 · Dusk Landing",
    brief: "No rings. You are high, heavy and short on fuel: put her down gently on 36.",
    fuel: 34, par: 120,
    start: { x: 900, y: 640, z: -2600, heading: -0.32, speed: 58 },
    rings: () => [],
  },
];

export function terrainColour(h, slope, checker) {
  // One palette for the whole valley: meadow, field, pine dark, rock, snow.
  if (h > 430) return "#eef3f7";
  if (h > 340) return slope > 0.55 ? "#8d9299" : "#c9d4d8";
  if (h > 250) return slope > 0.6 ? "#7c7f78" : "#5d7a52";
  if (h > 130) return checker ? "#6f9a55" : "#63904c";
  if (h > 55) return checker ? "#86b364" : "#7aa95c";
  return checker ? "#a9c46e" : "#9ab963";
}
