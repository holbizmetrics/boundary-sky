"""build-constellations.py -- the 88 IAU constellations' official boundaries, as data the page can use.

Source: Roman, N. G. 1987, PASP 99, 695, "Identification of a constellation from a position" (CDS VI/42):
357 strips of the Delporte (1930) boundaries, each "RA from .. to .. (hours), Dec from .. up, in the
equator and equinox of B1875.0". A position is in the FIRST strip (in table order) whose Dec floor it
is above and whose RA range holds it. The page precesses J2000 to B1875 first (constellation.js).

The CDS server refuses connections from where this was built (2026-12-09), so the table is read from
astropy's copy of the same file (astropy/coordinates/data/constellation_data_roman87.dat, whose header
names VI/42), plus astropy's list of the 88 official names. Astropy is also the independent check in the
tests: its get_constellation() precesses with ERFA, not with the page's code.
Run:  python3 tools/build-constellations.py <astropy>/coordinates/data
"""
import json, os, sys

src = sys.argv[1]
rows, names = [], {}
for ln in open(os.path.join(src, 'constellation_data_roman87.dat'), encoding='utf-8'):
    if ln.strip() and not ln.startswith('#'):
        a, b, d, c = ln.split()
        rows.append([float(a), float(b), float(d), c])
for ln in open(os.path.join(src, 'constellation_names.dat'), encoding='utf-8'):
    if ln.strip() and not ln.startswith('#'):
        ab, nm = ln.strip().split(' ', 1)
        names[ab] = nm
assert len(rows) == 357 and len(names) == 88 and {r[3] for r in rows} == set(names), (len(rows), len(names))
out = {'_source': {'boundaries': 'Roman 1987, PASP 99, 695 (CDS VI/42): 357 strips, B1875.0, RA in hours, Dec in degrees; '
                                 'first matching strip in table order wins',
                   'copied_from': 'astropy ' + __import__('astropy').__version__ + ' coordinates/data (CDS unreachable 2026-12-09)',
                   'built_by': 'tools/build-constellations.py'},
       'names': names, 'strips': rows}
json.dump(out, open(os.path.join(os.path.dirname(__file__), '..', 'data', 'constellations.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'RECORD: strips={len(rows)} names={len(names)}')
