from fastapi import APIRouter, HTTPException

from .. import data_loader

router = APIRouter(prefix="/api/bundeslaender", tags=["Bundeslaender"])


@router.get("", summary="Aggregated stats for all Bundeslaender")
def get_all():
    """Returns a dict keyed by Bundesland name with aggregated totals and ratios."""
    return data_loader.get_all_bundesland_stats()


@router.get("/{name}", summary="Stats for one Bundesland")
def get_one(name: str):
    """
    Returns aggregated statistics for one Bundesland.
    Totals: hexagon_count, population, school_count, hospital_count, pharmacies_count.
    Ratios: pop_per_school, pop_per_hospital, pop_per_pharmacy.
    """
    stats = data_loader.get_bundesland_stats(name)
    if stats is None:
        raise HTTPException(status_code=404, detail=f"Bundesland '{name}' not found")
    return {"bundesland": name, **stats}
