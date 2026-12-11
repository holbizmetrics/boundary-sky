// ship.js -- the ship's drives: physics only, no drawing (index.html draws; tests import this).
//
// Two drives, from holbizmetrics/Researches, with their honesty tier carried by the object:
//   EpsteinDrive  DERIVED  -- epstein-drive/README.md + epstein_calc.py: flip-and-burn
//                 (accelerate half way, flip, decelerate), propellant, jet power, heat-leak limit.
//                 Computed RELATIVISTICALLY (constant proper acceleration; relativistic rocket
//                 equation). Inside the solar system this is the note's Newtonian result to <0.1%
//                 (the self-check holds it to the note's printed numbers); to the stars the
//                 Newtonian formulas would pass light speed, so the exact ones are needed. That
//                 extension is standard physics, but it is beyond the note, and the page says so.
//                 One input is not physics but fan lineage: exhaust speed 19,000 km/s.
//   WarpDrive     CONJECTURED -- warp-drive-feasibility/README.md: no known way to build one and no
//                 known energy-vs-speed law, so it gives speed -> time and NOTHING else.
//                 Speed: the warp-factor scale w^(10/3) c, used only for factors 1..9, where it
//                 reproduces that note's table (1c, 10c, 214c, 1024c, 1516c).
//   SolarSail     propellantless (operator ruling 2026-12-09: "add it"). Sunlight pushes a mirror; no fuel.
//                 The PUSH comes in two tiers: IKAROS as flown is MEASURED (JAXA, 1.12 mN on 315 kg, 2010);
//                 the thin sail (1 g/m^2 for the whole craft) is ASSUMED -- none has been built. The TRIP is
//                 DERIVED: the sail always faces the Sun, starts on a circular orbit at its departure distance,
//                 and energy conservation gives its speed at every distance (light pressure and gravity both
//                 fall as 1/r^2, so the sail feels a gravity scaled by (1 - beta), beta = push / pull). It only
//                 goes OUTWARD and cannot brake, so it flies to stars and PAST them; the real path curves away
//                 from the Sun, and it is drawn straight. Between planets it SPIRALS (class SailSpiral below).
//   LaserSail     propellantless, pushed by a laser on Earth (Breakthrough Starshot). The DESIGN is ASSUMED:
//                 Parkin 2018 (Acta Astronautica 152, 370; arXiv:1805.01306) point design, Table 2: a 3.6 g
//                 sailcraft, 4.1 m sail, 200 GW laser, 0.2 c reached after 550 s at 0.13 AU. Nothing is built.
//                 The TRIP is DERIVED: the paper's boost, then a straight coast at 0.2 c; on-board time by
//                 special relativity. From Earth only (the laser is there), to stars only, flying past (no brakes).
//   BrakingSail   propellantless, and it STOPS (operator, 2026-12-10: "start on the braking sail"). After Heller &
//                 Hippke 2017 (ApJL 835, L32; arXiv:1701.08803). The DESIGN is ASSUMED: their fiducial sail, 86 g
//                 on (316 m)^2 = 8.6e-4 g/m^2 for the whole craft, 10 g of it payload; nothing is built. The TRIP
//                 is DERIVED from their Eqs. 3-4: diving to 5 stellar radii, the star's light can take away at most
//                 L/(3 pi c R sigma) * J(1/5) of kinetic energy per kg, minus what its gravity adds on the way in.
//                 The same equation run backwards at the Sun gives the departure speed. The cruise speed is the
//                 smaller of the two, so it can always stop. Needs the star's luminosity, radius and mass
//                 (data/star-radii.json); a star without them is refused. Straight line, constant speed: the
//                 dive to the Sun before leaving and the hours-long dives at each end are not drawn.
export const G0 = 9.80665;                 // m/s^2
export const C_KM_S = 299792.458;
export const AU_KM = 149597870.7;
const SIGMA = 5.670374419e-8;              // W m^-2 K^-4
const DAY_S = 86400;

