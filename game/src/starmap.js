// starmap.js — the Drift itself: six seeded star systems, fourteen survey
// sites, parallax stars, nebulae and the drifting asteroid field. The map is
// fixed per run: the same seed always builds the same Drift, so screenshots
// reproduce and the cover always shows the same opening view.

// A small deterministic RNG (mulberry32) so the map never changes between loads.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORLD_WIDTH = 6400;
export const WORLD_HEIGHT = 4400;

// Every survey site: its system, kind, palette, position, scan radius and
// what it yields. Meridian Station (home base) is not a survey site.
export const SITES = [
  { id: 'vesta-rock', name: 'Vesta Rock', system: 'Meridian', kind: 'rocky planet',
    x: 2900, y: 1950, radius: 46, palette: '#c98a4b',
    resources: { alloy: 9, he3: 4 },
    blurb: 'A pockmarked rock with veins of raw alloy.',
    quip: 'Geology note: it is a rock. A very honest rock.' },
  { id: 'cinder-flats', name: 'Cinder Flats', system: 'Meridian', kind: 'desert world',
    x: 3560, y: 2520, radius: 58, palette: '#d9a441',
    resources: { alloy: 7, ice: 3 },
    blurb: 'Amber dunes under a thin, tired sky.',
    quip: 'Sand. Everywhere. The vents will never forgive me.' },
  { id: 'glace-moon', name: 'Glace Moon', system: 'Halcyon', kind: 'ice moon',
    x: 1250, y: 950, radius: 42, palette: '#7fd4d9',
    resources: { ice: 14, he3: 2 },
    blurb: 'A frozen ocean moon, cracked like old glass.',
    quip: 'Cold. Very cold. Ten out of ten, would freeze again.' },
  { id: 'pale-shelf', name: 'Pale Shelf', system: 'Halcyon', kind: 'ice moon',
    x: 1780, y: 1380, radius: 36, palette: '#a8e6e2',
    resources: { ice: 11, xeno: 1 },
    blurb: 'Pale ice shelves over a black, silent sea.',
    quip: 'Something glints under the ice. Probably not a monster.' },
  { id: 'vyra-prime', name: 'Vyra Prime', system: 'Vyra', kind: 'gas giant',
    x: 5000, y: 1200, radius: 92, palette: '#9b7ede',
    resources: { he3: 16, alloy: 2 },
    blurb: 'A violet giant breathing helium-3 into the dark.',
    quip: 'The storms down there have names. I gave them names.' },
  { id: 'vyra-ring', name: 'Vyra Ring', system: 'Vyra', kind: 'ring system',
    x: 5170, y: 1030, radius: 30, palette: '#c3a6f2',
    resources: { ice: 8, alloy: 6 },
    blurb: 'A bright ring of ice and old, patient debris.',
    quip: 'Pretty. Also full of rocks that want to meet the hull.' },
  { id: 'storm-eye', name: 'Storm Eye', system: 'Vyra', kind: 'gas giant storm',
    x: 4840, y: 1460, radius: 40, palette: '#7a5cc9',
    resources: { he3: 10, xeno: 2 },
    blurb: 'A storm wider than a moon, spinning for centuries.',
    quip: 'It watched me back. Logging that as "weather".' },
  { id: 'derelict-9', name: 'Derelict Kestrel-9', system: 'Rust', kind: 'derelict station',
    x: 1050, y: 3150, radius: 44, palette: '#b0553a',
    resources: { alloy: 12, xeno: 1 },
    blurb: 'A dead station, her lights still on in one corridor.',
    quip: 'Her log ends mid-sentence. Mine will not.' },
  { id: 'scrap-field', name: 'Scrap Field', system: 'Rust', kind: 'asteroid field',
    x: 1480, y: 3520, radius: 70, palette: '#8a6a55',
    resources: { alloy: 10, ice: 4 },
    blurb: 'A slow tumble of wreckage and raw metal.',
    quip: 'Docking with a rock is not docking. Noted.' },
  { id: 'ember-giant', name: 'Ember Giant', system: 'Ember', kind: 'red giant',
    x: 4900, y: 3300, radius: 130, palette: '#e05a2e',
    resources: { he3: 12, xeno: 1 },
    blurb: 'A dying red giant, generous and far too warm.',
    quip: 'Scanned from a respectful distance. Very respectful.' },
  { id: 'ashen-cinder', name: 'Ashen Cinder', system: 'Ember', kind: 'rocky planet',
    x: 4580, y: 3030, radius: 40, palette: '#7a4a3a',
    resources: { alloy: 8, he3: 5 },
    blurb: 'A scorched cinder world, still warm from its sun.',
    quip: 'The ground crunches like burnt toast. Charming.' },
  { id: 'the-anomaly', name: 'The Anomaly', system: 'Veil', kind: 'anomaly',
    x: 3200, y: 3900, radius: 34, palette: '#e8e6ff',
    resources: { xeno: 6, he3: 3 },
    blurb: 'It does not behave like the others. It hums.',
    quip: 'It hummed my name. I am choosing to find that flattering.' },
  { id: 'hollow-signal', name: 'Hollow Signal', system: 'Veil', kind: 'signal source',
    x: 2920, y: 3640, radius: 28, palette: '#b9b3e8',
    resources: { xeno: 3, alloy: 4 },
    blurb: 'A repeating signal from nothing at all.',
    quip: 'It says hello in a language I almost remember.' },
  { id: 'quiet-garden', name: 'Quiet Garden', system: 'Veil', kind: 'garden world',
    x: 3520, y: 4120, radius: 52, palette: '#8fd0a0',
    resources: { ice: 9, xeno: 2 },
    blurb: 'A green world that should not be here. It is.',
    quip: 'Grass. Actual grass. I sat down for a minute.' },
];

