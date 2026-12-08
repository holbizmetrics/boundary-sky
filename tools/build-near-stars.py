#!/usr/bin/env python3
"""Build data/near-stars.json: the real stars within 10 parsecs (32.6 light-years).

Sources (both queried live; this script is the record of how):
  1. Gaia DR3 (ESA), via the ARI Heidelberg mirror (gaia.ari.uni-heidelberg.de/tap). ESA's own
     archive address (gea.esac.esa.int/tap-server) answered every path with the same web page on
     2026-11-30, so the mirror is used. Selection: parallax > 100 mas, parallax_over_error > 10.
  2. SIMBAD (CDS), via the IDIA mirror (simbad.idia.ac.za). The main SIMBAD server answered
     "This page is currently unavailable" on 2026-11-30. Used for NAMES (Gaia stars carry numbers,
     not names) and for the bright stars Gaia DR3 does not measure (too bright: Sirius, alpha Cen
     A and B, Vega, ...), with SIMBAD's own parallax and its bibcode.

Gaia positions are for epoch J2016.0; the stars do not move in boundary-sky, so a dot can sit up to
about 1 arcminute from its year-2000 position (Proxima moves 3.85" a year). Said in the file.

Usage: python3 tools/build-near-stars.py   (needs network to both mirrors; pure stdlib)

After this, run tools/align-near-stars.py (one date for every position; Sirius A and B at one distance).
"""
import csv, io, json, re, sys, urllib.parse, urllib.request
from datetime import datetime, timezone

GAIA = 'https://gaia.ari.uni-heidelberg.de/tap/sync'
SIMBAD = 'https://simbad.idia.ac.za/simbad/sim-tap/sync'
GAIA_Q = ('SELECT source_id, ra, dec, parallax, parallax_error, phot_g_mean_mag, bp_rp '
          'FROM gaiadr3.gaia_source WHERE parallax > 100 AND parallax_over_error > 10 ORDER BY parallax DESC')
GREEK = dict(alf='α', bet='β', gam='γ', del_='δ', eps='ε', zet='ζ', eta='η', tet='θ', iot='ι', kap='κ',
             lam='λ', mu='μ', nu='ν', ksi='ξ', omi='ο', pi='π', rho='ρ', sig='σ', tau='τ', ups='υ',
             phi='φ', chi='χ', psi='ψ', ome='ω')
SYSTEM_ENTRIES = {'* alf Cen', '* ksi Boo'}   # whole-system rows; their members are listed separately


def tap(url, query, fmt):
    data = urllib.parse.urlencode({'REQUEST': 'doQuery', 'LANG': 'ADQL', 'FORMAT': fmt, 'QUERY': query}).encode()
    with urllib.request.urlopen(url, data, timeout=180) as r:
        body = r.read().decode('utf-8')
    if body.lstrip().startswith('<!doctype') or body.lstrip().startswith('<html'):
        sys.exit(f'{url} answered with a web page, not data -- refusing to build from it')
    return body


def pretty(main_id):
    """SIMBAD main identifier -> readable: '* eps Eri' -> 'ε Eri', 'G  36-24' -> 'G 36-24'."""
    if main_id.startswith('NAME '):
        main_id = main_id[5:]
    s = re.sub(r'\s+', ' ', main_id.replace('* ', '', 1) if main_id.startswith('* ') else main_id).strip()
    m = re.match(r'^([a-z]{2,3})(\.?0?(\d*))? (\w+.*)$', s)
    if m:
        key = 'del_' if m.group(1) == 'del' else m.group(1)
        if key in GREEK:
            return f"{GREEK[key]}{m.group(3) or ''} {m.group(4)}".replace('  ', ' ')
    return s


def best_name(names):
    """Of SIMBAD's 'NAME ...' identifiers, the most readable: words, not catalog codes."""
    cands = [n[5:] for n in names]
    readable = [n for n in cands if not re.search(r'\d{3,}', n)]
    plain = [n for n in readable if not re.search(r' [A-Z]{2,}$', n)]   # "Sirius BC" is a pair hypothesis, not a name
    pool = plain or readable
    # the fullest form: "Proxima Centauri" over "Proxima", "Kapteyn's star" over "Kapteyn's"
    return max(pool, key=lambda n: ("'" in n or ' ' in n, len(n))) if pool else None


