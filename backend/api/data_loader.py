"""
Loads all static data at API startup and keeps it in memory.

CSV auto-discovery: every  frontend/data/*_per_hexagon.csv  is joined
automatically — no code change needed when a new amenity is added.
"""

import json
import os
from collections import Counter
from pathlib import Path

import geopandas as gpd
import h3 as h3lib
import pandas as pd

_default = Path(__file__).parent.parent.parent / "frontend" / "data"
DATA_DIR = Path(os.getenv("DATA_DIR", str(_default)))

GERMANY_URL = (
    "https://raw.githubusercontent.com/isellsoap/deutschlandGeoJSON"
    "/main/2_bundeslaender/4_niedrig.geo.json"
)

_geojson:      dict = {}
_index:        dict[str, dict] = {}
_geojson_res4: dict = {}
_index_res4:   dict[str, dict] = {}
_stats:        dict = {}
_bundesland_stats: dict = {}


def _join_all_csvs(hexagons: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Auto-discover and join every *_per_hexagon.csv in DATA_DIR."""
    for csv_path in sorted(DATA_DIR.glob("*_per_hexagon.csv")):
        df      = pd.read_csv(csv_path)
        val_col = df.columns[1]
        series  = df.set_index(df.columns[0])[val_col]
        hexagons[val_col] = hexagons["cell"].map(series).fillna(0).astype(int)
        print(f"  Joined {csv_path.name}  ({val_col})")
    return hexagons


def _build_res4_geojson(hexagons: gpd.GeoDataFrame, numeric_cols: list[str]) -> dict:
    """Aggregate res-5 hexagons up to res-4 parent cells."""
    groups: dict[str, list] = {}
    for _, row in hexagons.iterrows():
        parent = h3lib.cell_to_parent(row["cell"], 4)
        groups.setdefault(parent, []).append(row)

    features = []
    for parent_cell, rows in groups.items():
        bundesland = Counter(r["bundesland"] for r in rows).most_common(1)[0][0]
        agg = {col: int(sum(r[col] for r in rows)) for col in numeric_cols}

        boundary = h3lib.cell_to_boundary(parent_cell)   # list of (lat, lng)
        coords   = [[lng, lat] for lat, lng in boundary]
        coords.append(coords[0])

        features.append({
            "type": "Feature",
            "properties": {"cell": parent_cell, "bundesland": bundesland, **agg},
            "geometry": {"type": "Polygon", "coordinates": [coords]},
        })

    return {"type": "FeatureCollection", "features": features}


def startup() -> None:
    global _geojson, _index, _geojson_res4, _index_res4, _stats, _bundesland_stats

    print("  Loading hexagons…")
    hexagons = gpd.read_file(DATA_DIR / "hexagons.geojson")

    print("  Fetching Germany boundaries for Bundesland assignment…")
    germany = gpd.read_file(GERMANY_URL)[["name", "geometry"]]
    if germany.crs is None:
        germany = germany.set_crs("EPSG:4326")
    else:
        germany = germany.to_crs("EPSG:4326")

    centroids = hexagons[["cell"]].copy()
    centroids["geometry"] = hexagons.geometry.centroid
    centroids = gpd.GeoDataFrame(centroids, geometry="geometry", crs=hexagons.crs)

    joined = gpd.sjoin(centroids, germany, how="left", predicate="within")
    joined = joined[~joined.index.duplicated(keep="first")]
    hexagons["bundesland"] = joined["name"].reindex(hexagons.index).fillna("Unknown").values

    MANUAL_BUNDESLAND = {
        "851fae13fffffff": "Rheinland-Pfalz",
        "851f130bfffffff": "Hessen",
        "851f184ffffffff": "Sachsen",
        "851f06d7fffffff": "Schleswig-Holstein",
    }
    for cell_id, bl in MANUAL_BUNDESLAND.items():
        hexagons.loc[hexagons["cell"] == cell_id, "bundesland"] = bl

    hexagons = _join_all_csvs(hexagons)
    hexagons = hexagons.drop(columns=["center"], errors="ignore")

    skip         = {"cell", "bundesland"}
    numeric_cols = [c for c in hexagons.columns
                    if c not in skip and pd.api.types.is_numeric_dtype(hexagons[c])]

    _geojson = json.loads(hexagons.to_json())
    _index   = {f["properties"]["cell"]: f for f in _geojson["features"]}

    print("  Building res-4 aggregation…")
    _geojson_res4 = _build_res4_geojson(hexagons, numeric_cols)
    _index_res4   = {f["properties"]["cell"]: f for f in _geojson_res4["features"]}
    print(f"  Res-4 ready — {len(_geojson_res4['features'])} hexagons")

    # Global stats
    def _calc(col: str) -> dict:
        vals = hexagons[col]
        return {"min": int(vals.min()), "max": int(vals.max()), "mean": round(float(vals.mean()), 2)}

    _stats = {"hexagon_count": len(hexagons), **{c: _calc(c) for c in numeric_cols}}

    # Per-Bundesland aggregates
    _bundesland_stats.clear()
    for bl_name, group in hexagons.groupby("bundesland"):
        entry: dict = {"hexagon_count": len(group)}
        for col in numeric_cols:
            entry[col] = int(group[col].sum())
        pop  = entry.get("population", 0)
        sc   = entry.get("school_count", 0)
        ho   = entry.get("hospital_count", 0)
        ph   = entry.get("pharmacies_count", 0)
        entry["pop_per_school"]   = round(pop / sc) if sc else None
        entry["pop_per_hospital"] = round(pop / ho) if ho else None
        entry["pop_per_pharmacy"] = round(pop / ph) if ph else None
        _bundesland_stats[bl_name] = entry

    print(f"  Ready — {len(hexagons)} hexagons, {len(_bundesland_stats)} Bundeslaender")


def get_geojson(resolution: int = 5) -> dict:
    return _geojson_res4 if resolution == 4 else _geojson

def get_feature(cell_id: str, resolution: int = 5) -> dict | None:
    idx = _index_res4 if resolution == 4 else _index
    return idx.get(cell_id)

def get_stats() -> dict:
    return _stats

def get_all_bundesland_stats() -> dict:
    return _bundesland_stats

def get_bundesland_stats(name: str) -> dict | None:
    return _bundesland_stats.get(name)
