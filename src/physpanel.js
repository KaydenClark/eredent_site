// The side panel: the physical inputs of the current system as sliders (with a box for exact numbers), and what they
// lead to, from physics.js. Red and amber rows are where the physics objects.
import { settings, set, setSys, resetSys, sys } from './settings.js';
import { WURTH_PRESETS, orbitKmFor, M_EARTH, massOf, siderealFromSolar, fmtH } from './physics.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const MOON = i => [
  { key: `moons.${i}.radiusKm`, label: 'Radius', min: 50, max: 4000, log: true, unit: 'km', hint: i === 0 ? 'canon: 869 km (half our Moon)' : 'canon: 579 km (a third of our Moon)' },
  { key: `moons.${i}.distKm`, label: 'Distance', min: 10000, max: 2000000, log: true, unit: 'km', hint: 'our Moon: 384,400 km' },
  { key: `moons.${i}.incl`, label: 'Orbit tilt', min: 0, max: 45, step: 0.5, unit: '°', hint: 'against the sun\'s path; ours is 5°' },
  { key: `moons.${i}.density`, label: 'Density', min: 1, max: 8, step: 0.01, unit: 'g/cm³', hint: 'our Moon: 3.34' }
];
const KIROS_UI = [
  { section: 'Kiros' },
  { key: 'kirosRadiusKm', label: 'Radius', min: 1000, max: 12000, log: true, unit: 'km', hint: 'Earth 6,371 · our Moon 1,737' },
  { key: 'kirosDensity', label: 'Density', min: 2.5, max: 8, step: 0.01, unit: 'g/cm³', hint: 'Earth 5.51' },
  { key: 'dayHours', label: 'Day length', min: 2, max: 2400, log: true, unit: 'h', hint: 'noon to noon' },
  { key: 'tiltDeg', label: 'Axial tilt', min: 0, max: 90, step: 0.5, unit: '°', hint: 'Earth 23.4°' },
  { key: 'yearDays', label: 'Year', min: 30, max: 3000, log: true, unit: 'days', hint: 'around a Sun-like star' },
  { section: 'Larger moon' }, ...MOON(0),
  { section: 'Smaller moon' }, ...MOON(1)
];
const WURTH_UI = [
  { section: 'Wurth' },
  { key: 'wurthPreset', label: 'Type', select: [...Object.entries(WURTH_PRESETS).map(([k, v]) => [k, v.label]), ['custom', 'Custom']] },
  { key: 'wurthRadiusKm', label: 'Radius', min: 3000, max: 150000, log: true, unit: 'km', hint: 'Jupiter 69,911 · Neptune 24,622' },
  { key: 'wurthMassEarth', label: 'Mass', min: 0.1, max: 4000, log: true, unit: 'Earths', hint: 'Jupiter 318 · Neptune 17' },
  { key: 'wurthLook', label: 'Look', select: [['gas', 'Banded gas giant'], ['ice', 'Blue ice giant'], ['rock', 'Rocky, seas and cloud']] },
  { key: 'tiltDeg', label: 'Tilt', min: 0, max: 90, step: 0.5, unit: '°', hint: 'Wurth\'s tilt gives Kiros its seasons' },
  { section: 'Kiros, the moon' },
  { key: 'kirosRadiusKm', label: 'Radius', min: 1000, max: 7000, log: true, unit: 'km', hint: 'small world 1,693 · our Moon 1,737' },
  { key: 'kirosDensity', label: 'Density', min: 2.5, max: 8, step: 0.01, unit: 'g/cm³' },
  { key: 'distKm', label: 'Orbit distance', min: 10000, max: 10000000, log: true, unit: 'km', hint: 'from Wurth\'s center' },
  { key: 'locked', label: 'One face to Wurth', check: true, hint: 'tidally locked: the day is the orbit' },
  { key: 'subLon', label: 'Wurth over', min: -180, max: 180, step: 1, unit: '° lon', hint: 'where Wurth hangs; the cluster is −84° to 78°', when: p => p.locked },
  { key: 'dayHours', label: 'Day length', min: 2, max: 2400, log: true, unit: 'h', hint: 'only when not locked', when: p => !p.locked },
  { solve: true },
  { section: 'Sun' },
  { key: 'yearDays', label: 'Year', min: 30, max: 3000, log: true, unit: 'days', hint: 'around a Sun-like star' }
];

const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
function setPath(path, v) {
  const parts = path.split('.');
  if (parts.length === 1) return setSys({ [path]: v });
  const p = sys(), moons = structuredClone(p.moons); moons[+parts[1]][parts[2]] = v;   // moons.i.key
  setSys({ moons });
}
const toSlider = (c, v) => c.log ? Math.log(v / c.min) / Math.log(c.max / c.min) * 1000 : v;
const fromSlider = (c, x) => c.log ? c.min * Math.pow(c.max / c.min, x / 1000) : x;
function show(c, v) {
  if (typeof v !== 'number') return v;
  const a = Math.abs(v), d = c.step && c.step < 1 ? (c.step < 0.1 ? 2 : 1) : a < 10 ? 2 : a < 100 ? 1 : 0;
  return v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
}

