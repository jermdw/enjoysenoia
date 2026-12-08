#!/usr/bin/env python3
"""Look up map coordinates for the business directory.

Writes data/place_coords.json ({slug: [lat, lng]}), which the downtown map
(src/pages/MapPage.jsx) reads. Run it again after adding businesses:

    python3 scripts/geocode_places.py            # only slugs with no entry yet
    python3 scripts/geocode_places.py --all      # look every address up again

Uses the US Census geocoder (no key), then OpenStreetMap's Nominatim. A result
outside the Senoia area is dropped rather than trusted; a business with no
entry is simply left off the map. Hand-corrected entries survive a normal run.
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "place_coords.json"
# Rough box around Senoia; anything outside it is a wrong match.
LAT = (33.25, 33.35)
LNG = (-84.62, -84.50)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "directory-map-build"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.load(res)


def clean(address):
    address = re.sub(r"\s+", " ", address or "").strip()
    # Suite numbers confuse both geocoders and do not move the pin.
    address = re.sub(r",?\s*(Suite|Ste\.?|Unit|#)\s*[\w-]+", "", address, flags=re.I)
    return address


def census(address):
    q = urllib.parse.urlencode({"address": address, "benchmark": "Public_AR_Current", "format": "json"})
    matches = fetch(f"https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?{q}")["result"]["addressMatches"]
    if not matches:
        return None
    c = matches[0]["coordinates"]
    return [c["y"], c["x"]]


def nominatim(address):
    time.sleep(1.1)  # Nominatim allows one request a second.
    q = urllib.parse.urlencode({"q": address, "format": "json", "limit": 1})
    hits = fetch(f"https://nominatim.openstreetmap.org/search?{q}")
    return [float(hits[0]["lat"]), float(hits[0]["lon"])] if hits else None


def in_senoia(point):
    return bool(point) and LAT[0] <= point[0] <= LAT[1] and LNG[0] <= point[1] <= LNG[1]


def main():
    redo = "--all" in sys.argv
    coords = {} if redo or not OUT.exists() else json.loads(OUT.read_text())
    businesses = json.loads((ROOT / "data" / "site" / "businesses.json").read_text())
    missing = []
    for biz in businesses:
        slug = biz["slug"]
        if slug in coords:
            continue
        address = clean(biz.get("address"))
        if not re.match(r"\d", address):
            missing.append(f"{slug}: no street number ({address!r})")
            continue
        point = None
        for lookup in (census, nominatim):
            try:
                point = lookup(address)
            except Exception as err:  # network hiccup: try the next source
                print(f"  {lookup.__name__} failed for {slug}: {err}", file=sys.stderr)
            if in_senoia(point):
                break
            point = None
        if point:
            coords[slug] = [round(point[0], 6), round(point[1], 6)]
        else:
            missing.append(f"{slug}: not found ({address!r})")
    OUT.write_text(json.dumps(dict(sorted(coords.items())), indent=2) + "\n")
    print(f"{len(coords)} of {len(businesses)} placed -> {OUT.relative_to(ROOT)}")
    for line in missing:
        print("  missing", line)


if __name__ == "__main__":
    main()
