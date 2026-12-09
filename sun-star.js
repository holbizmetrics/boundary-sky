// sun-star.js -- the Sun seen from far away: one star among the others.
//
// Far from home (a station or a ship beyond ~2,000 AU) the Sun's drawn sphere is behind the far clip
// plane, so the Sun is drawn as a point in its true direction, like every other star. This class OWNS
// that point and enforces two rules:
//   1. it is shown only when the page says the observer is far out, and never in the distance-ladder view;
//   2. its brightness is what the Sun's light really has left at that distance (inverse-square law), by
//      the SAME colour rule the nearest stars use (passed in), so the Sun is not a special decoration.
// Numbers and their tiers:
//   ABS_MAG_V  4.81   MEASURED: Willmer 2018, ApJS 236, 47 (Vega system, about +-0.02 mag)
//   ABS_MAG_G  4.67   MEASURED: Casagrande & VandenBerg 2018, MNRAS 479, L102 (Gaia G)
//   BP_RP      0.82   MEASURED: same paper (Gaia DR3 later found 0.818 +- 0.029)
//   apparent magnitude from a distance: DERIVED, m = M + 5 log10(d / 10 pc)
// The marker moved out of index.html on 2026-12-02 as one slice; the magnitude is new.
// 2026-12-09: the label also names the constellation the Sun is in, on Earth's star map (env.constellationOf,
// constellation.js), for the TRUE direction to the Sun: a fast ship's aberration bends what is seen, not the map.
export const PC_KM = 3.0856775814913673e13;
const LY_KM = 9460730472580.8;

export class SunAsStar {
  static ABS_MAG_V = 4.81;
  static ABS_MAG_G = 4.67;
  static BP_RP = 0.82;

  // how bright the Sun looks from dKm away (a smaller number is brighter; 6 is the naked-eye limit)
  static apparentMag(dKm, absMag = SunAsStar.ABS_MAG_V) {
    if (!(dKm > 0)) throw new RangeError(`distance ${dKm} km: must be above 0`);
    return absMag + 5 * Math.log10(dKm / PC_KM / 10);
  }

  // env: { THREE, scene, colourOf(star, mag), shell, constellationOf?(sceneDir) -> name } -- shell: the radius the sky is drawn on
  constructor(env) {
    this.env = env;
    const { THREE } = env;
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));
    this.marker = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff4d6, size: 6, sizeAttenuation: false }));
    this.marker.visible = false;
    env.scene.add(this.marker);
    this.dKm = null;
    this.constellation = null;
  }

  get visible() { return this.marker.visible; }
  get mag() { return this.visible ? SunAsStar.apparentMag(this.dKm) : null; }

  // show: the observer is far out. observerKm: where the observer is (Sun at the origin).
  // centre: where the sky sphere is centred (scene units). dir: the direction the Sun is SEEN in.
  frame({ show, observerKm, centre, dir }) {
    this.marker.visible = !!show;
    if (!show) { this.dKm = null; this.constellation = null; return; }
    this.dKm = Math.hypot(observerKm.x, observerKm.y, observerKm.z);
    this.constellation = this.env.constellationOf ? this.env.constellationOf({ x: -observerKm.x, y: -observerKm.y, z: -observerKm.z }) : null;
    const s = this.env.shell;
    this.marker.position.set(centre.x + dir.x * s, centre.y + dir.y * s, centre.z + dir.z * s);
    const c = this.env.colourOf({ bp_rp: SunAsStar.BP_RP }, SunAsStar.apparentMag(this.dKm));
    this.marker.material.color.setRGB(c[0], c[1], c[2]);
  }

  // the label beside the point
  labelText() {
    if (!this.visible) return 'Sun';
    const m = this.mag, ly = this.dKm / LY_KM;
    const eye = m <= 6 ? '' : ', too faint for the naked eye';
    const where = this.constellation ? `, in ${this.constellation}` : '';
    return `Sun: magnitude ${m.toFixed(1)} from here (${ly < 10 ? ly.toFixed(2) : Math.round(ly)} ly)${where}${eye}`;
  }

  // decidable self-check; every arm can fail
  static selfCheck({ auKm, proximaKm }) {
    const M = SunAsStar.ABS_MAG_V, f = SunAsStar.apparentMag;
    const at10 = Math.abs(f(10 * PC_KM) - M) < 1e-12;                               // 10 pc: the definition
    const twice = Math.abs(f(2e14) - f(1e14) - 5 * Math.log10(2)) < 1e-12;          // twice as far: 1/4 the light
    // held out: the Gaia absolute magnitude must give the apparent G magnitude the CNS5 catalogue adopts
    // for the Sun at 1 AU (-26.90, Golovin et al. 2023); neither number was fitted here
    const g1au = f(auKm, SunAsStar.ABS_MAG_G), heldOut = Math.abs(g1au - (-26.90)) < 0.005;
    const planted = !(Math.abs(M + 2.5 * Math.log10(auKm / PC_KM / 10) - f(auKm)) < 1);   // a 2.5 for the 5 must differ
    const prox = f(proximaKm), proxOK = prox > 0.2 && prox < 0.6;                   // a bright star, not a sun
    let refused = false; try { f(0); } catch (e) { refused = e instanceof RangeError; }
    return { pass: at10 && twice && heldOut && planted && proxOK && refused,
      lines: [`from 10 pc the Sun has its absolute magnitude ${M} (${at10 ? 'OK' : 'FAIL'}); twice as far is ${(5 * Math.log10(2)).toFixed(3)} mag fainter (${twice ? 'OK' : 'FAIL'})`,
        `held out: at 1 AU in Gaia G ${g1au.toFixed(2)} vs the catalogue's -26.90 (${heldOut ? 'OK' : 'FAIL'}); planted 2.5-for-5 caught (${planted ? 'OK' : 'FAIL'})`,
        `from Proxima the Sun is magnitude ${prox.toFixed(2)} (${proxOK ? 'OK' : 'FAIL'}); distance 0 refused (${refused ? 'OK' : 'FAIL'})`] };
  }
}