export class EpsteinDrive {
  static VE_FAN_KM_S = 19000;               // epstein-drive S3: fan-carried, not author-stated
  // the radiator the note calls "generous" for a ship with no visible radiators (emissivity 0.9)
  static RADIATOR = { areaM2: 1000, tempK: 1500, emissivity: 0.9 };
  constructor({ accelG, massT, veKmS = EpsteinDrive.VE_FAN_KM_S }) {
    if (!(accelG > 0 && accelG <= 30)) throw new RangeError(`acceleration ${accelG} g: must be above 0 and at most 30 g (the books' maximum)`);
    if (!(massT > 0)) throw new RangeError(`ship mass ${massT} t: must be above 0`);
    if (!(veKmS > 0 && veKmS < C_KM_S)) throw new RangeError(`exhaust speed ${veKmS} km/s: must be above 0 and below c`);
    Object.assign(this, { kind: 'epstein', tier: 'derived', accelG, massT, veKmS });
    Object.freeze(this);
  }
  get accelMS2() { return this.accelG * G0; }
  // a straight-line trip of dKm, at rest at both ends. Constant PROPER acceleration a (what the crew
  // feels), flip at halfway. Half distance D: peak rapidity phi = acosh(1 + aD/c^2); time on the
  // home clock 2 sqrt((D/c)^2 + 2D/a); time on board 2 (c/a) phi; peak speed c tanh(phi).
  // Propellant (relativistic rocket, exhaust ve in the ship's frame): m0/m1 = exp(2 phi c / ve).
  // For slow trips these are t = 2 sqrt(d/a), dv = 2 sqrt(d a) and Tsiolkovsky, the note's formulas.
  plan(dKm) {
    if (!(dKm > 0)) throw new RangeError(`distance ${dKm} km: must be above 0`);
    const a = this.accelMS2, D = dKm * 1e3 / 2, ve = this.veKmS * 1e3, c = C_KM_S * 1e3;
    const x = a * D / (c * c);
    const phi = x < 1e-6 ? Math.sqrt(2 * x) * (1 - x / 12) : Math.acosh(1 + x);   // series where acosh loses digits
    const tS = 2 * Math.sqrt((D / c) ** 2 + 2 * D / a);
    const tauS = 2 * c / a * phi;
    const peakC = Math.tanh(phi);
    const lnRatio = 2 * phi * c / ve;                // ln(m0/m1)
    const m = this.massT * 1e3, thrustN = m * a;     // at departure (full mass)
    const jetPowerW = 0.5 * thrustN * ve;
    const R = EpsteinDrive.RADIATOR, rejectW = R.emissivity * SIGMA * R.tempK ** 4 * R.areaM2;
    return {
      days: tS / DAY_S, shipDays: tauS / DAY_S, peakC, peakKmS: peakC * C_KM_S,
      dvKmS: 2 * phi * c / 1e3,                      // rapidity change x c (= delta-v when slow)
      propellantFraction: -Math.expm1(-lnRatio),     // 1 - m1/m0
      log10MassRatio: lnRatio / Math.LN10,           // when the fraction rounds to 100%, this is the story
      relativistic: peakC > 0.1,
      thrustN, jetPowerW, massFlowKgS: thrustN / ve,
      heatLeakMax: rejectW / jetPowerW,             // fraction of drive power the hull may absorb
    };
  }
  // speed as a fraction of c after tDays (home clock): hyperbolic motion, mirrored after the flip
  velocityC(dKm, tDays) {
    const T = this.plan(dKm).days * DAY_S, t = Math.min(Math.max(tDays * DAY_S, 0), T), a = this.accelMS2, c = C_KM_S * 1e3;
    const tt = t <= T / 2 ? t : T - t, w = a * tt / c;
    return w / Math.sqrt(1 + w * w);
  }
  // distance covered after tDays (home clock) of a dKm trip (0..dKm)
  distanceAt(dKm, tDays) {
    const T = this.plan(dKm).days * DAY_S, t = Math.min(Math.max(tDays * DAY_S, 0), T), a = this.accelMS2, c = C_KM_S * 1e3;
    const x = tt => c * c / a * (Math.sqrt(1 + (a * tt / c) ** 2) - 1);   // hyperbolic motion from rest
    const s = t <= T / 2 ? x(t) : dKm * 1e3 - x(T - t);
    return s / 1e3;
  }
}

