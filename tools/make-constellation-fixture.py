"""make-constellation-fixture.py -- reference answers for tests/t-constellation.mjs, from astropy.

Astropy's get_constellation precesses with ERFA (an implementation independent of constellation.js). For
each point it also records near_edge: astropy's own answer changes within 1 arcminute of the point. Small
effects astropy includes and the page does not (aberration, ~20 arcsec) can only matter there.
Run:  <python with astropy> tools/make-constellation-fixture.py
"""
import json, os, random, warnings
import astropy, astropy.units as u
from astropy.coordinates import SkyCoord, get_constellation
warnings.filterwarnings('ignore')
random.seed(20261209)
pts = []
for _ in range(3000):                                   # uniform on the sphere
    ra, dec = random.uniform(0, 360), __import__('math').degrees(__import__('math').asin(random.uniform(-1, 1)))
    pts.append([round(ra, 6), round(dec, 6)])
named = {'Polaris': (37.954561, 89.264109), 'Betelgeuse': (88.792939, 7.407064), 'Sirius': (101.287155, -16.716116),
         'Vega': (279.234735, 38.783689), 'sigma Octantis': (317.195, -88.956), 'Antares': (247.351915, -26.432003),
         'Sun from alpha Centauri (the antipode of alpha Cen A)': ((219.902066 + 180) % 360, 60.833975)}
allp = pts + [list(v) for v in named.values()]
c = SkyCoord([p[0] for p in allp] * u.deg, [p[1] for p in allp] * u.deg, frame='icrs')
ans = get_constellation(c, short_name=True)
d = 1 / 60
near = set()
for dx, dy in [(d, 0), (-d, 0), (0, d), (0, -d), (d, d), (-d, -d), (d, -d), (-d, d)]:
    cc = SkyCoord([p[0] + dx / max(0.01, __import__('math').cos(__import__('math').radians(p[1]))) for p in allp] * u.deg,
                  [max(-90, min(90, p[1] + dy)) for p in allp] * u.deg, frame='icrs')
    near |= {i for i, a in enumerate(get_constellation(cc, short_name=True)) if a != ans[i]}
rows = [{'ra': p[0], 'dec': p[1], 'astropy': str(ans[i]), 'near_edge': i in near} for i, p in enumerate(allp)]
for i, k in enumerate(named): rows[len(pts) + i]['name'] = k
out = {'_source': f'astropy {astropy.__version__} get_constellation (ERFA precession to B1875), ICRS input; seed 20261209; '
                  'near_edge = astropy changes its answer within 1 arcmin', 'points': rows}
json.dump(out, open(os.path.join(os.path.dirname(__file__), '..', 'tests', 'constellation-reference.json'), 'w'), separators=(',', ':'))
print(f'RECORD: points={len(rows)} near_edge={len(near)} named=' + ', '.join(f'{k}={rows[len(pts)+i]["astropy"]}' for i, k in enumerate(named)))
