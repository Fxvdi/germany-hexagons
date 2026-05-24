#!/usr/bin/env python3
"""
Generic OSM amenity fetcher + hexagon aggregator.

Fetches any OSM tag for Germany, converts features to centroids,
does a spatial join with the hex grid, and writes a CSV ready for
the frontend and API.

Usage examples:
    python fetch_amenity.py --tag amenity:pharmacy    --name pharmacies
    python fetch_amenity.py --tag amenity:kindergarten --name kindergartens
    python fetch_amenity.py --tag amenity:doctors     --name doctors
    python fetch_amenity.py --tag shop:supermarket    --name supermarkets
    python fetch_amenity.py --tag amenity:charging_station --name ev_charging

Output:
    backend/preprocessing/raw/{name}/{name}_compressed.geojson  (cached raw data)
    frontend/data/{name}_per_hexagon.csv                        (cell, {name}_count)
"""

import argparse
import sys
from pathlib import Path

import geopandas as gpd
import osmnx as ox
import pandas as pd

BASE     = Path(__file__).parent
DATA_DIR = BASE.parent.parent / "frontend" / "data"


def fetch_and_aggregate(tag_key: str, tag_value: str, name: str) -> None:
    raw_dir         = BASE / "raw" / name
    raw_dir.mkdir(parents=True, exist_ok=True)
    compressed_path = raw_dir / f"{name}_compressed.geojson"

    # ── 1. Fetch from OSM (or load cached result) ──────────
    if compressed_path.exists():
        print(f"[cache]  Loading {name} from {compressed_path.name}")
        gdf = gpd.read_file(compressed_path)
    else:
        print(f"[fetch]  Downloading {tag_key}={tag_value} for Germany from OSM…")
        raw = ox.features_from_place("Germany", {tag_key: tag_value})
        raw = raw.reset_index()

        # Convert polygons/multipolygons to centroids so sjoin works uniformly
        raw = raw.copy()
        raw["geometry"] = raw["geometry"].centroid

        keep = [c for c in ["geometry", "name"] if c in raw.columns]
        gdf  = raw[keep].dropna(subset=["geometry"]).reset_index(drop=True)

        gdf.to_file(compressed_path, driver="GeoJSON")
        print(f"[save]   {len(gdf):,} features -> {compressed_path}")

    # ── 2. Spatial join with hexagon grid ──────────────────
    print("[join]   Loading hexagons…")
    hexagons = gpd.read_file(DATA_DIR / "hexagons.geojson")

    if gdf.crs != hexagons.crs:
        gdf = gdf.to_crs(hexagons.crs)

    joined  = gpd.sjoin(gdf, hexagons, how="left", predicate="within")
    per_hex = joined.groupby("index_right").size().reset_index(name=f"{name}_count")

    result = hexagons.reset_index().merge(
        per_hex, left_on="index", right_on="index_right", how="left"
    )
    result[f"{name}_count"] = result[f"{name}_count"].fillna(0).astype(int)

    # ── 3. Save CSV ────────────────────────────────────────
    out = DATA_DIR / f"{name}_per_hexagon.csv"
    result[["cell", f"{name}_count"]].to_csv(out, index=False)

    total = int(result[f"{name}_count"].sum())
    vmax  = int(result[f"{name}_count"].max())
    vmean = result[f"{name}_count"].mean()
    print(f"[done]   {out.name}  |  total={total:,}  max={vmax}  mean={vmean:.2f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--tag", required=True,
        help="OSM tag as key:value  (e.g. amenity:pharmacy)"
    )
    parser.add_argument(
        "--name", required=True,
        help="Output name in snake_case  (e.g. pharmacies)"
    )
    args = parser.parse_args()

    if ":" not in args.tag:
        print("Error: --tag must be key:value, e.g. amenity:pharmacy")
        sys.exit(1)

    tag_key, tag_value = args.tag.split(":", 1)
    fetch_and_aggregate(tag_key, tag_value, args.name)