def main():
    gaia = list(csv.DictReader(io.StringIO(tap(GAIA, GAIA_Q, 'csv'))))
    ids = [r['source_id'] for r in gaia]
    inl = ','.join(f"'Gaia DR3 {i}'" for i in ids)
    match = json.loads(tap(SIMBAD, f'SELECT i.id, b.main_id, b.oid FROM ident AS i JOIN basic AS b ON b.oid = i.oidref WHERE i.id IN ({inl})', 'json'))['data']
    by_gaia = {m[0].split()[-1]: (m[1], m[2]) for m in match}
    oids = ','.join(str(m[2]) for m in match)
    names = {}
    for oid, ident in json.loads(tap(SIMBAD, f"SELECT oidref, id FROM ident WHERE oidref IN ({oids}) AND id LIKE 'NAME %'", 'json'))['data']:
        names.setdefault(oid, []).append(ident)
    bright = json.loads(tap(SIMBAD, 'SELECT b.oid, b.main_id, b.ra, b.dec, b.plx_value, b.plx_err, b.plx_bibcode, f.flux FROM basic AS b '
                            'JOIN flux AS f ON f.oidref = b.oid WHERE b.plx_value > 100 AND f."filter" = \'V\' AND f.flux < 6', 'json'))['data']
    gaia_oids = {m[2] for m in match}
    # names for the bright stars too
    bo = ','.join(str(b[0]) for b in bright if b[0] not in gaia_oids)
    if bo:
        for oid, ident in json.loads(tap(SIMBAD, f"SELECT oidref, id FROM ident WHERE oidref IN ({bo}) AND id LIKE 'NAME %'", 'json'))['data']:
            names.setdefault(oid, []).append(ident)

    stars = []
    for r in gaia:
        sid = r['source_id']; main, oid = by_gaia.get(sid, (None, None))
        nm = best_name(names.get(oid, [])) if oid else None
        stars.append({'id': f'gaia:{sid}', 'name': nm or (pretty(main) if main else f'Gaia DR3 {sid}'),
                      'catalog_id': pretty(main) if main else None, 'common_name': bool(nm),
                      'ra_deg': round(float(r['ra']), 7), 'dec_deg': round(float(r['dec']), 7),
                      'parallax_mas': round(float(r['parallax']), 4), 'parallax_err_mas': round(float(r['parallax_error']), 4),
                      'mag': round(float(r['phot_g_mean_mag']), 3) if r['phot_g_mean_mag'] else None, 'band': 'G',
                      'bp_rp': round(float(r['bp_rp']), 3) if r['bp_rp'] else None, 'source': 'Gaia DR3', 'epoch': 'J2016.0'})
    added = []
    for oid, main, ra, dec, plx, perr, bib, v in sorted(bright, key=lambda b: b[7]):
        if oid in gaia_oids or main in SYSTEM_ENTRIES:
            continue
        nm = best_name(names.get(oid, []))
        stars.append({'id': f'simbad:{oid}', 'name': nm or pretty(main), 'catalog_id': pretty(main), 'common_name': bool(nm),
                      'ra_deg': round(ra, 7), 'dec_deg': round(dec, 7), 'parallax_mas': plx, 'parallax_err_mas': perr,
                      'mag': v, 'band': 'V', 'bp_rp': None, 'source': f'SIMBAD (parallax: {bib})', 'epoch': 'J2000.0'})
        added.append(pretty(main))
    unmatched = [s['id'] for s in stars if s['source'] == 'Gaia DR3' and not s['catalog_id']]
    out = {'_source': {
        'what': 'The real stars within 10 parsecs (parallax > 100 mas) with a measured parallax.',
        'gaia': f'Gaia DR3 via {GAIA}; {GAIA_Q}', 'gaia_count': len(gaia),
        'simbad': f'names and bright stars via {SIMBAD}', 'simbad_matched': len(match),
        'gaia_not_in_simbad': unmatched,
        'bright_added_from_simbad': added,
        'bright_rule': 'SIMBAD objects with parallax > 100 mas and V < 6 that are not among the Gaia stars '
                       '(Gaia DR3 does not measure the very brightest), except whole-system rows ' + ', '.join(sorted(SYSTEM_ENTRIES)),
        'not_included': 'Brown dwarfs and stars fainter than Gaia can see (SIMBAD lists ~584 objects within 10 pc, this file ~326).',
        'epoch_note': 'Gaia positions are for J2016.0, SIMBAD ones for J2000.0; stars do not move in boundary-sky.',
        'built': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'built_by': 'tools/build-near-stars.py'},
        'stars': stars}
    json.dump(out, open('data/near-stars.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(f"RECORD: gaia={len(gaia)} simbad_matched={len(match)} bright_added={len(added)} total={len(stars)} "
          f"common_names={sum(s['common_name'] for s in stars)}")
    print('bright added:', ', '.join(added))
    print('e.g.', [s['name'] for s in stars if s['common_name']][:20])


if __name__ == '__main__':
    main()
