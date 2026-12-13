"""Generate data/land.json: an even grid of points that fall on land.

Usage:  python scripts/build_land.py

The home page globe draws continents as dots. This samples Natural Earth 1:110m
land (world-atlas TopoJSON) on an equal-area grid and stores the hits as a
flat [lon*10, lat*10, ...] integer list. Only needed again to change density.
"""
from __future__ import annotations

import json
import math
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = "https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json"
STEP_DEGREES = 2.4


def rings(topology: dict) -> list[list[tuple[float, float]]]:
    scale, translate = topology["transform"]["scale"], topology["transform"]["translate"]
    arcs: list[list[tuple[float, float]]] = []
    for arc in topology["arcs"]:
        x = y = 0
        points = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            points.append((x * scale[0] + translate[0], y * scale[1] + translate[1]))
        arcs.append(points)

    result = []
    for geometry in topology["objects"]["land"]["geometries"]:
        polygons = geometry["arcs"] if geometry["type"] == "MultiPolygon" else [geometry["arcs"]]
        for polygon in polygons:
            for ring in polygon:
                points: list[tuple[float, float]] = []
                for index in ring:
                    points += arcs[index] if index >= 0 else arcs[~index][::-1]
                result.append(points)
    return result


def inside(lon: float, lat: float, ring: list[tuple[float, float]]) -> bool:
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def main() -> None:
    with urllib.request.urlopen(SOURCE, timeout=60) as response:
        land = rings(json.load(response))
    boxes = [(min(p[0] for p in r), max(p[0] for p in r), min(p[1] for p in r), max(p[1] for p in r)) for r in land]

    dots: list[int] = []
    lat = -90 + STEP_DEGREES / 2
    while lat < 90:
        count = max(1, round(360 * math.cos(math.radians(lat)) / STEP_DEGREES))
        for i in range(count):
            lon = -180 + 360 * (i + 0.5) / count
            # Even-odd across all rings: holes (lakes) cancel their outer ring.
            hits = sum(
                1
                for ring, (w, e, s, n) in zip(land, boxes)
                if w <= lon <= e and s <= lat <= n and inside(lon, lat, ring)
            )
            if hits % 2:
                dots += [round(lon * 10), round(lat * 10)]
        lat += STEP_DEGREES

    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data" / "land.json").write_text(json.dumps(dots, separators=(",", ":")), encoding="utf-8")
    print(f"wrote data/land.json: {len(dots) // 2} land dots")


if __name__ == "__main__":
    main()
