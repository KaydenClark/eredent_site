import { settings, set } from './settings.js';

const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 0 });

export function bindPanel({ flyTo }) {
  $('v-kiros').onclick = () => set({ view: 'kiros' });
  $('v-wurth').onclick = () => set({ view: 'wurth' });
  const hour = $('hour'); hour.value = settings.hour; hour.oninput = () => { set({ hour: +hour.value, clock: false }); $('clock').checked = false; $('hour-out').textContent = fmtHour(+hour.value); };
  $('hour-out').textContent = fmtHour(settings.hour);
  const season = $('season'); season.value = settings.season; season.oninput = () => { set({ season: +season.value }); $('season-out').textContent = seasonName(+season.value); };
  $('season-out').textContent = seasonName(settings.season);
  const relief = $('relief'); relief.value = settings.relief; relief.oninput = () => { set({ relief: +relief.value }); $('relief-out').textContent = `${relief.value}×`; };
  $('relief-out').textContent = `${settings.relief}×`;
  const atmo = $('atmo'); atmo.value = settings.atmo; atmo.oninput = () => { set({ atmo: +atmo.value }); $('atmo-out').textContent = `${(+atmo.value).toFixed(1)}×`; };
  $('atmo-out').textContent = `${settings.atmo.toFixed(1)}×`;
  for (const k of ['clock', 'clouds', 'moons', 'detail']) { const el = $(k); el.checked = settings[k]; el.onchange = () => set({ [k]: el.checked }); }
  $('goto').onchange = () => { flyTo($('goto').value); $('goto').value = ''; };
  const hide = $('hide'), panel = $('panel');
  hide.onclick = () => { const m = panel.classList.toggle('min'); hide.textContent = m ? 'Show' : 'Hide'; hide.setAttribute('aria-expanded', String(!m)); };
  if (innerWidth < 520) hide.click();
}

// the land itself, at whatever size Kiros has in the current system
export function updateStats(view, k) {
  const w = view === 'wurth';
  $('v-kiros').setAttribute('aria-pressed', String(!w)); $('v-wurth').setAttribute('aria-pressed', String(w));
  for (const [id, on] of [['kiros-places', !w], ['wurth-places', w]]) { const g = $(id); g.hidden = g.disabled = !on; }
  $('moons-label').textContent = w ? 'Wurth' : 'Moons';
  const R = k.radiusKm, s = (R / 6371) ** 2;
  const horizon = Math.sqrt(2 * R * 1000 * 1.7) / 1000;   // standing eye height 1.7 m
  $('stats').innerHTML =
    `<dt>Kiros radius</dt><dd>${fmt(R)} km</dd>` +
    `<dt>Circumference</dt><dd>${fmt(2 * Math.PI * R)} km</dd>` +
    `<dt>Surface gravity</dt><dd>${k.g.toFixed(2)} g</dd>` +
    `<dt>Horizon, standing</dt><dd>${horizon.toFixed(1)} km</dd>` +
    `<dt>Land cluster, W to E</dt><dd>${fmt(11100 * R / 6371)} km</dd>` +
    `<dt>Lake Veir</dt><dd>${fmt(690000 * s)} km² (${(690000 * s / 51000).toFixed(1)}× Bonneville)</dd>`;
  $('note').textContent = w
    ? 'Wurth and everything about its orbit are proposed; change them in Orbits & days. Heights are true scale at 1× relief.'
    : 'Moon sizes are canon (half and a third of our Moon); their distances and tilts are proposed; change them in Orbits & days. Heights are true scale at 1× relief.';
}

export function setHud(text) { $('hud').textContent = text; }

export function fmtHour(h) { const m = Math.floor((h % 1) * 60); return `${Math.floor(h).toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`; }
export function seasonName(s) { return s < 0.125 ? 'spring' : s < 0.375 ? 'summer' : s < 0.625 ? 'autumn' : s < 0.875 ? 'winter' : 'spring'; }
