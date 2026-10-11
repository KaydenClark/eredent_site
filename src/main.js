import * as THREE from 'three';
import { DescentControls } from './controls.js';
import { settings, set, onChange, sys, airFor, MOON_TEXTURES } from './settings.js';
import { dir, latLon } from './geo.js';
import { Heightfield } from './heightfield.js';
import { Terrain } from './terrain.js';
import { Atmosphere, Moons, Wurth, OrbitGuides, makeClouds, makeStars, makeSun, sunVisibility, SKY_R } from './sky.js';
import { bindPanel, updateStats, setHud, fmtHour, seasonName } from './panel.js';
import { deriveKiros, deriveWurth } from './physics.js';
import { SkySim } from './system.js';
import { buildPhysPanel, bindSpeed, renderReadouts } from './physpanel.js';

const BASE = import.meta.env.BASE_URL;
const status = document.getElementById('status');
const canvas = document.getElementById('view');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 2e-6, 700);
// stars and sun: a background scene seen from the same direction, drawn before everything else
const skyScene = new THREE.Scene();
const skyCam = new THREE.PerspectiveCamera(38, 1, 1, SKY_R * 3);

// --- load layers -----------------------------------------------------------------------------------------
const meta = await fetch(BASE + 'data/kiros_meta.json').then(r => r.json());
const loader = new THREE.TextureLoader();
const loadTex = (name, opts = {}) => new Promise((res, rej) => loader.load(BASE + 'textures/' + name, t => {
  if (opts.srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.data) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; }
  else if (opts.linear) { t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; }
  else { t.anisotropy = renderer.capabilities.getMaxAnisotropy(); }
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  res(t);
}, undefined, rej));

let tex;
try {
  const [color, height, mask, coast, clouds, m1, m2] = await Promise.all([
    loadTex('kiros_region_color_8k.jpg', { srgb: true }), loadTex('kiros_region_height16_4k.png', { data: true }),
    loadTex('kiros_region_mask_4k.png', { data: true }), loadTex('kiros_region_coast_4k.png', { linear: true }), loadTex('kiros_clouds_2k.png', { srgb: true }),
    loadTex(MOON_TEXTURES[0], { srgb: true }), loadTex(MOON_TEXTURES[1], { srgb: true })
  ]);
  mask.magFilter = THREE.NearestFilter; mask.minFilter = THREE.NearestFilter;
  tex = { color, height, mask, coast, clouds, moons: [m1, m2] };
} catch (e) {
  status.textContent = 'The map layers did not load. Reload the page to try again.'; throw e;
}
status.textContent = 'Reading the heights…';
await new Promise(r => setTimeout(r, 10));
const heightfield = new Heightfield(tex.height.image, meta.web.window_deg);

// --- world -----------------------------------------------------------------------------------------------
const terrain = new Terrain(tex, meta, heightfield); scene.add(terrain.mesh);
const controls = new DescentControls(camera, canvas, d => terrain.heightAt(d) * settings.relief);
const atmosphere = new Atmosphere(); scene.add(atmosphere.mesh);
const stars = makeStars(); skyScene.add(stars);
const sunMesh = makeSun(); skyScene.add(sunMesh);
const sunLight = new THREE.DirectionalLight(0xfff4e6, 1.7); scene.add(sunLight);
scene.add(new THREE.AmbientLight(0x202830, 0.5));
const clouds = makeClouds(tex.clouds, 1692.7); scene.add(clouds);
const moons = new Moons(tex.moons); scene.add(moons.group);
const wurth = new Wurth(); scene.add(wurth.mesh);
const sim = new SkySim();
const guides = new OrbitGuides(document.body); scene.add(guides.group);
const moonLight = { dirs: [new THREE.Vector3(), new THREE.Vector3()], light: [0, 0] };
const SILVER = new THREE.Color(0.55, 0.62, 0.75), WURTHSHINE = new THREE.Color(0.85, 0.66, 0.46), RINGLIGHT = new THREE.Color(0.9, 0.35, 0.18);
let derived = null, radiusKm = 0;