// ---- what the crew sees (special relativity; exact, for the Epstein drive only) --------------------
// A ship moving at beta along unit vector n. A star in rest-frame direction s (unit, from the ship) at
// angle theta from n is SEEN at theta' with cos theta' = (cos theta + beta) / (1 + beta cos theta), in
// the same plane: starlight crowds forward (aberration). Its light is shifted by the Doppler factor
// D = 1 / (gamma (1 - beta cos theta)): ahead D > 1 (bluer, brighter), behind D < 1 (redder, fainter).
// Warp is not special relativity (nobody knows what a warp crew sees), so it gets no effect at all.
export function aberrate(s, n, beta) {
  const c = s.x * n.x + s.y * n.y + s.z * n.z;
  if (!beta) return { ...s };                            // beta < 0 runs it backwards (self-check round trip)
  const cp = (c + beta) / (1 + beta * c), sp = Math.sqrt(Math.max(0, 1 - cp * cp));
  let px = s.x - c * n.x, py = s.y - c * n.y, pz = s.z - c * n.z;
  const pn = Math.hypot(px, py, pz);
  if (pn < 1e-12) return { ...s };                       // dead ahead or dead behind: stays put
  px /= pn; py /= pn; pz /= pn;
  return { x: cp * n.x + sp * px, y: cp * n.y + sp * py, z: cp * n.z + sp * pz };
}
export function dopplerFactor(cosTheta, beta) {
  const g = 1 / Math.sqrt(1 - beta * beta);
  return 1 / (g * (1 - beta * cosTheta));
}

export class WarpDrive {
  constructor({ factor }) {
    if (!(factor >= 1 && factor <= 9)) throw new RangeError(`warp ${factor}: only factors 1 to 9 are modelled (the scale changes above 9)`);
    Object.assign(this, { kind: 'warp', tier: 'conjectured', factor });
    Object.freeze(this);
  }
  get speedC() { return this.factor ** (10 / 3); }
  plan(dKm) {
    if (!(dKm > 0)) throw new RangeError(`distance ${dKm} km: must be above 0`);
    const s = dKm / (this.speedC * C_KM_S);
    // no energy, no fuel: the source has no law for them, so none is printed
    return { days: s / DAY_S, speedC: this.speedC };
  }
  distanceAt(dKm, tDays) {
    return Math.min(Math.max(tDays * DAY_S * this.speedC * C_KM_S, 0), dKm);
  }
}

