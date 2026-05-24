from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import data_loader
from .routes import hexagons, bundeslaender


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load all data into memory before the first request."""
    print("Starting up — loading data…")
    data_loader.startup()
    yield
    print("Shutting down.")


app = FastAPI(
    title="WebMapping API",
    description="Hexagon grid data for Germany — schools, hospitals, population.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5501",
        "http://127.0.0.1:5501",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
    ],
    allow_methods=["GET"],
    allow_headers=["*"],
)

app.include_router(hexagons.router)
app.include_router(bundeslaender.router)


@app.get("/health", tags=["Meta"])
def health():
    """Quick liveness check."""
    return {"status": "ok"}


@app.get("/", tags=["Meta"])
def root():
    """Available endpoints."""
    return {
        "endpoints": {
            "docs":              "GET /docs",
            "health":            "GET /health",
            "all hexagons":      "GET /api/hexagons",
            "filter by state":   "GET /api/hexagons?bundesland=Bayern",
            "single hexagon":    "GET /api/hexagons/{cell_id}",
            "statistics":        "GET /api/hexagons/stats",
            "all states":        "GET /api/bundeslaender",
            "single state":      "GET /api/bundeslaender/{name}",
        }
    }
