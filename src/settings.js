// Runtime settings. Two systems to compare, each a set of physical inputs the side panel edits; everything the sky
// does is derived from them in physics.js. Build-time values (heights, lake levels, zones) are in pipeline/config.json.
import { R_MOON_KM, orbitKmFor, M_EARTH, massOf, siderealFromSolar } from './physics.js';

export const MOON_R_KM = R_MOON_KM;          // Earth's Moon, the ruler for both Kiros moons (canon: one half, one a third of it)
export const MOON_TEXTURES = ['moon_21.jpg', 'moon_34.jpg'];

// View 1: Kiros at Earth size with its two canon moons. Moon sizes are canon; distances and tilts are proposed.
export const KIROS_DEFAULTS = {
  kirosRadiusKm: 6371, kirosDensity: 5.51, dayHours: 24, tiltDeg: 23, yearDays: 365.25,
  moons: [
    { radiusKm: MOON_R_KM / 2, distKm: 200000, incl: 5, density: 3.34 },
    { radiusKm: MOON_R_KM / 3, distKm: 320000, incl: 9, density: 3.34 }
  ]
};

// View 2: Wurth, a large planet, with Kiros (Moon-sized, as in option A) as its one moon. All proposed. The default
// orbit is the distance where a tidally locked Kiros keeps a 24-hour day.
function wurthDefaults() {
  const p = { wurthPreset: 'jupiter', wurthRadiusKm: 69911, wurthMassEarth: 317.8, wurthLook: 'gas', wurthSpinH: 9.9, tiltDeg: 23,
    kirosRadiusKm: 1692.7, kirosDensity: 5.51, locked: true, dayHours: 24, subLon: 0, yearDays: 365.25 };
  p.distKm = Math.round(orbitKmFor(siderealFromSolar(24, p.yearDays * 24), p.wurthMassEarth * M_EARTH + massOf(p.kirosRadiusKm, p.kirosDensity)));
  return p;
}
export const WURTH_DEFAULTS = wurthDefaults();

export const defaults = {
  view: 'kiros',          // 'kiros' (Earth-sized, two moons) or 'wurth' (Kiros as Wurth's moon)
  sys: { kiros: structuredClone(KIROS_DEFAULTS), wurth: structuredClone(WURTH_DEFAULTS) },
  relief: 1,              // 1 = true heights
  hour: 10.5,             // local time at the prime meridian (through the middle of the cluster); 24 = one local day
  season: 0.25,           // 0 = spring equinox, 0.25 = summer solstice (north)
  clock: true,            // let time pass
  clockRate: 240,         // simulated seconds per real second (one Earth day in six minutes)
  atmo: 1.0,              // atmosphere thickness multiplier (visual)
  clouds: true,
  moons: true,
  detail: true,           // fractal detail below the data resolution (about 50 m per sample)
  quality: 1.0            // LOD budget multiplier
};

const KEY = 'kiros.settings.v2';
const listeners = new Set();

function load() {
  let s = structuredClone(defaults);
  try {
    const j = localStorage.getItem(KEY);
    if (j) { const o = JSON.parse(j); s = { ...s, ...o, sys: { kiros: { ...s.sys.kiros, ...o.sys?.kiros }, wurth: { ...s.sys.wurth, ...o.sys?.wurth } } }; }
  } catch {}
  const q = new URLSearchParams(location.search);
  if (q.get('view') === 'kiros' || q.get('view') === 'wurth') s.view = q.get('view');
  if (q.has('hour')) s.hour = +q.get('hour');
  if (q.has('season')) s.season = +q.get('season');
  return s;
}

export const settings = load();

function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} }
export function set(patch) {
  Object.assign(settings, patch); save();
  for (const fn of listeners) fn(settings, patch);
}
// change one physical input of the current system
export function setSys(patch) {
  Object.assign(settings.sys[settings.view], patch); save();
  for (const fn of listeners) fn(settings, { sys: patch });
}
export function resetSys() { settings.sys[settings.view] = structuredClone(settings.view === 'kiros' ? KIROS_DEFAULTS : WURTH_DEFAULTS); save(); for (const fn of listeners) fn(settings, { sys: {} }); }

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function sys() { return settings.sys[settings.view]; }

// The air: the small world gets a taller, denser column (proposed; the gods keep it in place), Earth size Earth's.
export function airFor(radiusKm) {
  const t = Math.min(1, Math.max(0, (radiusKm - 1692.7) / (6371 - 1692.7)));
  return { thickness: 1.25 - 0.25 * t, density: 1.1 - 0.1 * t };
}