export const SYSTEMS = [
  { name: 'Meridian', x: 3200, y: 2200, starRadius: 60, color: '#ffb347', glow: '#ff9a2e' },
  { name: 'Halcyon', x: 1500, y: 1100, starRadius: 48, color: '#8fe3e0', glow: '#4fc9c4' },
  { name: 'Vyra', x: 5000, y: 1200, starRadius: 55, color: '#b79cff', glow: '#8a63e8' },
  { name: 'Rust', x: 1200, y: 3300, starRadius: 44, color: '#e0784f', glow: '#b0553a' },
  { name: 'Ember', x: 4900, y: 3300, starRadius: 150, color: '#ff6a35', glow: '#d63d12' },
  { name: 'Veil', x: 3200, y: 3900, starRadius: 40, color: '#e8e6ff', glow: '#9a94e8' },
];

// Meridian Station, the home base. Docking happens here, not at a survey site.
export const STATION = { x: 3200, y: 1880, radius: 34, dockRadius: 130 };

export const RESOURCE_NAMES = {
  he3: 'Helium-3',
  ice: 'Water Ice',
  alloy: 'Alloys',
  xeno: 'Xenocrystals',
};

export const RESOURCE_COLORS = {
  he3: '#ffd75e',
  ice: '#7fd4d9',
  alloy: '#d8b48a',
  xeno: '#c3a6f2',
};

// Build the decorative layers of the map from the fixed seed.
export function buildStarMap(seed) {
  const rng = makeRng(seed);
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [260, 170, 90][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: rng() * WORLD_WIDTH,
        y: rng() * WORLD_HEIGHT,
        r: 0.5 + rng() * (1.6 - layer * 0.4),
        layer,
        tw: rng() * Math.PI * 2,
      });
    }
  }
  const nebulae = [];
  const nebulaColors = ['#2a1e5e', '#123a4a', '#4a2a3a', '#1e3a2a', '#3a2a12'];
  for (let i = 0; i < 14; i += 1) {
    nebulae.push({
      x: rng() * WORLD_WIDTH,
      y: rng() * WORLD_HEIGHT,
      r: 260 + rng() * 420,
      color: nebulaColors[i % nebulaColors.length],
    });
  }
  // The Scrap Field's tumbling rocks, seeded and slow.
  const field = SITES.find((s) => s.id === 'scrap-field');
  const asteroids = [];
  for (let i = 0; i < 26; i += 1) {
    const a = rng() * Math.PI * 2;
    const d = rng() * (field.radius + 90);
    asteroids.push({
      x: field.x + Math.cos(a) * d,
      y: field.y + Math.sin(a) * d,
      r: 6 + rng() * 14,
      vx: (rng() - 0.5) * 6,
      vy: (rng() - 0.5) * 6,
      rot: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 0.4,
    });
  }
  return { seed, stars, nebulae, asteroids };
}

export function surveyPercent(scannedCount) {
  return Math.round((scannedCount / SITES.length) * 100);
}

export function nearestSite(x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const site of SITES) {
    const d = Math.hypot(site.x - x, site.y - y) - site.radius;
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}