const GM_SUN_KM3_S2 = 1.32712440018e11;   // IAU 2015 nominal (km^3/s^2)
const SOLAR_CONSTANT_W_M2 = 1361;          // at 1 AU, Kopp & Lean 2011
export class SolarSail {
  // light pressure on a perfect mirror facing the Sun at 1 AU: 2 S / c = 9.08 micro-N/m^2
  static PRESSURE_1AU_N_M2 = 2 * SOLAR_CONSTANT_W_M2 / (C_KM_S * 1000);
  // the Sun's pull at 1 AU, m/s^2
  static G_SUN_1AU = GM_SUN_KM3_S2 * 1e9 / (AU_KM * 1000) ** 2;
  static PRESETS = {
    ikaros: { label: 'IKAROS as flown (2010)', tier: 'measured',
      accel1AU: 1.12e-3 / 315,           // JAXA press release 2010-07-09: 1.12 mN by Doppler tracking; 315 kg
      source: 'JAXA 2010: 1.12 mN of sunlight on a 315 kg craft, by Doppler tracking' },
    thin: { label: 'thin sail, 1 g per square metre (none built)', tier: 'assumed',
      accel1AU: 2 * SOLAR_CONSTANT_W_M2 / (C_KM_S * 1000) / 1e-3,   // a perfect mirror carrying 1 g/m^2 in all
      source: 'a perfect mirror, the whole craft 1 g per square metre' },
  };
  constructor({ preset, r0Km = null }) {
    const p = SolarSail.PRESETS[preset];
    if (!p) throw new RangeError(`no sail called ${preset}`);
    if (r0Km !== null && !(r0Km > 0)) throw new RangeError(`start ${r0Km} km from the Sun: must be above 0`);
    Object.assign(this, { kind: 'sail', tier: p.tier, preset, label: p.label, source: p.source, r0Km,
      accel1AU: p.accel1AU, beta: p.accel1AU / SolarSail.G_SUN_1AU, _t: new Map() });
    Object.freeze(this);
  }
  startingAt(r0Km) { return new SolarSail({ preset: this.preset, r0Km }); }
  // between planets: spiral from the start's distance to the target's (class SailSpiral). Inward needs beta < 1:
  // a sail pushed harder than the Sun pulls would need a steering law this page does not have.
  toOrbit(r1Km) {
    if (this.r0Km === null) throw new RangeError('a sail trip needs its starting distance from the Sun');
    if (Math.abs(r1Km / this.r0Km - 1) < 0.01) throw new RangeError('Start and destination are the same distance from the Sun: a sail spiral cannot help there.');
    if (r1Km < this.r0Km && this.beta >= 1) throw new RangeError(`This sail is pushed ${this.beta.toFixed(2)} times as hard as the Sun pulls. Steering it inward needs a law this page does not have (it would have to hold its sail far off the sunline the whole way); not modelled.`);
    return new SailSpiral({ accel1AU: this.accel1AU, r0Km: this.r0Km, r1Km });
  }
  // speed (km/s) at r km from the Sun: energy, starting on a circular orbit at r0
  speedAt(r) {
    const mu = GM_SUN_KM3_S2, r0 = this.r0Km;
    return Math.sqrt(Math.max(0, mu / r0 + 2 * mu * (1 - this.beta) * (1 / r - 1 / r0)));
  }
  // the smallest beta that leaves the Sun from a circular orbit: 1/2
  _escapeOrThrow() {
    if (this.r0Km === null) throw new RangeError('a sail trip needs its starting distance from the Sun');
    if (!(this.beta > 0.5)) throw new RangeError(`This sail cannot leave the Sun. Sunlight pushes it with ${(this.beta * 100).toPrecision(2)}% ` +
      `of the Sun's pull; a sail facing the Sun needs more than 50% to escape from a circular orbit (energy: v^2/2 = (1 - beta) GM/r at the escape limit).`);
  }
  // cumulative time (s) to n points from r0 to r0 + dKm, evenly spaced in log r; Simpson in u = ln r: dt = r du / v
  _table(dKm) {
    if (this._t.has(dKm)) return this._t.get(dKm);
    const r0 = this.r0Km, N = 2000, u0 = Math.log(r0), h = (Math.log(r0 + dKm) - u0) / N;
    const f = u => Math.exp(u) / this.speedAt(Math.exp(u)), r = [r0], t = [0];
    for (let i = 0; i < N; i++) {
      const a = u0 + i * h;
      t.push(t[i] + h / 6 * (f(a) + 4 * f(a + h / 2) + f(a + h)));
      r.push(Math.exp(a + h));
    }
    const tab = { r, t }; this._t.set(dKm, tab); return tab;
  }
  plan(dKm) {
    if (!(dKm > 0)) throw new RangeError(`distance ${dKm} km: must be above 0`);
    this._escapeOrThrow();
    const tab = this._table(dKm), s = tab.t[tab.t.length - 1];
    const vInf = Math.sqrt(GM_SUN_KM3_S2 / this.r0Km * (2 * this.beta - 1));
    return { days: s / DAY_S, beta: this.beta, startKmS: this.speedAt(this.r0Km), passKmS: this.speedAt(this.r0Km + dKm), vInfKmS: vInf, flyby: true };
  }
  distanceAt(dKm, tDays) {
    const tab = this._table(dKm), ts = tDays * DAY_S, { r, t } = tab, n = t.length - 1;
    if (!(ts > 0)) return 0;
    if (ts >= t[n]) return dKm;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= ts) lo = m; else hi = m; }
    return r[lo] + (r[hi] - r[lo]) * (ts - t[lo]) / (t[hi] - t[lo]) - this.r0Km;
  }
}

