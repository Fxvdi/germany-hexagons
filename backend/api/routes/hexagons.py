from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from .. import data_loader

router = APIRouter(prefix="/api/hexagons", tags=["Hexagons"])


@router.get("", summary="All hexagons as GeoJSON")
def get_hexagons(
    bundesland:  Optional[str] = Query(None, description="Filter by Bundesland, e.g. 'Bayern'"),
    resolution:  int           = Query(5,    description="H3 resolution (4 or 5)", ge=4, le=5),
):
    """
    Returns a GeoJSON FeatureCollection of all hexagons.
    Optional filters: ?bundesland=Bayern  &resolution=4
    """
    geojson = data_loader.get_geojson(resolution)

    if bundesland is None:
        return geojson

    features = [
        f for f in geojson["features"]
        if f["properties"].get("bundesland", "").lower() == bundesland.lower()
    ]

    if not features:
        raise HTTPException(status_code=404, detail=f"No hexagons found for '{bundesland}' at res {resolution}")

    return {"type": "FeatureCollection", "features": features}


@router.get("/stats", summary="Summary statistics per data layer")
def get_stats():
    """
    Returns min / max / mean for schools, population and hospitals
    across all hexagons.
    """
    return data_loader.get_stats()


@router.get("/{cell_id}", summary="Single hexagon by H3 cell ID")
def get_hexagon(cell_id: str, resolution: int = Query(5, ge=4, le=5)):
    feature = data_loader.get_feature(cell_id, resolution)
    if feature is None:
        raise HTTPException(status_code=404, detail=f"Hexagon '{cell_id}' not found")
    return feature
