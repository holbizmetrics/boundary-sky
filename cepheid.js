// cepheid.js -- how a Cepheid's brightness rides its pulsation. Pure functions, no state, no drawing.
//
// A Cepheid physically breathes: it swells and shrinks on a fixed period, and its brightness rides with
// it. The PERIOD and the apparent-magnitude range are MEASURED (they come in with the star's data); the
// light-curve SHAPE here is a knowing derived-simplification: real Cepheid curves rise fast and fall
// slow (a sawtooth, not a sine), and that asymmetry is itself a measured signature, so it is honoured
// with a piecewise ramp rather than a sine. Moved out of index.html on 2026-12-02 as one slice (no
// behaviour change); the page's own pulsation self-check holds unchanged.
export const CEPHEID_RISE_FRAC = 0.25;       // fraction of the period spent brightening (fast rise)

// p: { period_days, mag_bright, mag_faint }. Returns the apparent magnitude at simDays (phase 0 = brightest).
export function pulsationMag(p, simDays) {
  const phase = ((simDays / p.period_days) % 1 + 1) % 1; // 0 at maximum brightness
  const span = p.mag_faint - p.mag_bright;
  // phase 0 = brightest; dim slowly to the trough, then brighten fast back to 0
  return phase < (1 - CEPHEID_RISE_FRAC)
    ? p.mag_bright + span * (phase / (1 - CEPHEID_RISE_FRAC))            // slow decline
    : p.mag_faint - span * ((phase - (1 - CEPHEID_RISE_FRAC)) / CEPHEID_RISE_FRAC); // fast rise
}
// apparent brightness relative to the star's own maximum: flux = 10^(-0.4 x magnitude difference)
export const magBrightness = (mag, magBright) => Math.pow(10, -0.4 * (mag - magBright));