export class LaserSail {
  static DESIGN = { cruiseC: 0.2, boostS: 550, boostKm: 0.13 * AU_KM, massG: 3.6, sailM: 4.1, laserGW: 200,
    source: 'Parkin 2018 (Breakthrough Starshot system model, Table 2): 3.6 g, 4.1 m sail, 200 GW laser, 0.2 c after 9 minutes' };
  constructor() {
    Object.assign(this, { kind: 'laser', tier: 'assumed', ...LaserSail.DESIGN });
    Object.freeze(this);
  }
  get gamma() { return 1 / Math.sqrt(1 - this.cruiseC ** 2); }
  get cruiseKmS() { return this.cruiseC * C_KM_S; }
  plan(dKm) {
    if (!(dKm > this.boostKm)) throw new RangeError(`distance ${dKm} km: the laser pushes for ${(this.boostKm / AU_KM).toFixed(2)} AU, so the trip must be longer than that`);
    const coastS = (dKm - this.boostKm) / this.cruiseKmS;
    // the boost's on-board time is counted as Earth time (9 minutes; the difference is under 4 seconds)
    return { days: (this.boostS + coastS) / DAY_S, shipDays: (this.boostS + coastS / this.gamma) / DAY_S,
      cruiseKmS: this.cruiseKmS, cruiseC: this.cruiseC, relativistic: true, flyby: true, lightHomeDays: dKm / C_KM_S / DAY_S,
      kineticGWh: (this.gamma - 1) * this.massG / 1000 * (C_KM_S * 1000) ** 2 / 3.6e12 };
  }
  // during the 9-minute boost the position is drawn as a straight ramp (exact at both ends); then the coast
  distanceAt(dKm, tDays) {
    const t = tDays * DAY_S;
    if (!(t > 0)) return 0;
    const s = t <= this.boostS ? this.boostKm * t / this.boostS : this.boostKm + (t - this.boostS) * this.cruiseKmS;
    return Math.min(s, dKm);
  }
  velocityC(dKm, tDays) { const t = tDays * DAY_S; return t <= 0 ? 0 : t < this.boostS ? this.cruiseC * t / this.boostS : this.cruiseC; }
}

