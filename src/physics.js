// The physics behind the two systems. Everything the sky does comes from these numbers: Kepler's third law for orbit
// periods, Roche and Hill limits for what can orbit where, equilibrium tides, apparent sizes, eclipse geometry and the
// tidal locking timescale. SI units inside; km, hours, days and g/cm³ at the edges.

export const G = 6.674e-11;
export const M_SUN = 1.989e30, R_SUN_KM = 696000, AU_KM = 1.496e8;
export const M_EARTH = 5.972e24, R_EARTH_KM = 6371;
export const M_MOON = 7.342e22, R_MOON_KM = 1737.4, MOON_DIST_KM = 384400;
export const MOON_ANG_DEG = 2 * Math.asin(R_MOON_KM / MOON_DIST_KM) * 180 / Math.PI;     // 0.52°
const DEG = 180 / Math.PI;

export const massOf = (rKm, rho) => 4 / 3 * Math.PI * (rKm * 1e3) ** 3 * rho * 1000;   // rho in g/cm³
export const densityOf = (rKm, m) => m / (4 / 3 * Math.PI * (rKm * 1e3) ** 3) / 1000;
export const gravityG = (rKm, m) => G * m / (rKm * 1e3) ** 2 / 9.80665;
export const escapeKmS = (rKm, m) => Math.sqrt(2 * G * m / (rKm * 1e3)) / 1000;
export const periodH = (aKm, mTotal) => 2 * Math.PI * Math.sqrt((aKm * 1e3) ** 3 / (G * mTotal)) / 3600;
export const orbitKmFor = (pH, mTotal) => Math.cbrt(G * mTotal * (pH * 3600 / (2 * Math.PI)) ** 2) / 1000;
export const angDiamDeg = (rKm, dKm) => 2 * Math.asin(Math.min(1, rKm / dKm)) * DEG;
// fluid (a soft, molten or rubble body) and rigid Roche limits of a satellite of density rhoS around a primary
export const rocheKm = (rPKm, rhoP, rhoS) => ({ fluid: 2.44 * rPKm * Math.cbrt(rhoP / rhoS), rigid: 1.26 * rPKm * Math.cbrt(rhoP / rhoS) });
export const hillKm = (aSunKm, m) => aSunKm * Math.cbrt(m / (3 * M_SUN));
// equilibrium tide height raised on a body (mass mB, radius rB) by a perturber (mP) at distance d. Earth's Moon: 0.36 m
export const tideM = (mP, mB, rBKm, dKm) => (mP / mB) * (rBKm * 1e3) ** 4 / (dKm * 1e3) ** 3;
// years for a satellite (mS, rS) spinning at an initial 12 h to lock to its primary (mP) at distance a. Q = 100,
// k2 = 0.3 for rock; an order of magnitude at best, but it tells "days" from "never".
export function lockYears(mS, rSKm, mP, aKm, Q = 100, k2 = 0.3) {
  const w = 2 * Math.PI / (12 * 3600), a = aKm * 1e3, r = rSKm * 1e3, I = 0.4 * mS * r * r;
  return w * a ** 6 * I * Q / (3 * G * mP * mP * k2 * r ** 5) / 3.156e7;
}
// solar day from a sidereal spin and the year, and back (prograde spin)
export const solarFromSidereal = (pH, yearH) => 1 / (1 / pH - 1 / yearH);
export const siderealFromSolar = (dH, yearH) => 1 / (1 / dH + 1 / yearH);
// the planet's distance from a Sun-like star for a given year length
export const sunDistKm = yearDays => Math.cbrt(G * M_SUN * (yearDays * 86400 / (2 * Math.PI)) ** 2) / 1000;
// share of the year in which eclipses can happen, given the angle within which a body must pass the sun (limitDeg) and
// the tilt between its orbit and the sun's path (inclDeg). 1 = every orbit.
export function eclipseYearShare(limitDeg, inclDeg) {
  const s = Math.sin(limitDeg / DEG) / Math.sin(Math.max(inclDeg, 1e-6) / DEG);
  return s >= 1 ? 1 : 2 * Math.asin(s) / Math.PI;
}

