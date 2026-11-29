// tests/mutants.mjs -- one planted bug per test area. `node tests/run.mjs --mutants` builds the
// site with each edit applied and requires the named test file to go red. A test that stays
// green on its own mutant has been shown to run, not to work. An edit that changes nothing is
// itself an error (prepareSite throws), so a mutant cannot silently rot when the code moves.
const sub = (a, b) => t => t.split(a).join(b);
export const MUTANTS = [
  { name: 'keyboard listener disconnected', caughtBy: 't-keys.mjs',
    edits: { 'index.html': sub("addEventListener('keydown', e => {", "addEventListener('keydown-off', e => {") } },
  { name: 'go-to-body does nothing', caughtBy: 't-station.mjs',
    edits: { 'index.html': sub('function goNearest(px, py) {', 'function goNearest(px, py) { return null;') } },
  { name: 'station orbit ignores gravity (fixed 1-day period)', caughtBy: 't-station.mjs',
    edits: { 'index.html': sub('const stationPeriodDays = (parentKey, rKm) => 2 * Math.PI * Math.sqrt(rKm ** 3 / GM(parentKey)) / 86400;',
                               'const stationPeriodDays = (parentKey, rKm) => 1;') } },
  { name: 'tour card no longer folds the panel', caughtBy: 't-tour.mjs',
    edits: { 'index.html': sub("    if (hudBox.classList.contains('collapsed')) return;\n    foldedByCard = true;", "    return;\n    foldedByCard = true;") } },
  { name: 'true-scale hint never shown', caughtBy: 't-labels.mjs',
    edits: { 'index.html': sub('scaleHint.hidden = ladderMode ||', 'scaleHint.hidden = true ||') } },
  { name: "Earth's GM off by x10 (data)", caughtBy: 't-selfchecks.mjs',
    edits: { 'data/bodies.json': sub('"gm_km3_s2": 398600.435436,', '"gm_km3_s2": 3986004.35436,') } },
  { name: "Moon's eccentricity changed (data)", caughtBy: 't-selfchecks.mjs',
    edits: { 'data/bodies.json': sub('"eccentricity": 0.0549,', '"eccentricity": 0.06,') } },
  { name: 'Borisov March positions of the two fits swapped (data)', caughtBy: 't-selfchecks.mjs',
    edits: { 'data/borisov-replay.json': t => { const d = JSON.parse(t); [d.march.A, d.march.B] = [d.march.B, d.march.A]; return JSON.stringify(d); } } },
  { name: 'Borisov reveal never unhidden', caughtBy: 't-experiments.mjs',
    edits: { 'borisov.html': sub('R.hidden = false;', '') } },
  { name: 'a self-check stops printing (station)', caughtBy: 't-selfchecks.mjs',
    edits: { 'index.html': sub("console.log('[boundary-sky station]',", "(() => {})('[boundary-sky station]',") } },
  { name: 'reset no longer stops the leftover glide', caughtBy: 't-reset.mjs',
    edits: { 'index.html': sub('controls.enableDamping = false; controls.update(); controls.enableDamping = damp;', 'void damp;') } },
  { name: 'sky not drawn from the station (stars stay centred on the Sun)', caughtBy: 't-station.mjs',
    edits: { 'index.html': sub('  placeSky();\n  const onStation', '  const onStation') } },
  { name: "Proxima's parallax in the data no longer matches its distance", caughtBy: 't-selfchecks.mjs',
    edits: { 'data/bodies.json': sub('"parallax_mas": 768.07,', '"parallax_mas": 742.0,') } },
];