// Re-derive the physics from the current system's inputs and push it into the scene.
function applySystem() {
  const view = settings.view, p = sys();
  derived = view === 'wurth' ? deriveWurth(p) : deriveKiros(p);
  const R = p.kirosRadiusKm;
  if (R !== radiusKm) {
    if (radiusKm) controls.setRadius(R * 1000); else controls.radiusM = R * 1000;
    radiusKm = R; terrain.setRadius(R); clouds.scale.setScalar(1 + 9000 / (R * 1000));
  }
  const air = airFor(R);
  atmosphere.configure(R, air.thickness, air.density * settings.atmo); atmosphere.setScreen(view === 'wurth');
  if (view === 'wurth') wurth.configure(derived, p, R); else moons.configure(derived.bodies, R);
  const u = terrain.material.uniforms;
  u.uSunAngR.value = derived.sun.angR;
  u.uMoonTint.value[0].copy(view === 'wurth' ? WURTHSHINE : SILVER); u.uMoonTint.value[1].copy(view === 'wurth' ? RINGLIGHT : SILVER);
  // room to pull back far enough to see the whole system
  const far = view === 'wurth' ? wurth.distance + wurth.radius * 1.2 : moons.farthest;
  controls.maxAltRadii = Math.max(12, far * 2.6);
  camera.far = Math.max(50, (far + 2) * 4 + controls.maxAltRadii); camera.updateProjectionMatrix();
  sunMesh.scale.setScalar(SKY_R * Math.tan(derived.sun.angR));
  updateStats(view, derived.kiros);
  buildPhysPanel(); renderReadouts(derived);
  applySettings();
}
function applySettings() {
  terrain.material.uniforms.uRelief.value = settings.relief;
  terrain.material.uniforms.uDetail.value = settings.detail ? 1 : 0;
  const w = settings.view === 'wurth';
  clouds.visible = settings.clouds; moons.group.visible = settings.moons && !w; wurth.mesh.visible = settings.moons && w;
  terrain.maxTiles = Math.round(1400 * settings.quality);
}

// --- camera ----------------------------------------------------------------------------------------------
// lat, lon, height above ground (m), heading, pitch (null = automatic by height)
const PLACES = {
  orbit: [32, -4, 4.4e6, 0, -90], veir: [46, -28, 420e3, 0, null], 'veir-ground': [47.9, -25.05, 1800, 215, -14],
  sfere: [47.4, 21.8, 300e3, 0, null], dire: [15.4, 32.9, 260e3, 0, null], 'malos-wet': [12.2, 45.35, 2500, 40, -16],
  dragon: [11, -24.13, 60e3, 0, null], create: [27, 12, 300e3, 0, null], ender: [24.35, -51.5, 3000, 320, -14],
  'inner-sea': [33, -5, 180e3, 0, null], outer: [20, -70, 1200, 270, -8], north: [62, 20, 500e3, 0, null]
};

applySystem();
// open on the whole cluster, about as wide on screen whatever Kiros's size
controls.t.lat = 32; controls.t.lon = -4; controls.t.alt = 2.6 * radiusKm * 1000; controls.t.pitch = -90; Object.assign(controls.c, controls.t);
window.kiros = { terrain, camera, controls, settings, atmosphere, wurth, moons, sim, get derived() { return derived; }, scene, renderer };   // debug hook
onChange((s, patch) => {
  if ('view' in patch || 'sys' in patch || 'atmo' in patch) applySystem(); else applySettings();
  if ('clockRate' in patch) buildPhysPanel();
});
bindSpeed();

// Wider lens near the ground in the Wurth view, so a big Wurth (often 20–30° across and high) fits with the horizon.
function lensFor(alt) { return settings.view === 'wurth' ? THREE.MathUtils.lerp(60, 38, THREE.MathUtils.smoothstep(Math.log10(Math.max(alt, 1)), 3.5, 5)) : 38; }