// near small-number resonances between two periods (like Io, Europa and Ganymede's 1:2:4)
export function resonance(p1, p2) {
  const r = Math.max(p1, p2) / Math.min(p1, p2);
  for (const [a, b] of [[2, 1], [3, 2], [3, 1], [4, 3], [5, 3], [5, 2], [4, 1], [1, 1]]) if (Math.abs(r - a / b) / (a / b) < 0.02) return `${a}:${b}`;
  return null;
}

const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
export function fmtH(h) {
  if (h < 48) return `${fmt(h, 1)} h`;
  return `${fmt(h / 24, h / 24 < 10 ? 1 : 0)} days`;
}
function fmtYears(y) {
  if (y < 1 / 365) return 'hours';
  if (y < 1) return `${fmt(y * 365, 0)} days`;
  if (y < 1e3) return `${fmt(y, 0)} years`;
  if (y < 1e6) return `${fmt(y / 1e3, 0)} thousand years`;
  if (y < 1e9) return `${fmt(y / 1e6, 0)} million years`;
  return `${fmt(y / 1e9, 1)} billion years`;
}
function fmtTide(m) { return m < 1 ? `${fmt(m * 100, 0)} cm` : m < 1000 ? `${fmt(m, m < 10 ? 1 : 0)} m` : `${fmt(m / 1000, 1)} km`; }
function fmtTimes(x) { return x >= 100 ? `${fmt(x, 0)}×` : x >= 10 ? `${fmt(x, 0)}×` : x >= 0.1 ? `${fmt(x, 2)}×` : `${fmt(x, 3)}×`; }

// Sun and year, shared by both systems
function sunFacts(yearDays) {
  const aKm = sunDistKm(yearDays);
  return { aKm, au: aKm / AU_KM, angR: Math.asin(R_SUN_KM / aKm), angDeg: angDiamDeg(R_SUN_KM, aKm), light: (AU_KM / aKm) ** 2 };
}
// a full moon-like body's brightness relative to our full Moon (albedo 0.12)
const fullBright = (rKm, dKm, albedo, sunLight) => (albedo / 0.12) * (rKm / R_MOON_KM) ** 2 * (MOON_DIST_KM / dKm) ** 2 * sunLight;

