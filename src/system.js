import * as THREE from 'three';
import { dir } from './geo.js';

// Moves the sun, the moons and Wurth through Kiros's sky from the derived physics. Directions are worked out in a
// frame fixed to the stars (Kiros's poles on +Y, the sun's path tilted by the axial tilt), then turned into Kiros's
// spinning frame, where the map and camera live. The time-of-day and season sliders stay in charge: they set where
// the sun is, and Kiros's spin angle follows from them, so moonrise, phases and eclipses come out of the geometry.
const D2R = Math.PI / 180, Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

export class SkySim {
  constructor() {
    this.phases = [0.4, 2.6];                 // orbital angles, radians, against the stars
    this.theta = 0;                            // Kiros's spin angle against the stars
    this.hours = 0;                            // simulated hours since the page opened
    this.sunDir = new THREE.Vector3(1, 0, 0);
    this.dirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0)];
    this._v = new THREE.Vector3();
  }

  // dtH = simulated hours that passed; d = derived physics; s = settings; p = the current system's inputs
  step(dtH, d, s, p, view) {
    if (dtH > 0) {
      this.hours += dtH;
      s.hour = (s.hour + dtH * 24 / d.solarDayH) % 24;
      s.season = (s.season + dtH / (d.yearDays * 24)) % 1;
      d.bodies.forEach((b, i) => { this.phases[i] = (this.phases[i] + 2 * Math.PI * dtH / b.periodH) % (2 * Math.PI); });
    }
    const eps = d.tiltDeg * D2R;
    // the sun against the stars, then the spin angle that puts it at the slider's local time over the prime meridian
    const sI = dir(0, s.season * 360, this._v).applyAxisAngle(X, eps);
    const raSun = Math.atan2(-sI.z, sI.x);
    this.theta = raSun - (12 - s.hour) * 15 * D2R;
    this.sunDir.copy(sI).applyAxisAngle(Y, -this.theta);

    if (view === 'wurth') {
      if (p.locked) {
        // one face to Wurth: Wurth sits still over subLon; keep its orbital angle in step for when the lock is lifted
        dir(0, p.subLon, this.dirs[0]);
        this.phases[0] = this.theta + p.subLon * D2R;
      } else {
        dir(0, this.phases[0] / D2R, this.dirs[0]).applyAxisAngle(Y, -this.theta);   // in Wurth's equator = Kiros's
      }
    } else {
      d.bodies.forEach((b, i) => {
        // each moon's orbit is tilted b.inclDeg from the sun's path, sharing its line of nodes (fixed here; in reality
        // the nodes creep round, which moves the eclipse seasons through the year)
        dir(0, this.phases[i] / D2R, this.dirs[i]).applyAxisAngle(X, eps + b.inclDeg * D2R).applyAxisAngle(Y, -this.theta);
      });
    }
  }
}
