import * as THREE from 'three';
import { ATMO_VERT, ATMO_FRAG, GIANT_VERT, GIANT_FRAG, HALO_FRAG } from './shaders.js';

// Stars and the sun live in their own background scene, drawn first, so the moons and Wurth cover them at any distance.
export const SKY_R = 100;

export function makeStars() {
  const n = 5000, a = new Float32Array(n * 3), c = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.randomDirection().multiplyScalar(SKY_R); a.set([v.x, v.y, v.z], i * 3);
    const t = Math.random(), w = 0.55 + Math.random() * 0.45;            // a few warm and cool stars
    c.set(t < 0.15 ? [w, w * 0.8, w * 0.6] : t < 0.3 ? [w * 0.75, w * 0.85, w] : [w, w, w], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.PointsMaterial({ size: 0.28 * SKY_R / 150, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
  return new THREE.Points(g, m);
}

// unit sphere; main.js places it at SKY_R and sizes it to the sun's angular size for the chosen year
export function makeSun() { return new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: 0xfff6e0 })); }

// Fraction of the sun's disc left uncovered, seen from point p (scene units), by spheres [{pos, radius}]. Same
// overlap rule as the terrain shader.
export function sunVisibility(p, sunDir, occluders, sunAngR) {
  let vis = 1;
  const to = new THREE.Vector3();
  for (const o of occluders) {
    if (!(o.radius > 0)) continue;
    to.copy(o.pos).sub(p); const d = to.length();
    const rg = Math.asin(Math.min(1, o.radius / d)), sep = Math.acos(THREE.MathUtils.clamp(to.divideScalar(d).dot(sunDir), -1, 1));
    vis *= THREE.MathUtils.smoothstep(sep, rg - sunAngR, rg + sunAngR);
  }
  return vis;
}
// how much of the sun a body at `pos` sees past Kiros (scene origin, radius 1): 0 in the umbra
function kirosShadow(pos, sunDir, sunAngR) {
  const along = -pos.dot(sunDir); if (along <= 0) return 1;
  const miss = pos.clone().addScaledVector(sunDir, along).length(), pen = along * sunAngR;
  return THREE.MathUtils.smoothstep(miss, 1 - pen, 1 + pen);
}
// moonlight for the terrain shader: a perceptual squash of the physical brightness (full Moon = 0.05)
const lightFor = (bright, lit) => Math.min(0.9, 0.05 * Math.pow(bright, 0.3)) * Math.pow(lit, 1.5);

export class Atmosphere {
  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uSunI: { value: 8 }, uRAtmos: { value: 1.02 }, uExposure: { value: 1.3 }, uSkyGain: { value: 2.6 }, uHazeGain: { value: 0.7 },
        uKRlh: { value: new THREE.Vector3() }, uKMie: { value: 0 }, uGiant: { value: new THREE.Vector4() }, uGiantSky: { value: 0.3 }, uShRlh: { value: 0.001 }, uShMie: { value: 0.0002 }, uG: { value: 0.76 }
      }
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1.1, 64, 32), this.material);
    this.mesh.renderOrder = 5;
  }
  // Additive by default. Over the giant of option C the sky and a bright lit disc add past white, so there the sky is
  // screened on instead (1 - (1 - a)(1 - b)), which stays under white the way one tone curve over the sum would.
  setScreen(on) {
    const m = this.material;
    if (on) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneMinusDstColorFactor; m.blendDst = THREE.OneFactor; m.blendEquation = THREE.AddEquation; }
    else m.blending = THREE.AdditiveBlending;
    m.needsUpdate = true;
  }
  // Earth's air (Rayleigh 5.5e-6, 13e-6, 22.4e-6 per m; Mie 21e-6; scale heights 8.5 km and 1.2 km) converted to
  // scene units for the chosen planet radius, times a thickness multiplier (proposed for the small world).
  configure(radiusKm, thickness, density) {
    const R = radiusKm * 1000;
    const shR = 8500 * thickness / R, shM = 1200 * thickness / R;
    const u = this.material.uniforms;
    u.uKRlh.value.set(5.5e-6 * R * density, 13.0e-6 * R * density, 22.4e-6 * R * density); u.uKMie.value = 21e-6 * R * density;
    u.uShRlh.value = shR; u.uShMie.value = shM;
    u.uRAtmos.value = 1 + shR * 10;
    this.mesh.scale.setScalar(u.uRAtmos.value / 1.1);
  }
}

export function makeClouds(tex, radiusKm) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, map: tex, transparent: true, depthWrite: false, opacity: 0.72 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), m);
  mesh.renderOrder = 2;
  mesh.scale.setScalar(1 + 9000 / (radiusKm * 1000));     // cloud deck about 9 km up
  return mesh;
}

// Kiros's moons (view 1). Sizes, distances and directions come from the simulation; each keeps one face to Kiros.
export class Moons {
  constructor(textures) {
    this.group = new THREE.Group();
    this.bodies = textures.map(t => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0 }));
      this.group.add(mesh); return mesh;
    });
  }
  // bodies: derived [{radiusKm, distKm, bright}], in km; radiusKm of Kiros sets the scene unit
  configure(bodies, radiusKm) {
    this.specs = bodies;
    this.bodies.forEach((b, i) => { const s = bodies[i]; b.visible = !!s; if (s) { b.scale.setScalar(s.radiusKm / radiusKm); b.userData.dist = s.distKm / radiusKm; } });
  }
  get occluders() { return this.bodies.filter(b => b.visible).map(b => ({ pos: b.position, radius: b.scale.x })); }
  get farthest() { return Math.max(0, ...this.bodies.filter(b => b.visible).map(b => b.userData.dist)); }
  update(dirs, sunDir, sunAngR, out) {
    this.bodies.forEach((b, i) => {
      if (!b.visible) { out.light[i] = 0; return; }
      b.position.copy(dirs[i]).multiplyScalar(b.userData.dist); b.lookAt(0, 0, 0);
      // in Kiros's shadow the moon goes dark and red (sunlight bent through Kiros's air), like a lunar eclipse
      const sh = kirosShadow(b.position, sunDir, sunAngR);
      b.material.color.setRGB(0.06 + 0.94 * sh, 0.025 + 0.975 * sh, 0.015 + 0.985 * sh);
      out.dirs[i].copy(dirs[i]);
      out.light[i] = lightFor(this.specs[i].bright, 0.5 - 0.5 * dirs[i].dot(sunDir)) * sh;
    });
  }
}