// Views aimed at the moons or Wurth wherever they are right now: [lat, lon, height, what to look at, pitch or null to
// aim]. Height is meters, or under 100 a multiple of the farthest body's distance ('wurth-orbit': Kiros radii).
// Longitudes on the Wurth views are measured from the point under Wurth.
const SKY_PLACES = {
  'kiros-system': [38, -4, 2.1, 'system', null],
  'wurth-system': [30, 180, 2.2, 'between', null], 'wurth-orbit': [12, 162, 22, 'between', null],
  'wurth-veir': [47.9, -25.05, 1800, 'wurth', 21], 'wurth-outer': [20, -70, 1200, 'wurth', 13], 'wurth-north': [62, 20, 3000, 'wurth', 15]
};
function aimAt(lat, lon, altM, target) {
  const up = dir(lat, lon), cam = up.clone().multiplyScalar(1 + altM / (radiusKm * 1000));
  const p = THREE.MathUtils.degToRad(lat), l = THREE.MathUtils.degToRad(lon);
  const east = new THREE.Vector3(-Math.sin(l), 0, -Math.cos(l));
  const north = new THREE.Vector3(-Math.sin(p) * Math.cos(l), Math.cos(p), Math.sin(p) * Math.sin(l));
  const d = target.clone().sub(cam).normalize();
  return { heading: THREE.MathUtils.radToDeg(Math.atan2(d.dot(east), d.dot(north))), pitch: THREE.MathUtils.radToDeg(Math.asin(d.dot(up))) };
}
function flySky(key) {
  const g = SKY_PLACES[key]; if (!g) return;
  const w = settings.view === 'wurth';
  let [lat, lon, h, what, pitch] = g;
  if (key === 'wurth-system' || key === 'wurth-orbit') lon += latLon(wurth.mesh.position).lon;
  let altM = key === 'wurth-orbit' ? h * radiusKm * 1000 : h < 100 ? h * (w ? wurth.distance : moons.farthest) * radiusKm * 1000 : h;
  altM = Math.min(altM, controls.maxAltRadii * radiusKm * 1000);
  if (what === 'system') return controls.flyTo(lat, lon, altM, 0, -90);
  let target = wurth.mesh.position;
  if (what === 'between') {          // look halfway (by angle) between Kiros and Wurth, so both fill the frame
    const cam = dir(lat, lon).multiplyScalar(1 + altM / (radiusKm * 1000));
    const mid = cam.clone().negate().normalize().add(wurth.mesh.position.clone().sub(cam).normalize());
    target = cam.add(mid);
  }
  const a = aimAt(lat, lon, altM, target);
  controls.flyTo(lat, lon, altM, a.heading, pitch ?? a.pitch);     // ground views: pitch set so the horizon stays in frame
}

bindPanel({
  flyTo: key => { const p = PLACES[key]; if (p) return controls.flyTo(p[0], p[1], p[2], p[3], p[4]); flySky(key); },
});

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = skyCam.aspect = w / h; camera.viewHeight = h;
  camera.updateProjectionMatrix(); skyCam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
status.hidden = true;

