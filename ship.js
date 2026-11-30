// ship.js -- the ship's drives: physics only, no drawing (index.html draws; tests import this).
//
// Two drives, from holbizmetrics/Researches, with their honesty tier carried by the object:
//   EpsteinDrive  DERIVED  -- epstein-drive/README.md + epstein_calc.py: flip-and-burn
//                 (accelerate half way, flip, decelerate), Tsiolkovsky propellant, jet power,
//                 heat-leak limit. Newtonian: every trip here stays below ~0.1c (the note checks it).
//                 One input is not physics but fan lineage: exhaust speed 19,000 km/s.
//   WarpDrive     CONJECTURED -- warp-drive-feasibility/README.md: no known way to build one and no
//                 known energy-vs-speed law, so it gives speed -> time and NOTHING else.
//                 Speed: the warp-factor scale w^(10/3) c, used only for factors 1..9, where it
//                 reproduces that note's table (1c, 10c, 214c, 1024c, 1516c).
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
  // a straight-line trip of dKm, at rest at both ends
  plan(dKm) {
    if (!(dKm > 0)) throw new RangeError(`distance ${dKm} km: must be above 0`);
    const a = this.accelMS2, d = dKm * 1e3, ve = this.veKmS * 1e3;
    const tS = 2 * Math.sqrt(d / a);                 // t = 2 sqrt(d/a)
    const dv = a * tS;                               // = 2 sqrt(d a)
    const m = this.massT * 1e3, thrustN = m * a;     // at departure (full mass)
    const jetPowerW = 0.5 * thrustN * ve;
    const R = EpsteinDrive.RADIATOR, rejectW = R.emissivity * SIGMA * R.tempK ** 4 * R.areaM2;
    return {
      days: tS / DAY_S, peakKmS: dv / 2e3, dvKmS: dv / 1e3, peakC: dv / 2e3 / C_KM_S,
      propellantFraction: 1 - Math.exp(-dv / ve),   // Tsiolkovsky
      thrustN, jetPowerW, massFlowKgS: thrustN / ve,
      heatLeakMax: rejectW / jetPowerW,             // fraction of drive power the hull may absorb
    };
  }
  // distance covered after tDays of a dKm trip (0..dKm)
  distanceAt(dKm, tDays) {
    const T = this.plan(dKm).days * DAY_S, t = Math.min(Math.max(tDays * DAY_S, 0), T), a = this.accelMS2;
    const s = t <= T / 2 ? 0.5 * a * t * t : dKm * 1e3 - 0.5 * a * (T - t) ** 2;
    return s / 1e3;
  }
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