let built = null;
export function buildPhysPanel() {
  const view = settings.view, p = sys(), ui = view === 'kiros' ? KIROS_UI : WURTH_UI, box = $('phys-controls');
  if (built !== view) {
    built = view; let html = '';
    ui.forEach((c, i) => {
      if (c.section) { html += `<h3>${esc(c.section)}</h3>`; return; }
      if (c.solve) { html += `<div class="solve"><span>Set the orbit for a day of</span><input id="solve-h" inputmode="decimal" value="24" aria-label="Day length in hours"><span>h</span><button id="solve">Solve</button></div>`; return; }
      const id = `pc-${i}`;
      if (c.select) html += `<div class="prow" data-i="${i}"><label for="${id}">${esc(c.label)}</label><select id="${id}">${c.select.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>`;
      else if (c.check) html += `<div class="prow chk" data-i="${i}"><label><input type="checkbox" id="${id}"> ${esc(c.label)}</label>${c.hint ? `<small>${esc(c.hint)}</small>` : ''}</div>`;
      else html += `<div class="prow" data-i="${i}"><label for="${id}">${esc(c.label)}</label><input type="range" id="${id}" min="${c.log ? 0 : c.min}" max="${c.log ? 1000 : c.max}" step="${c.log ? 1 : (c.step ?? 1)}">` +
        `<span class="num"><input id="${id}-n" inputmode="decimal" aria-label="${esc(c.label)} in ${esc(c.unit)}"><em>${esc(c.unit)}</em></span>${c.hint ? `<small>${esc(c.hint)}</small>` : ''}</div>`;
    });
    box.innerHTML = html;
    ui.forEach((c, i) => {
      const el = $(`pc-${i}`); if (!el) return;
      if (c.select) el.onchange = () => {
        if (c.key === 'wurthPreset' && WURTH_PRESETS[el.value]) {
          const w = WURTH_PRESETS[el.value];
          setSys({ wurthPreset: el.value, wurthRadiusKm: w.radiusKm, wurthMassEarth: w.massEarth, wurthLook: w.look, wurthSpinH: w.spinH });
        } else setPath(c.key, el.value);
      };
      else if (c.check) el.onchange = () => setPath(c.key, el.checked);
      else {
        const n = $(`pc-${i}-n`);
        const commit = v => { if (!isFinite(v)) return; v = Math.min(c.max, Math.max(c.min, v)); setPath(c.key, v); if (c.key.startsWith('wurth') && c.key !== 'wurthLook') setSys({ wurthPreset: 'custom' }); };
        el.oninput = () => commit(+fromSlider(c, +el.value).toPrecision(4));
        n.onchange = () => commit(parseFloat(n.value.replace(/,/g, '')));
      }
    });
    const solve = $('solve');
    if (solve) solve.onclick = () => {
      const h = parseFloat($('solve-h').value); if (!(h > 0)) return;
      const q = sys(), m = q.wurthMassEarth * M_EARTH + massOf(q.kirosRadiusKm, q.kirosDensity);
      // locked: the solar day is the orbit seen against the sun, so solve for the sidereal orbit that gives it
      setSys({ locked: true, distKm: Math.round(orbitKmFor(siderealFromSolar(h, q.yearDays * 24), m)) });
    };
    $('phys-reset').onclick = () => resetSys();
  }
  // refresh values
  ui.forEach((c, i) => {
    const el = $(`pc-${i}`); if (!el) return;
    const v = get(p, c.key), row = el.closest('.prow');
    if (c.when) { const on = c.when(p); row.classList.toggle('off', !on); el.disabled = !on; const n = $(`pc-${i}-n`); if (n) n.disabled = !on; }
    if (c.select) el.value = v;
    else if (c.check) el.checked = !!v;
    else { if (document.activeElement !== el) el.value = toSlider(c, v); const n = $(`pc-${i}-n`); if (document.activeElement !== n) n.value = show(c, v); }
  });
  const sp = $('speed'); sp.value = Math.log10(settings.clockRate); $('speed-out').textContent = speedText(settings.clockRate);
}

export function bindSpeed() {
  const sp = $('speed');
  sp.oninput = () => { set({ clockRate: Math.round(Math.pow(10, +sp.value)) }); $('speed-out').textContent = speedText(settings.clockRate); };
  const hide = $('phys-hide'), panel = $('phys');
  hide.onclick = () => { const m = panel.classList.toggle('min'); hide.textContent = m ? 'Show' : 'Hide'; hide.setAttribute('aria-expanded', String(!m)); };
  if (innerWidth < 900) hide.click();
}
function speedText(r) {
  const h = r / 3600;
  return h < 1 ? `1 s = ${Math.round(r / 60)} min` : h < 48 ? `1 s = ${h.toFixed(h < 10 ? 1 : 0)} h` : `1 s = ${(h / 24).toFixed(h / 24 < 10 ? 1 : 0)} days`;
}

export function renderReadouts(derived) {
  let html = '', sec = null;
  for (const r of derived.rows) {
    if (r.section !== sec) { if (sec !== null) html += '</dl>'; sec = r.section; html += `<h3>${esc(sec)}</h3><dl>`; }
    html += `<dt class="${r.level}">${esc(r.label)}</dt><dd class="${r.level}">${esc(r.value)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</dd>`;
  }
  if (sec !== null) html += '</dl>';
  $('phys-out').innerHTML = html;
}
export { fmtH };