// --- loop ------------------------------------------------------------------------------------------------
const clock = new THREE.Clock(); let fpsT = 0, fpsN = 0, fps = 60, hudT = 0, lastUiH = -1;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduce) set({ clock: false });

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const view = settings.view;
  sim.step(settings.clock ? dt * settings.clockRate / 3600 : 0, derived, settings, sys(), view);
  if (settings.clock && Math.abs(settings.hour - lastUiH) > 0.02) {
    lastUiH = settings.hour;
    document.getElementById('hour').value = settings.hour; document.getElementById('hour-out').textContent = fmtHour(settings.hour);
    document.getElementById('season').value = settings.season; document.getElementById('season-out').textContent = seasonName(settings.season);
  }
  const sunDir = sim.sunDir, sunAngR = derived.sun.angR;
  sunLight.position.copy(sunDir).multiplyScalar(50);
  sunMesh.position.copy(sunDir).multiplyScalar(SKY_R);
  terrain.material.uniforms.uSunDir.value.copy(sunDir);
  atmosphere.material.uniforms.uSunDir.value.copy(sunDir);
  stars.rotation.y = -sim.theta;                    // the stars wheel overhead once per turn of Kiros against them

  let occ;
  if (view === 'wurth') {
    wurth.update(sim.dirs[0], sim.hours, dt, sunDir, sunAngR, moonLight);
    occ = wurth.occluders;
    atmosphere.material.uniforms.uGiant.value.copy(wurth.mesh.position).setW(wurth.mesh.visible ? wurth.radius : 0);
  } else {
    moons.update(sim.dirs, sunDir, sunAngR, moonLight);
    occ = moons.group.visible ? moons.occluders : [];
    atmosphere.material.uniforms.uGiant.value.setW(0);
  }
  if (!settings.moons) moonLight.light[0] = moonLight.light[1] = 0;
  const uo = terrain.material.uniforms.uOcc.value;
  for (let i = 0; i < 3; i++) { const o = occ[i]; if (o) uo[i].copy(o.pos).setW(o.radius); else uo[i].set(0, 0, 0, 0); }
  terrain.material.uniforms.uMoonDir.value[0].copy(moonLight.dirs[0]); terrain.material.uniforms.uMoonDir.value[1].copy(moonLight.dirs[1]);
  terrain.material.uniforms.uMoonLight.value = moonLight.light;
  terrain.material.uniforms.uTime.value += dt;
  clouds.rotation.y += dt * 0.0015;

  const { alt } = controls.update(dt);
  const fov = lensFor(alt);
  if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = skyCam.fov = fov; camera.updateProjectionMatrix(); skyCam.updateProjectionMatrix(); }
  // an eclipse seen from the camera dims the sky and the clouds' sun, and lets the stars out
  const sunVis = sunVisibility(camera.position, sunDir, occ, sunAngR);
  atmosphere.material.uniforms.uSunI.value = 8 * sunVis; sunLight.intensity = 1.7 * sunVis;
  // inside the air the open sky gets more gain (standing in for multiple scattering); from orbit the limb stays thin
  atmosphere.material.uniforms.uSkyGain.value = THREE.MathUtils.lerp(5.2, 2.2, THREE.MathUtils.smoothstep(alt, 15e3, 160e3));
  // stars fade out under a daylit sky
  stars.material.opacity = 0.9 * (1 - sunVis * THREE.MathUtils.smoothstep(camera.position.clone().normalize().dot(sunDir), -0.15, 0.12));

  // orbit rings and name tags when far out
  const D2R = Math.PI / 180, ORIGIN = new THREE.Vector3();
  if (view === 'wurth') guides.update(camera, [{ center: wurth.mesh.position, radius: wurth.distance, tiltRad: 0 }],
    [{ name: 'Wurth', pos: wurth.mesh.position }, { name: 'Kiros', pos: ORIGIN }], 0, settings.moons);
  else guides.update(camera, derived.bodies.map(b => ({ center: ORIGIN, radius: b.distKm / radiusKm, tiltRad: (derived.tiltDeg + b.inclDeg) * D2R })),
    [{ name: 'Kiros', pos: ORIGIN }, ...moons.bodies.map((b, i) => ({ name: derived.bodies[i].name, pos: b.position }))], sim.theta, settings.moons);

  terrain.update(camera, settings.relief);
  skyCam.quaternion.copy(camera.quaternion);
  renderer.clear(); renderer.render(skyScene, skyCam); renderer.clearDepth(); renderer.render(scene, camera);

  fpsN++; fpsT += dt; if (fpsT > 0.5) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
  hudT += dt;
  if (hudT > 0.25) {
    hudT = 0;
    const ll = controls.latLon;
    setHud(`${fmtAlt(alt)} above ground\n${fmtLat(ll.lat)} ${fmtLon(ll.lon)}\n${terrain.count} tiles · ${fps.toFixed(0)} fps`);
  }
});

function fmtAlt(m) { return m >= 10000 ? `${(m / 1000).toFixed(0)} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m.toFixed(0)} m`; }
function fmtLat(v) { return `${Math.abs(v).toFixed(2)}°${v >= 0 ? 'N' : 'S'}`; }
function fmtLon(v) { return `${Math.abs(v).toFixed(2)}°${v >= 0 ? 'E' : 'W'}`; }
