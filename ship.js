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
