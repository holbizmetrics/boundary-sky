# boundary-sky

> A solar-system simulation that **renders the boundary of knowledge and labels it.**
> NASA's Eyes shows the confirmed. This shows confirmed, derived, and conjectured —
> each object and each behavior carrying its provenance, like a falsifier register
> for the sky. Consistency over quantity (the Frontier: Elite II lesson: a small,
> trustworthy sky beats a big vague one).

Born 2026-07-19, Holger + Eve, on a phone. A play-and-learn project — built to be
read, poked, and corrected.

## The three tiers

Every rendered thing declares one of:

| Tier | Meaning |
|---|---|
| `measured` | Observed/published data (ephemerides, fact sheets). Source cited. |
| `derived` | Follows from current physics/math applied to measured data. Nobody voted; the equations did. |
| `conjectured` | Consistent with everything known, unconfirmed. **Ships with its falsifier**: the observation that would kill it. |

Plus one honesty tier for the renderer itself:

| Tier | Meaning |
|---|---|
| `derived-simplification` | A knowing approximation in the *rendering* (e.g. v0's circular Moon orbit). Labeled, with the correction path named. |
| `decorative` | Not data at all (e.g. the random starfield). Labeled so nobody mistakes scenery for sky. |

## The correction rule (the PCLA move)

**A correction is the system working, not failing.** Labels are never erased —
they are appended. Demotions, promotions, and falsifications go to
`provenance-log.jsonl` (append-only, one JSON record per line). The record of
being wrong is the credibility.

## Run it

```
python -m http.server 8138
# open http://localhost:8138/
```

One codebase, four targets: Three.js on WebGL2 — Android phone, Android tablet,
Linux, Windows. No installs. (WebGPU deliberately avoided: not yet everywhere.)

**The first minute.** A first visit opens with one question instead of an explanation:
*how far away is the Moon?* The visitor flips **radii ×20** themselves and sees the
bodies grow while the Earth–Moon number stays put. Time is **paused** while the card is
open, because at 1 s = 1 day the Moon's elliptical orbit would move that number on its
own and fake the answer. Shown once per browser; tap ☰, then "show tour again" (or add `?intro` to the URL).

**Keyboard** (mouse and touch work as before; press `?` in the page for this list):
`+`/`-` or PageUp/PageDown zoom · arrows rotate around the followed body · Shift+arrows pan ·
`R` reset view · `L` labels · `X` radii ×20 · `D` distance ladder · `[`/`]` slower/faster time ·
Space pause · `Esc` closes the list. Keys are ignored while a form field has focus or with
Ctrl/Alt/Cmd held, so browser shortcuts keep working.
(From Astra's review, 2026-11-22.)

## Help, version, first visit

`help.html` lists every feature, every key, and what measured / derived / conjectured mean. A first
visit opens a see-through welcome over the running sky ("Take the tour" / "Just look"). The version
(date · commit · deploy run) is written by the gated deploy into `version.json` and shown in the panel
and on the help page; a copy that was not deployed says "dev build" instead of inventing a number.

## The nearest stars

All 325 stars within 10 parsecs (33 light-years) with a measured parallax, in `data/near-stars.json`,
built by `tools/build-near-stars.py` (the record of both queries; re-run it to refresh).
After building, `tools/align-near-stars.py` does three things. It puts every position at one date, J2016.0
(the SIMBAD stars moved there from J2000.0 by their measured proper motions). It removes a star counted
twice: SIMBAD's "70 Oph" was Gaia's "70 Oph A", 2.3″ away (listed in `_source.removed_duplicates`). And it
gives every star system one distance (operator rulings 2026-12-07 for Sirius, 2026-12-08 for all): stars
within 300″ of each other are one system (41 systems, 84 stars; about 0.03 such pairs would be expected by
chance), and every member takes its brightest member's parallax, keeping its own in `parallax_own_mas`.
Why: a parallax error of 0.2 mas at 10 pc is ~4,000 AU along the line of sight, so companions were drawn
thousands of AU apart in depth: Wolf 424 A and B 30,515 AU, now 5 AU; Sirius A and B 6,856 AU, now 19.1.
Not used: "keep apart if the parallaxes disagree", because the closest real pairs (Wolf 424, AT Mic,
G 9-38) disagree by 8 to 11 σ. Residual: "brightest" compares Gaia G with SIMBAD V where a system mixes
the two (Sirius and HD 156384 do; checked 2026-12-11 with `systems()` in `tools/align-near-stars.py`).

The stars, their drawing and self-check are the class `NearStars` in `near-stars.js`; `index.html` only wires it in.

- **Gaia DR3** (ESA), via the ARI Heidelberg mirror: 315 stars, parallax > 100 mas, measured to
  better than 10%. ESA's own archive address answered every path with the same web page on
  2026-11-30, hence the mirror.
- **SIMBAD** (CDS), via the IDIA mirror (the main server said "currently unavailable"): the names
  (314 of 315 Gaia stars matched; 24 have proper names) and 11 bright stars Gaia DR3 does not
  measure (Sirius, α Cen A and B, Vega, Procyon, Altair, Fomalhaut, …), each with its own parallax and
  bibcode. One of them, "70 Oph", turned out to be Gaia's "70 Oph A" counted twice, so 10 remain.
- Not here: brown dwarfs and stars too faint for Gaia (SIMBAD lists ~584 objects within 10 pc).
- Self-check `[boundary-sky stars]`: counts by source, all within 10 pc, unique ids; Proxima's
  app value against Gaia's (768.06 vs 768.07 mas); a planted ×2 parallax is caught; moving 1 AU
  sideways shifts every star by its own measured parallax.

## Code layout

`index.html` wires the page; self-contained pieces live in their own modules, each a class that owns
its state and enforces its rules, with a browser-free test that loads the SERVED copy (so a planted
bug reaches it): `orbit.js` (Kepler), `ship.js` (drives, relativity), `near-stars.js` (the nearest
stars), `station.js` (the station's placement rules, position and period), `sun-star.js` (the Sun seen
from far away: its point, and its magnitude from there), `host-stars.js` (a star you have travelled to,
drawn as a sun, with its true-size disc), `cepheid.js` (the Cepheid light curve; pure functions),
`sky-geometry.js` (RA/Dec into the scene, and the distance-ladder scale; pure functions),
`constellation.js` (which of the 88 IAU constellations a direction is in: Roman 1987's 357 boundary strips
in `data/constellations.json`, after precessing J2000 to B1875; checked against astropy's `get_constellation`
on 3,007 points, `tests/constellation-reference.json`; the Sun's label far from home names its constellation),
`label-layout.js` (where each name goes: its row, wrapping, or the left of its point near the right edge).

Star radii (`data/star-radii.json`, built by `tools/build-star-radii.py`): Gaia DR3 FLAME radii for 147
of the 315 Gaia stars (modelled from brightness and distance, not measured discs), and interferometric
radii from papers for Sirius A, Procyon A, Fomalhaut, α Cen A and B. Luminosity and mass (for the braking sail):
Gaia DR3 FLAME for the stars that have them (34 with both), papers for Sirius A (Liebert 2005, Bond 2017),
α Cen A and B (Kervella 2017), and Proxima's mass (Mann 2015 relation, as used by Kervella 2020); 38 stars in all.
The tool now reads ESA's Gaia archive: Heidelberg's mirror answered with server errors on 2026-12-10, and ESA
returned the same 147 radii to 4 decimals. The page's self-check holds
Gaia's modelled radius against a measured one where both exist: Proxima +5.3%, Barnard's star +0.6%.

## The ship

☰ → *ship* flies a straight trip, aimed at where the destination will be on arrival, with a drive
from `holbizmetrics/Researches`. The physics is in `ship.js` (no drawing; the tests import it).

- **Epstein** (`derived`, from `epstein-drive/`): flip-and-burn time 2·√(d/a), rocket-equation
  propellant, jet power, and the heat-leak limit (~5.5 ppm at 1 g / 500 t), the note's own headline.
  The exhaust speed (19,000 km/s) is a fan figure and is labelled so.
- **Warp** (`conjectured`, from `warp-drive-feasibility/`): speed = factor^(10/3) × c for factors
  1–9, time only. No energy or fuel number: the source has no law for one.
- **Solar sail** (propellantless; operator ruling 2026-12-09): the push is `measured` for IKAROS (JAXA 2010,
  1.12 mN on 315 kg, β = 0.0006: it cannot leave the Sun, and the panel says so) and `assumed` for a 1 g/m²
  perfect mirror (β = 1.53); the trip is `derived` by energy conservation, sail facing the Sun from a circular
  orbit, to stars only, flying past (no braking modelled). `tests/t-sail.mjs` checks the time against its own
  step-by-step simulation (29,764 years to Proxima from 1 AU, both). The EmDrive is named as refused, not flown.
  **Between planets** (`SailSpiral`): it spirals, RK4, tilted at every moment to gain (or shed) orbital energy fastest
  (locally optimal, not time-optimal); stops on crossing the target's orbit and reports the speed off a planet's
  motion there and the planet's actual phase. IKAROS to Mars: ~203 years, 145 turns, 0.02 km/s off; thin sail ~2
  months, flies past; inward refused for β ≥ 1. `tests/t-spiral.mjs`: tilt vs brute force, a slow spiral vs a hand
  formula (71.8 vs 72.0 years), a leapfrog integrator in the test (within 0.1%).
- **Laser sail** (propellantless; design `assumed`: Parkin 2018, Starshot system model, Table 2: 3.6 g, 4.1 m
  sail, 200 GW, 0.2 c after 550 s at 0.13 AU): trip `derived`, boost then coast at 0.2 c, on-board clock by
  special relativity (21.2 years to Proxima on Earth, 20.8 on board). From Earth only, to stars only, flying past.
  Held-out check: 3.6 g at 0.2 c is 1.85 GWh of kinetic energy, the paper gives 1.9.
- **Braking sail** (propellantless; design `assumed`: Heller & Hippke 2017, ApJL 835, L32: 86 g on (316 m)²,
  8.6e-4 g/m²): trip `derived` from their Eqs. 3-4. The target star's light stops it in one dive to 5 stellar
  radii, less what its gravity adds; the same equation at the Sun gives the departure (11,633 km/s). It cruises at
  the smaller speed and STOPS: 113 years to α Cen A, about 1,160 to Proxima (Gaia's dimmer Proxima). Needs the
  star's luminosity, radius and mass; stars without them are refused. `tests/t-brake.mjs` holds it to the paper's
  printed numbers with the paper's inputs, and integrates Eq. 3 step by step against the page's closed form.
  **Chained** ("via α Cen A and B", to Proxima only): fly-bys keep their whole light budget (no gravity term),
  only the final stop pays gravity. From sunlight's 11,633 km/s, α Cen A alone brakes it to Proxima's 1,101 (80% of
  its budget; Toliman not needed): 174 years against ~1,160 straight. The fly-by budget is an upper bound (frontal
  dives): for the paper's laser-launched chain it gives 15,771 km/s against their simulated 13,800.
  **Laser-launched** at the paper's 13,800 km/s (no laser design modelled; from Earth): A brakes it to 4,709 km/s
  (all its budget), Toliman to 1,101 (27% of its): 156 years (95 to α Cen A, as the paper). The paper's 13,800 and
  1,280 km/s are the graphene sail's (7.6e-4 g/m²: 13,801 and 1,277 here); the 86 g sail stops 1,198 at their Proxima.
- **To the stars**: the named nearest stars are destinations (the ship stops 1 AU short). Epstein is
  computed relativistically (constant proper acceleration, relativistic rocket equation): the note's
  numbers inside the solar system to <0.1%, and to the stars two clocks and the fuel wall (Proxima at
  1 g: 5.9 y Earth / 3.5 y on board, 95% of light, 10^25.1 times the arrival mass). Beyond the note,
  and labelled so. While the camera follows the ship, the sky is drawn from the ship.
- **On board** (view button): the sky as the crew sees it. Aberration is exact special relativity
  (`aberrate` in `ship.js`); the Doppler tint and brightness are qualitative from D (no spectra).
  Decorative background hidden on board; warp gets no effect (unknown physics, said so).
- Self-check `[boundary-sky ship]`: the note's 12 printed travel times, 4 propellant fractions,
  46.6 TW and 5.5 ppm, the warp speeds; a planted "no flip" formula must fail; an Earth→Mars
  intercept must land on Mars. Gravity on the ship is not modelled (said on `ship.html`).

## The dated sky

The sky opens at **today's date** (top: ⏸/▶, a date field, **now**). Every orbit's starting point is
fitted to JPL Horizons (each body's `mean_anomaly_at_j2000_deg`, with its source and its measured error
on five dates in `bodies.json`). Measured against JPL from 1979 to 2026: planets, Pluto and both comets
within 0.27°; the Galilean moons within 2°; Ceres within 2.5° and the Moon within 11° (bodies a
fixed ellipse cannot follow). Titan and Triton are within 6.7° and 4.8° since their orbit planes were
**corrected on 2026-11-29**: they had been drawn up to 28° and 69° off (planet-equator elements used in
the ecliptic frame; the record is in `provenance-log.jsonl`).

**The 24 large moons** (radius ≥ 100 km, added 2026-11-29 from JPL): orbit planes from JPL; each moon's
MEAN period and start point are fitted to JPL positions 1975–2030 (the period at one instant drifts over
thousands of orbits). 13 of the 17 new ones stay within 2.7° (Miranda 8.6°) from 1979 to 2026. Mimas,
Enceladus, Hyperion and Janus cannot be followed by a fixed ellipse (resonances, Titan's pull, Janus'
orbit swap; for Enceladus the cause is not established) and say so in their data and in the page's check. On Voyager 1's flyby day, 5 March 1979,
the probe passes the app's Jupiter at 1.7 million km (JPL: 0.35).

## Tests

`node tests/run.mjs` runs the browser suite: every page loads with no errors and prints every
self-check it should (a check that silently stops running fails), the tour card on the S10's real
page size, labels, keyboard, the station and go-to-body navigation, and both experiments' reveals.
`node tests/run.mjs --mutants` plants one known bug per area (`tests/mutants.mjs`) and requires the
test aimed at it to go red, because a test that only ever passes has been shown to run, not to work.

Setup once: `npm install --no-save playwright@1.63.0 three@0.160.0 && npx playwright install chromium`.
Tests use a local copy of three.js, never the CDN, so they need no network.

CI (`.github/workflows/ci.yml`) runs both on every PR. `deploy.yml` publishes master **only if both
pass**; otherwise the site keeps the last good version. That gate needs one setting by the repo
owner: Settings → Pages → Source = **GitHub Actions** (reversible).

## What v0 is

Earth and Moon. **True scale by default** — the Moon is far, and everyone's
mental image is wrong by about a factor of ten; this is the uncomfortable magic.
A labeled toggle offers `radii ×20` visibility mode — the toggle itself is the
first boundary label: even the rendering's lies are declared.

Known residuals, named on purpose (see `data/bodies.json` →
`render_approximations`):
- ~~Moon orbit drawn circular~~ **retired 2026-07-19 (rung 2)** — now a full
  Keplerian ellipse (e=0.0549, i=5.145°, Ω, ω), with a page-load self-check
  (perigee/apogee vs `a(1∓e)` to <1 km, Kepler residual <1e-9 rad) shown in the
  HUD. New residual: elements held *fixed* — no precession, no solar
  perturbations (up to ~5,000 km vs real ephemeris). See `provenance-log.jsonl`.
- ~~Sunlight is a fixed directional light~~ **retired 2026-07-19 (rung 3)** —
  the Sun is now a real body at the origin (IAU nominal radius), Earth orbits
  it on J2000 mean elements, and light is a point source *at* the Sun: the
  terminator and lunar phases follow from geometry. New residuals: Earth's
  elements held fixed (the ~3,000 km gap vs the fact sheet's
  perihelion/aphelion is the mean-element residual, already visible and
  named); the epoch is arbitrary (`_epoch` label: sim day 0 = perihelion +
  perigee at once).
- Starfield is random points (`decorative`) — **except the real stars**:
  Proxima Centauri (rung 6) and δ Cephei (rung 8) sit among them in their true
  directions, each a `measured` star. A page-load self-check fails if a star in
  the data is missing from the starfield note (it said "exactly ONE" until
  δ Cephei arrived; correction log entry 30).

## Roadmap rungs (base case before galaxy)

1. **Earth–Moon** (v0) — true scale, circular orbit, labels on.
2. **Keplerian orbit** — eccentricity + inclination rendered, first
   residual retired by append. Cross-verified by an independent PCLA session
   over the securedchat bus.
3. **The Sun, for real** (here) — light *from* it, Earth orbiting it. Camera
   rides with Earth; a toggle steps back to see the whole year.
4. **Planets, one at a time** (here) — all eight arrived 2026-07-19, each in
   its own commit with its own verified `arrival` record in the provenance
   log. The renderer is fully data-driven: a body is its `bodies.json` entry
   (radius, elements, parent, provenance) — no per-planet code. The log also
   carries two `correction` records against *itself* (entries 6, 14): twice
   the author quoted evidence numbers that differed from the run's printed
   output. Paste, don't paraphrase.
5. **The first `conjectured` object** (here, 2026-07-19) — Planet Nine
   (Batygin & Brown 2021 posterior peak), ghosted and dash-orbited so
   conjecture can never be mistaken for measurement, its **falsifier shipped
   in the data**: LSST non-detection + clustering-as-selection-bias kills it
   (demotion-by-append); detection promotes it to `measured`. Either outcome
   is the system working. All five rungs climbed in one day, on a phone and a
   tablet, with a PCLA session verifying over the bus.
6. **The first parallax** (2026-07-23) — the sky leaves the solar system.
   Two comets (Halley, Hale-Bopp) and seven moons (the Moon, the four
   Galileans, Titan, Triton) arrived first; Hale-Bopp's near-parabolic orbit
   (e=0.995) forced a safeguarded Kepler solver, logged finding → resolution →
   arrival. Then the first star: **Proxima Centauri**, drawn in its true sky
   direction (RA/Dec → ecliptic) but **not to scale** — its real distance,
   4.02×10¹³ km, is 8,898× Neptune's orbit and 67× beyond the far clip plane,
   so the position is an honest `derived-simplification` while the *distance*
   is `measured` by parallax. That distance is **rung 1 of the cosmic distance
   ladder** (the Moon's laser ranging is rung 0): two purely-geometric rungs,
   now visible as a structure in one sky. The scale chasm is the datum.
7. **The scale chasm, laddered** (2026-07-24) — rung 6 left a named-open
   residual: Proxima's true distance overflows the scene, so it could only be
   shown by direction, not position. This rung crosses that gap *in-app*. A
   **distance-ladder view** toggle (off by default — the true-scale sky stays
   the honest one) remaps radial distance onto a base-10 **log axis**: 600
   scene units per decade of km. Direction is preserved exactly; only the
   radius is log-distorted (so orbit shapes are hidden — a log radius is not an
   ellipse). Now the Moon (~1901 units), the planets, Planet Nine (~3391) and
   **Proxima (~5162)** sit in one readable frame, the ~4-decade Neptune→Proxima
   chasm rendered as *structure* instead of an off-screen absence. Moons
   collapse onto their planets (the view is heliocentric — a moon's orbit is
   sub-pixel on this scale), named as a residual, not a bug. A load-time
   self-check asserts the map stays monotonic and every body lands inside the
   far plane; verified headless over all 22 bodies (visual check awaits an
   operator's eyeball — no browser on the build host).
8. **The ladder's second rung** (2026-07-24) — a second star, chosen to
   *climb* the ladder rather than repeat rung 1: **δ Cephei**, the prototype
   Cepheid variable and the most important single star in the history of
   measuring the universe. Its period–luminosity law (Leavitt, 1908–12) is
   **rung 2** of the cosmic distance ladder — the first rung that reaches
   *beyond* parallax range, out to other galaxies (Hubble used it on
   Andromeda). The honest subtlety, spelled out in its provenance: δ Cephei's
   *own* distance here is still rung 1 — HST parallax (3.66 mas → 890 ly),
   not the P–L law, because you *calibrate* the law with the parallax, you
   don't measure this star from it (that would be circular). So this one star
   is exactly where rung 2 bolts onto rung 1. At 8.4×10¹⁵ km it is 210×
   Proxima's distance — invisible before rung 7, but on the log ladder it
   sits at ~6555 units, just outside Proxima (~5162): the ladder visibly
   reaching further with each rung, rungs 0-1-2 now in one sky. Ladder
   self-check re-run over all 23 bodies, PASS.
   **The star now breathes:** its marker pulses on the measured 5.366-day
   period between magnitude 3.48 and 4.37, with the characteristic Cepheid
   fast-rise / slow-decline light curve (the asymmetry is itself a measured
   signature; the exact profile is a labeled `derived-simplification`). The
   pulsation *is* the standard candle — Leavitt's law reads this very period
   to fix the luminosity — so watching it pulse is watching rung 2 work. A
   live magnitude readout in the HUD shows the current value; a load-time
   self-check confirms the curve hits the measured extremes exactly.
9. **The 43 arcsec that broke Newton** (2026-07-26) — the first rung that
   renders a place where the `derived` tier is *demonstrably incomplete*.
   Mercury's apse line now turns, at **574.5 arcsec/century** — the honest
   inertial rate, being 531.5″ of Newtonian planetary perturbation plus
   **42.98″ of general relativity**, the GR term computed here from Einstein's
   1915 result rather than quoted. From 1859 that 43″ stood unexplained;
   Le Verrier, who had just conjured Neptune out of Uranus's anomalies by pure
   calculation, proposed an unseen planet to absorb it. There is no such
   planet, and this sky does not draw one — under the project's admission rule
   a hypothesis whose falsifier has fired leaves the sky and lives on in the
   log. What killed it was not a telescope but a better theory, which derived
   the 43″ exactly and needed no new mass at all.
   **A correction against our own data came first.** Mercury's entry cited the
   famous *~5,600 arcsec/century* — an **equinox-referenced** figure, ~5,028.8″
   of which is general precession of the *coordinate frame*, not motion of the
   apse line. This renderer works in a fixed J2000 ecliptic frame, so that
   number would have drawn a frame artifact as physical motion, ten times too
   fast. The figure was never wrong; it was wrong *for this frame*, and the
   entry never said which frame it meant. A quantity is a number **plus a
   frame** (`provenance-log.jsonl`, correction against arrival entry 4).
   Rendered as a **pair of apse lines** — one frozen at J2000, one riding the
   precession — so the accumulated advance is a visible angle rather than a
   claim, with a live arcsec readout in the HUD. A **selectable time rate**
   (up to 1 s = 10 centuries) ships *with* the physics, not after it: at the
   old fixed 1 day/s a century of precession took ten hours to watch, and a
   correct result nobody can observe fails the same way a wrong one does.
   Time is spent faster; no quantity is exaggerated.
   Load-time self-check, three arms: planted positive (Mercury advances
   574.5000″ per Julian century vs 574.5 declared), known-clean negative
   (Venus declares no precession and advances exactly 0.000000″), and shape
   invariance (radius at fixed E unchanged after a century of apse rotation —
   *a*, *e*, *i* untouched, so the rung-2 periapsis/apoapsis check remains
   valid unchanged). Residual carried: only the argument of periapsis advances;
   nodal precession and the secular drift of *a*, *e*, *i* are still frozen.
   **Also this rung — the sub-pixel body marker.** Found by an operator's eye
   on the live build, which is the standpoint rung 7 explicitly parked as owed:
   bodies are *geometry* and vanish below a pixel, while orbits are *lines* and
   stay 1 px wide at every zoom — so the whole-system view showed the derived
   orbit and hid the measured body, inverting this project's own hierarchy.
   Radii ×20 does not rescue it (Earth is 0.09 px at Mars-orbit framing). Each
   body now carries a **hollow ring** that appears only while its true disc is
   sub-pixel — an annotation, never a disc. Its birth control tests one body at
   two framings, so the *rule* is what is under test rather than the choice of
   body. In passing: the default view is scaled by **Hale-Bopp's 372 AU
   aphelion**, the outermost measured Sun-child, which is why even the Sun is
   0.42 px there and the default sky looks empty.