// A sail between planets: it SPIRALS. Planar, heliocentric, the planets on circular coplanar orbits at their
// semi-major axes. Steering is LOCALLY OPTIMAL, not time-optimal: at every moment the sail is turned to raise
// (or lower) the orbit's energy as fast as it can. With the velocity at angle phi from the sunline, the ideal-sail
// force a(r) cos^2(alpha) along the normal at cone angle alpha does work at the rate cos^2(alpha) cos(phi - alpha),
// largest where 2 tan(phi) T^2 + 3 T - tan(phi) = 0, T = tan(alpha): 35.26 degrees on a circular orbit.
// It stops when the sail CROSSES the target's orbit. What is left over is reported, not hidden: its speed relative to a
// planet on that circular orbit at that point (small for a slow spiral: it can stay; large for a fast sail: it flies
// past), and where the real planet is then (phasing, i.e. waiting for the right launch date, is not modelled).
export class SailSpiral {
  static MAX_STEPS = 400000;          // IKAROS to Mars takes 58,000
  static coneFor(phi) {                // the cone angle (from the sunline, toward the velocity) that pumps energy fastest
    const t = Math.tan(phi);
    if (!isFinite(t) || Math.abs(t) > 1e12) return Math.atan(Math.SQRT2 / 2);
    if (Math.abs(t) < 1e-12) return 0;
    // d/d(alpha) of cos^2(alpha) cos(phi - alpha) = 0  <=>  2 tan(phi) T^2 + 3 T - tan(phi) = 0, T = tan(alpha);
    // the root that lies between 0 and phi: '+' while the ship moves away from the Sun (phi < 90 deg), '-' while toward it
    return Math.atan((-3 + (t > 0 ? 1 : -1) * Math.sqrt(9 + 8 * t * t)) / (4 * t));
  }
  // accel1AU: the push at 1 AU on a sail facing the Sun (m/s^2); r0Km, r1Km: circular start and target orbits
  constructor({ accel1AU, r0Km, r1Km, stepsPerOrbit = 400, maxDays = 365.25 * 1e6 }) {
    if (!(accel1AU > 0)) throw new RangeError('the sail needs a push above 0');
    if (!(r0Km > 0 && r1Km > 0) || r0Km === r1Km) throw new RangeError('start and target orbits must differ and be above 0');
    Object.assign(this, { accel1AU, r0Km, r1Km, stepsPerOrbit, maxDays });
    this.result = this._fly();
    Object.freeze(this);
  }
  _acc(x, y, vx, vy, out) {             // km/s^2
    const r2 = x * x + y * y, r = Math.sqrt(r2), g = -GM_SUN_KM3_S2 / (r2 * r);
    const ux = x / r, uy = y / r, phi = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);   // the velocity's angle from the sunline, signed
    // outward: the normal turned from the sunline TOWARD the velocity, cone angle for phi;
    // inward: turned AWAY from it, cone angle for pi - phi (the work is then as negative as it can be)
    const outward = this.r1Km > this.r0Km, p = Math.abs(phi), side = (phi >= 0 ? 1 : -1) * (outward ? 1 : -1);
    const al = SailSpiral.coneFor(outward ? p : Math.PI - p), ca = Math.cos(al), sa = Math.sin(al) * side;
    const Nx = ca * ux - sa * uy, Ny = ca * uy + sa * ux, f = this.accel1AU / 1000 * (AU_KM / r) ** 2 * ca * ca;
    out[0] = g * x + f * Nx; out[1] = g * y + f * Ny;
  }
  _fly() {
    const mu = GM_SUN_KM3_S2, r0 = this.r0Km;
    let x = r0, y = 0, vx = 0, vy = Math.sqrt(mu / r0), t = 0;
    const k1 = [0, 0], k2 = [0, 0], k3 = [0, 0], k4 = [0, 0], track = [[0, x, y]];
    const target = this.r1Km, out = target > r0;
    for (;;) {
      const r = Math.hypot(x, y), h = 2 * Math.PI * Math.sqrt(r ** 3 / mu) / this.stepsPerOrbit;
      this._acc(x, y, vx, vy, k1);
      this._acc(x + h / 2 * vx, y + h / 2 * vy, vx + h / 2 * k1[0], vy + h / 2 * k1[1], k2);
      this._acc(x + h / 2 * (vx + h / 2 * k1[0]), y + h / 2 * (vy + h / 2 * k1[1]), vx + h / 2 * k2[0], vy + h / 2 * k2[1], k3);
      this._acc(x + h * (vx + h / 2 * k2[0]), y + h * (vy + h / 2 * k2[1]), vx + h * k3[0], vy + h * k3[1], k4);
      const nx = x + h * (vx + h / 6 * (k1[0] + k2[0] + k3[0])), ny = y + h * (vy + h / 6 * (k1[1] + k2[1] + k3[1]));
      const nvx = vx + h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), nvy = vy + h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      x = nx; y = ny; vx = nvx; vy = nvy; t += h;
      track.push([t / DAY_S, x, y]);
      const rn = Math.hypot(x, y);
      if (out ? rn >= target : rn <= target) break;
      // guards: a sail that is not getting there must end with a reason, not run (or fill memory) forever
      if (rn < 0.01 * AU_KM) throw new RangeError('The sail fell into the Sun on the way: this steering cannot get it there.');
      if (track.length > SailSpiral.MAX_STEPS) throw new RangeError(`the spiral needed more than ${SailSpiral.MAX_STEPS.toLocaleString('en')} steps without reaching the orbit: not flown`);
      if (t / DAY_S > this.maxDays) throw new RangeError(`the sail needs more than ${Math.round(this.maxDays / 365.25).toLocaleString('en')} years to get there`);
    }
    const r = Math.hypot(x, y), v = Math.hypot(vx, vy), hz = x * vy - y * vx, en = v * v / 2 - mu / r;
    const e = Math.sqrt(Math.max(0, 1 + 2 * en * hz * hz / (mu * mu)));
    const turns = track.reduce((acc, p, i) => i ? acc + Math.abs(Math.atan2(track[i - 1][1] * p[2] - track[i - 1][2] * p[1], track[i - 1][1] * p[1] + track[i - 1][2] * p[2])) : 0, 0) / (2 * Math.PI);
    // a planet on the circular orbit at this point moves at sqrt(mu/r) along the counterclockwise tangent (-y, x)/r
    const vc = Math.sqrt(mu / r), relKmS = Math.hypot(vx + vc * y / r, vy - vc * x / r);
    return { days: t / DAY_S, endKm: { x, y }, endVel: { x: vx, y: vy }, rKm: r, ecc: e, vCircTarget: Math.sqrt(mu / target),
      speedKmS: v, relKmS, turns, track };
  }
  // position (km, in the orbit plane; x toward the start point) at time tDays: linear between integration steps
  at(tDays) {
    const tr = this.result.track, n = tr.length - 1;
    if (!(tDays > 0)) return { x: tr[0][1], y: tr[0][2] };
    if (tDays >= tr[n][0]) return { x: tr[n][1], y: tr[n][2] };
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m][0] <= tDays) lo = m; else hi = m; }
    const f = (tDays - tr[lo][0]) / (tr[hi][0] - tr[lo][0]);
    return { x: tr[lo][1] + (tr[hi][1] - tr[lo][1]) * f, y: tr[lo][2] + (tr[hi][2] - tr[lo][2]) * f };
  }
}