// --- Kiros as the planet, with two moons ---------------------------------------------------------------------
export function deriveKiros(p) {
  const out = { rows: [], bodies: [] };
  const R = p.kirosRadiusKm, M = massOf(R, p.kirosDensity), yearH = p.yearDays * 24, sun = sunFacts(p.yearDays);
  const hill = hillKm(sun.aKm, M);
  out.kiros = { radiusKm: R, mass: M, g: gravityG(R, M), atmosphere: true };
  out.sun = sun;
  out.solarDayH = p.dayHours; out.siderealDayH = siderealFromSolar(p.dayHours, yearH);
  out.tiltDeg = p.tiltDeg; out.yearDays = p.yearDays;
  const S = (section, label, value, level = 'ok', note = '') => out.rows.push({ section, label, value, level, note });
  const esc = escapeKmS(R, M);
  S('Kiros', 'Mass', `${fmt(M / M_EARTH, 2)} Earths`);
  S('Kiros', 'Surface gravity', `${fmt(out.kiros.g, 2)} g`);
  S('Kiros', 'Escape speed', `${fmt(esc, 1)} km/s`, esc < 5 ? 'warn' : 'ok', esc < 5 ? 'too low to hold air for long on its own' : '');
  S('Kiros', 'Day (noon to noon)', fmtH(p.dayHours));
  S('Kiros', 'Spin, against the stars', fmtH(out.siderealDayH));
  S('Sun', 'Distance from a Sun-like star', `${fmt(sun.au, 2)} AU`);
  S('Sun', 'Sunlight', `${fmt(sun.light * 100, 0)}% of Earth's`, sun.light > 1.6 || sun.light < 0.5 ? 'warn' : 'ok', sun.light > 1.6 ? 'hotter than Venus gets at the edge' : sun.light < 0.5 ? 'colder than Mars-ward of Earth' : '');
  S('Sun', 'Sun in the sky', `${fmt(sun.angDeg, 2)}° wide`);
  S('Sun', 'Seasons', `sun swings ±${fmt(p.tiltDeg, 0)}° over the year`);

  p.moons.forEach((m, i) => {
    const name = i === 0 ? 'Larger moon' : 'Smaller moon';
    const mm = massOf(m.radiusKm, m.density), d = m.distKm;
    const P = periodH(d, M + mm);
    const synodic = 1 / (1 / P - 1 / yearH);
    const roche = rocheKm(R, p.kirosDensity, m.density);
    const ang = angDiamDeg(m.radiusKm, d);
    const bright = fullBright(m.radiusKm, d, 0.12, sun.light);
    const tide = tideM(mm, M, R, d);
    // eclipse limits: the moon must pass within this angle of the sun's center (seen from somewhere on Kiros)
    const par = Math.asin(R / d) * DEG, sunR = sun.angDeg / 2;
    const solarLim = ang / 2 + sunR + par;
    const umbra = par - sunR;                                  // Kiros's shadow at the moon's distance, as an angle
    const lunarLim = umbra + ang / 2;
    const solarShare = eclipseYearShare(solarLim, m.incl);
    const monthsPerYear = yearH / synodic;
    const solarPerYear = solarShare * monthsPerYear;            // expected count: new moons that fall inside an eclipse season
    const lunarPerYear = lunarLim > 0 ? Math.min(monthsPerYear, eclipseYearShare(lunarLim, m.incl) * monthsPerYear) : 0;
    const lock = lockYears(mm, m.radiusKm, M, d);
    out.bodies.push({ name, radiusKm: m.radiusKm, distKm: d, periodH: P, inclDeg: m.incl, mass: mm, bright, angDeg: ang, density: m.density });
    S(name, 'Orbit', `${fmtH(P)} (${fmt(P / p.dayHours, 1)} Kiros days)`, P < out.siderealDayH ? 'warn' : 'ok',
      P < out.siderealDayH ? 'circles faster than Kiros turns: rises in the west, and tides drag it inward until it breaks up' : '');
    S(name, 'New moon to new moon', `${fmt(synodic / p.dayHours, 1)} Kiros days`);
    S(name, 'Size in the sky', `${fmt(ang, 2)}° (${fmtTimes(ang / MOON_ANG_DEG)} our Moon)`);
    S(name, 'Full moon brightness', `${fmtTimes(bright)} our full Moon`);
    S(name, 'Tide it raises', `${fmtTide(tide)} (${fmtTimes(tide / 0.36)} our Moon's)`, tide > 20 ? 'warn' : 'ok', tide > 20 ? 'coasts flood and drain every tide' : '');
    const nf = n => fmt(n, n < 10 ? 1 : 0);
    S(name, 'Solar eclipses', ang >= sun.angDeg ? `total, ~${nf(solarPerYear)} a year somewhere` : `ring-shaped only (too small to cover the sun), ~${nf(solarPerYear)} a year`);
    S(name, 'Lunar eclipses', lunarPerYear > 0 ? `~${nf(lunarPerYear)} a year, red in Kiros's shadow` : 'none (too far for the shadow to reach)');
    S(name, 'Keeps one face to Kiros', `after about ${fmtYears(lock)}`);
    if (d < roche.rigid) S(name, 'Roche limit', `inside ${fmt(roche.rigid)} km`, 'bad', 'tidal pull would tear it apart into a ring');
    else if (d < roche.fluid) S(name, 'Roche limit', `between ${fmt(roche.rigid)} and ${fmt(roche.fluid)} km`, 'warn', 'only solid rock survives this close');
    else S(name, 'Roche limit', `safe (limit ${fmt(roche.fluid)} km)`);
    if (d > 0.49 * hill) S(name, 'Held by Kiros?', `no: past ${fmt(0.49 * hill)} km`, 'bad', 'the sun would pull it away');
    else S(name, 'Held by Kiros?', `yes (stable to ${fmt(0.49 * hill)} km)`, d > 0.33 * hill ? 'warn' : 'ok', d > 0.33 * hill ? 'near the edge; the sun stretches its orbit' : '');
  });
  if (p.moons.length === 2) {
    const [a, b] = out.bodies, aMid = (a.distKm + b.distKm) / 2;
    const rH = Math.cbrt((a.mass + b.mass) / (3 * M)) * aMid, gap = Math.abs(a.distKm - b.distKm) / rH;
    const res = resonance(a.periodH, b.periodH);
    S('Both moons', 'Spacing', `${fmt(gap, 1)} mutual Hill radii`, gap < 3.5 ? 'bad' : gap < 8 ? 'warn' : 'ok',
      gap < 3.5 ? 'too close: they would scatter or collide' : gap < 8 ? 'close enough to tug each other\'s orbits' : 'far enough apart to stay put');
    S('Both moons', 'Period ratio', `${fmt(Math.max(a.periodH, b.periodH) / Math.min(a.periodH, b.periodH), 2)}${res ? ` (near ${res} resonance)` : ''}`, 'ok',
      res ? 'they line up at the same places again and again' : '');
  }
  return out;
}