// Wurth (view 2): the large planet Kiros orbits. Placed and spun by the simulation; its look follows its type.
export const LOOKS = { gas: 0, ice: 1, rock: 2 };
export class Wurth {
  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: GIANT_VERT, fragmentShader: GIANT_FRAG,
      uniforms: { uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uCenter: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSpin: { value: 0 },
        uExposure: { value: 1.3 }, uSunAngR: { value: 0.0047 }, uLook: { value: 0 } }
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 80), this.material);
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), new THREE.ShaderMaterial({
      vertexShader: GIANT_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uSunDir: this.material.uniforms.uSunDir, uCenter: this.material.uniforms.uCenter, uRadius: { value: 1 }, uShell: { value: 1.05 }, uExposure: { value: 1.3 } }
    }));
    this.halo.renderOrder = 6;                     // after the sky, so the ring shows through a darkened eclipse sky
    this.mesh.add(this.halo); this.halo.scale.setScalar(this.halo.material.uniforms.uShell.value);
    this.dir = new THREE.Vector3(1, 0, 0); this.radius = 1; this.distance = 100; this.spinH = 10; this.bright = 1;
  }
  configure(derived, p, radiusKm) {
    this.distance = derived.wurth.distKm / radiusKm; this.radius = derived.wurth.radiusKm / radiusKm;   // in Kiros radii
    this.mesh.scale.setScalar(this.radius); this.halo.material.uniforms.uRadius.value = this.radius;
    this.material.uniforms.uLook.value = LOOKS[p.wurthLook] ?? 0; this.spinH = p.wurthSpinH || 10; this.bright = derived.wurth.bright;
  }
  get occluders() { return this.mesh.visible ? [{ pos: this.mesh.position, radius: this.radius }] : []; }
  // dir = Wurth's direction in Kiros's frame; hours = simulated hours; fills `out` with Wurthshine and ring light
  update(dir, hours, dt, sunDir, sunAngR, out) {
    this.dir.copy(dir); this.mesh.position.copy(dir).multiplyScalar(this.distance);
    const u = this.material.uniforms;
    u.uCenter.value.copy(this.mesh.position); u.uSunDir.value.copy(sunDir); u.uSunAngR.value = sunAngR;
    u.uTime.value += dt; u.uSpin.value = (hours / this.spinH) * Math.PI * 2;
    // phase as seen from Kiros: full when the sun is behind Kiros
    out.dirs[0].copy(dir); out.light[0] = lightFor(this.bright, 0.5 - 0.5 * dir.dot(sunDir));
    // slot 1: the faint red light of the eclipse ring on the ground
    out.dirs[1].copy(dir); out.light[1] = THREE.MathUtils.smoothstep(dir.dot(sunDir), 0.95, 0.995) * 0.08;
  }
}

// Orbit rings and name tags, shown as the camera pulls back far enough that the bodies shrink to points.
export class OrbitGuides {
  constructor(container) {
    const pts = []; for (let i = 0; i <= 256; i++) { const t = i / 256 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t), 0, -Math.sin(t))); }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    this.group = new THREE.Group();
    this.rings = [0, 1].map(() => { const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x7ec9bb, transparent: true, opacity: 0.35, depthWrite: false })); this.group.add(l); return l; });
    this.tags = ['', '', ''].map(() => { const d = document.createElement('div'); d.className = 'tag'; container.appendChild(d); return d; });
    this._q = new THREE.Quaternion(); this._qx = new THREE.Quaternion(); this._v = new THREE.Vector3();
  }
  // items: [{name, pos}] to tag; rings: [{center, radius, tiltRad}] in the stars' frame; theta: Kiros's spin
  update(camera, rings, items, theta, show) {
    const k = THREE.MathUtils.smoothstep(camera.position.length(), 5, 14) * (show ? 1 : 0);
    this.rings.forEach((r, i) => {
      const s = rings[i]; r.visible = !!s && k > 0.01; if (!r.visible) return;
      r.position.copy(s.center); r.scale.setScalar(s.radius);
      this._qx.setFromAxisAngle(new THREE.Vector3(1, 0, 0), s.tiltRad); this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -theta);
      r.quaternion.copy(this._q).multiply(this._qx); r.material.opacity = 0.35 * k;
    });
    const w = innerWidth, h = innerHeight;
    this.tags.forEach((t, i) => {
      const it = items[i];
      if (!it || k < 0.01) { t.style.display = 'none'; return; }
      const p = this._v.copy(it.pos).project(camera);
      if (p.z > 1 || p.z < -1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1) { t.style.display = 'none'; return; }
      t.style.display = ''; t.textContent = it.name; t.style.opacity = k;
      t.style.transform = `translate(${(p.x * 0.5 + 0.5) * w}px, ${(0.5 - p.y * 0.5) * h}px) translate(-50%, -160%)`;
    });
  }
}