const L_SUN_W = 3.828e26;                   // IAU 2015 nominal
const R_SUN_KM = 695700;                   // IAU 2015 nominal
export class BrakingSail {
  static DESIGN = { sigmaGM2: 8.6e-4, massG: 86, payloadG: 10, sideM: 316, dipRadii: 5,
    source: 'Heller & Hippke 2017 (ApJL 835, L32): 86 g on a (316 m)^2 sail, 8.6e-4 g per square metre, 10 g payload' };
  static SUN = { name: 'the Sun', lLsun: 1, rRsun: 1, mMsun: 1 };
  // J(x0) = integral from 0 to x0 of [1 - (1 - x^2)^(3/2)] / x^2 dx, x = R/r: Eq. 3 with r -> R/x, in closed form
  static J(x0) {
    if (!(x0 > 0 && x0 <= 1)) throw new RangeError(`x0 = ${x0}: the closest pass must be at or above the star's surface`);
    const w = Math.sqrt(1 - x0 * x0);
    return -(1 - w ** 3) / x0 + 1.5 * (x0 * w + Math.asin(x0));
  }
  // Eq. 3, as speed squared ((km/s)^2): twice the kinetic energy per kg the star's light can take away in one
  // frontal dive to dipRadii stellar radii. A FLY-BY keeps all of it: the speed gravity adds on the way in, it
  // takes back on the way out. A FULL STOP (Eq. 4) loses the way out, so gravity is subtracted there.
  static _need(star) {
    for (const f of ['lLsun', 'rRsun', 'mMsun']) if (!(star[f] > 0)) throw new RangeError(`${star.name}: no ${f === 'lLsun' ? 'luminosity' : f === 'rRsun' ? 'radius' : 'mass'} known, so a braking sail cannot be planned there`);
  }
  static photonV2(star, sigmaGM2 = BrakingSail.DESIGN.sigmaGM2, dipRadii = BrakingSail.DESIGN.dipRadii) {
    BrakingSail._need(star);
    const Rm = star.rRsun * R_SUN_KM * 1000, sigma = sigmaGM2 / 1000;
    return 2 * star.lLsun * L_SUN_W / (3 * Math.PI * C_KM_S * 1000 * Rm * sigma) * BrakingSail.J(1 / dipRadii) / 1e6;
  }
  // Eq. 4: the most speed (km/s) the star's light can take away in one full stop at dipRadii stellar radii
  static stopSpeedKmS(star, sigmaGM2 = BrakingSail.DESIGN.sigmaGM2, dipRadii = BrakingSail.DESIGN.dipRadii) {
    const gravity = 2 * star.mMsun * GM_SUN_KM3_S2 / (dipRadii * star.rRsun * R_SUN_KM);
    const v2 = BrakingSail.photonV2(star, sigmaGM2, dipRadii) - gravity;
    if (!(v2 > 0)) throw new RangeError(`${star.name} is too dim for this sail: its gravity at ${dipRadii} stellar radii adds more speed than its light can take away`);
    return Math.sqrt(v2);
  }
  // via: stars passed on the way (fly-bys, each taking what it can, first come first), legsKm: the straight legs
  // (from the start to via[0], ..., from the last via to the end). Without via, one leg.
  // launchKmS: null = it leaves on sunlight (the Sun's Eq. 4); a number = launched at that speed by something else
  // (the paper's chain: 13,800 km/s, "a laser launch system or alternative technologies"; no design is modelled)
  constructor(star = null, r0Km = null, via = [], legsKm = null, launchKmS = null) {
    Object.assign(this, { kind: 'brake', tier: 'assumed', ...BrakingSail.DESIGN, star, r0Km, via, legsKm, launchKmS });
    Object.freeze(this);
  }
  forStar(star) { return new BrakingSail(star, this.r0Km, this.via, this.legsKm, this.launchKmS); }
  startingAt(r0Km) { return new BrakingSail(this.star, r0Km, this.via, this.legsKm, this.launchKmS); }
  routed(via, legsKm) {
    if (legsKm.length !== via.length + 1 || !legsKm.every(d => d > 0)) throw new RangeError(`a route past ${via.length} stars needs ${via.length + 1} legs, each above 0 km`);
    return new BrakingSail(this.star, this.r0Km, via, legsKm, this.launchKmS);
  }
  launchedAt(kmS) {
    if (!(kmS > 0 && kmS < C_KM_S)) throw new RangeError(`launch speed ${kmS} km/s: must be above 0 and below light`);
    return new BrakingSail(this.star, this.r0Km, this.via, this.legsKm, kmS);
  }
  plan(dKm) {
    if (!(dKm > 0)) throw new RangeError(`distance ${dKm} km: must be above 0`);
    if (!this.star) throw new RangeError('a braking sail needs the star it will stop at');
    const legs = this.via.length ? this.legsKm : [dKm];
    if (Math.abs(legs.reduce((a, b) => a + b, 0) / dKm - 1) > 1e-9) throw new RangeError(`the legs add up to ${legs.reduce((a, b) => a + b, 0)} km, not the trip's ${dKm} km`);
    const departKmS = this.launchKmS ?? BrakingSail.stopSpeedKmS(BrakingSail.SUN), stopKmS = BrakingSail.stopSpeedKmS(this.star);
    const budgets = this.via.map(s => BrakingSail.photonV2(s));
    // the fastest arrival the fly-bys plus the final stop can absorb: an UPPER bound (frontal dives; the real
    // dives must also turn the sail toward the next star, which costs some of it)
    const absorbKmS = Math.sqrt(stopKmS ** 2 + budgets.reduce((a, b) => a + b, 0));
    const cruiseKmS = Math.min(departKmS, absorbKmS);
    const speeds = [cruiseKmS], used = [];
    for (const b of budgets) {
      const v = speeds[speeds.length - 1], next = Math.sqrt(Math.max(v * v - b, stopKmS ** 2, 0));
      used.push(next < v ? (v * v - next * next) / b : 0); speeds.push(Math.min(v, next));
    }
    const legDays = legs.map((d, i) => d / speeds[i] / DAY_S);
    // falling from rest straight into the Sun from r0 takes (pi/2) sqrt(r0^3 / 2GM); shown, not counted
    const fallDays = this.r0Km > 0 && this.launchKmS === null ? Math.PI / 2 * Math.sqrt(this.r0Km ** 3 / (2 * GM_SUN_KM3_S2)) / DAY_S : null;
    return { days: legDays.reduce((a, b) => a + b, 0), cruiseKmS, departKmS, stopKmS, absorbKmS,
      limitedBy: absorbKmS < departKmS ? 'braking' : 'departure', launched: this.launchKmS !== null, flyby: false, fallDays,
      kineticGWh: 0.5 * this.massG / 1000 * (cruiseKmS * 1000) ** 2 / 3.6e12,
      legs: legs.map((km, i) => ({ km, kmS: speeds[i], days: legDays[i] })), used };
  }
  distanceAt(dKm, tDays) {
    let t = tDays * DAY_S, s = 0;
    if (!(t > 0)) return 0;
    for (const L of this.plan(dKm).legs) { const lt = L.km / L.kmS; if (t <= lt) return s + t * L.kmS; s += L.km; t -= lt; }
    return dKm;
  }
  velocityC(dKm, tDays) {
    let t = tDays * DAY_S; if (!(t > 0)) return 0;
    const legs = this.plan(dKm).legs;
    for (const L of legs) { const lt = L.km / L.kmS; if (t <= lt) return L.kmS / C_KM_S; t -= lt; }
    return legs[legs.length - 1].kmS / C_KM_S;
  }
}

// Aim where the target WILL be: arrival time t solves t = T(|target(t0 + t) - from|).
// Fixed-point iteration; converged when the arrival time stops moving by more than a second.
export function intercept(drive, fromKm, targetAt, t0Days, maxIter = 50) {
  const dist = p => Math.hypot(p.x - fromKm.x, p.y - fromKm.y, p.z - fromKm.z);
  let t = drive.plan(dist(targetAt(t0Days))).days, iterations = 0, converged = false;
  while (iterations < maxIter) {
    iterations++;
    const next = drive.plan(dist(targetAt(t0Days + t))).days;
    const step = Math.abs(next - t) * DAY_S; t = next;
    if (step < 1) { converged = true; break; }
  }
  const aim = targetAt(t0Days + t);
  return { days: t, aim, dKm: dist(aim), iterations, converged };
}