// --- Kiros as the single moon of Wurth -----------------------------------------------------------------------
export const WURTH_PRESETS = {
  jupiter: { label: 'Jupiter-like gas giant', radiusKm: 69911, massEarth: 317.8, look: 'gas', spinH: 9.9 },
  saturn: { label: 'Saturn-like gas giant', radiusKm: 58232, massEarth: 95.2, look: 'gas', spinH: 10.7 },
  neptune: { label: 'Neptune-like ice giant', radiusKm: 24622, massEarth: 17.1, look: 'ice', spinH: 16.1 },
  superearth: { label: 'Super-Earth (rock and sea)', radiusKm: 10500, massEarth: 8, look: 'rock', spinH: 20 },
  earth: { label: 'Earth twin', radiusKm: 6371, massEarth: 1, look: 'rock', spinH: 24 }
};

export function deriveWurth(p) {
  const out = { rows: [], bodies: [] };
  const R = p.kirosRadiusKm, M = massOf(R, p.kirosDensity), yearH = p.yearDays * 24, sun = sunFacts(p.yearDays);
  const MW = p.wurthMassEarth * M_EARTH, RW = p.wurthRadiusKm, rhoW = densityOf(RW, MW), d = p.distKm;
  const P = periodH(d, MW + M);
  const synodic = 1 / (1 / P - 1 / yearH);
  out.kiros = { radiusKm: R, mass: M, g: gravityG(R, M) };
  out.sun = sun; out.tiltDeg = p.tiltDeg; out.yearDays = p.yearDays;
  out.locked = p.locked;
  out.solarDayH = p.locked ? synodic : p.dayHours;
  out.siderealDayH = p.locked ? P : siderealFromSolar(p.dayHours, yearH);
  out.wurth = { radiusKm: RW, mass: MW, density: rhoW, distKm: d, periodH: P, angDeg: angDiamDeg(RW, d) };
  const S = (section, label, value, level = 'ok', note = '') => out.rows.push({ section, label, value, level, note });

  const kind = rhoW < 2 ? (p.wurthMassEarth > 50 ? 'gas giant' : 'ice giant') : 'rocky world';
  const hill = hillKm(sun.aKm, MW), roche = rocheKm(RW, rhoW, p.kirosDensity);
  S('Wurth', 'Density', `${fmt(rhoW, 2)} g/cm³ (${kind})`, rhoW > 15 ? 'warn' : 'ok', rhoW > 15 ? 'denser than any rock: this much mass in this size would be a giant, not a rock' : '');
  S('Wurth', 'Gravity at its surface', `${fmt(gravityG(RW, MW), 2)} g`);
  S('Wurth', 'Wurth in Kiros\'s sky', `${fmt(out.wurth.angDeg, 1)}° wide (${fmt(out.wurth.angDeg / MOON_ANG_DEG, 0)} full Moons)`);
  const wBright = fullBright(RW, d, p.wurthLook === 'rock' ? 0.3 : 0.5, sun.light);
  out.wurth.bright = wBright;
  S('Wurth', 'Full Wurth at night', `${fmtTimes(wBright)} our full Moon`, 'ok', wBright > 1000 ? 'nights on the near side are a warm dusk, bright enough to read by' : '');

  const esc = escapeKmS(R, M);
  S('Kiros', 'Surface gravity', `${fmt(out.kiros.g, 2)} g`);
  S('Kiros', 'Escape speed', `${fmt(esc, 1)} km/s`, esc < 5 ? 'warn' : 'ok', esc < 5 ? 'too low to hold air for long on its own' : '');
  S('Kiros', 'Orbit around Wurth', fmtH(P));
  if (p.locked) {
    S('Kiros', 'Day (noon to noon)', `${fmtH(out.solarDayH)}, set by the orbit`, out.solarDayH > 24 * 4 ? 'warn' : 'ok', out.solarDayH > 24 * 4 ? 'long days and nights: hot afternoons, frosty nights' : '');
    S('Kiros', 'Wurth in the sky', 'never moves; one side of Kiros never sees it');
  } else {
    const lock = lockYears(M, R, MW, d);
    S('Kiros', 'Day (noon to noon)', fmtH(p.dayHours));
    S('Kiros', 'Wurth in the sky', `rises and sets every ${fmtH(1 / Math.abs(1 / out.siderealDayH - 1 / P))}`);
    S('Kiros', 'Free spin lasts', `about ${fmtYears(lock)}`, lock < 1e6 ? 'bad' : lock < 1e9 ? 'warn' : 'ok',
      lock < 1e9 ? 'tides from Wurth would soon lock one face of Kiros to it' : 'far enough to keep spinning');
  }
  const tide = tideM(MW, M, R, d);
  S('Kiros', p.locked ? 'Tidal bulge from Wurth' : 'Tides from Wurth', `${fmtTide(tide)}`, p.locked ? 'ok' : tide > 20 ? 'bad' : 'ok',
    p.locked ? 'frozen in place: no daily tides from Wurth, only small sun tides' : tide > 20 ? 'twice a day the sea would rise and fall this much' : '');
  S('Kiros', 'Sun tides', fmtTide(tideM(M_SUN, M, R, sun.aKm)));

  const par = Math.asin(R / d) * DEG;
  const lim = out.wurth.angDeg / 2 + sun.angDeg / 2 + par;
  const share = eclipseYearShare(lim, p.tiltDeg);
  const maxLenH = (out.wurth.angDeg + sun.angDeg) / 360 * synodic;
  S('Eclipses', 'Wurth hides the sun', share >= 1 ? 'every orbit, all year' : `every orbit for ${fmt(share * 100, 0)}% of the year`);
  S('Eclipses', 'Longest eclipse', `${fmtH(maxLenH)}`);
  S('Eclipses', 'Kiros\'s shadow on Wurth', 'a dark dot crossing Wurth at full Wurth');

  if (d < roche.rigid) S('Limits', 'Roche limit', `inside ${fmt(roche.rigid)} km`, 'bad', 'Kiros would be torn apart into a ring around Wurth');
  else if (d < roche.fluid) S('Limits', 'Roche limit', `between ${fmt(roche.rigid)} and ${fmt(roche.fluid)} km`, 'warn', 'only a solid, cold Kiros survives this close');
  else S('Limits', 'Roche limit', `safe (limit ${fmt(roche.fluid)} km)`);
  if (d < RW * 1.05) S('Limits', 'Orbit', 'inside Wurth', 'bad');
  if (d > 0.49 * hill) S('Limits', 'Held by Wurth?', `no: past ${fmt(0.49 * hill)} km`, 'bad', 'the sun would pull Kiros away');
  else S('Limits', 'Held by Wurth?', `yes (stable to ${fmt(0.49 * hill)} km)`);
  S('Sun', 'Distance from a Sun-like star', `${fmt(sun.au, 2)} AU`);
  S('Sun', 'Sunlight', `${fmt(sun.light * 100, 0)}% of Earth's`, sun.light > 1.6 || sun.light < 0.5 ? 'warn' : 'ok');
  S('Sun', 'Seasons', `from Wurth's tilt: sun swings ±${fmt(p.tiltDeg, 0)}°`);
  out.bodies.push({ name: 'Wurth', radiusKm: RW, distKm: d, periodH: P, inclDeg: 0, mass: MW, bright: wBright, angDeg: out.wurth.angDeg });
  return out;
}
