# Germany Hex Grid

Interaktive WebMap zur Analyse der Infrastrukturversorgung in Deutschland — visualisiert auf einem H3-Hexagon-Grid (Auflösung 4 & 5).


![alt text](readme_pic.png "Website Preview")

## Features

- **9 Ansichtsmodi:** Schulen, Bevölkerung, Krankenhäuser, Apotheken (Anzahl & Einwohner pro Einrichtung), Bundesländer, Versorgungsscore
- **2 Auflösungen:** H3 Res 5 (~253 km², ~1.558 Zellen) und Res 4 (~1.770 km², ~220 Zellen)
- **Bundesland-Filter** und **Ortssuche**
- Detail-Panel mit Klick auf eine Hexagon-Zelle
- FastAPI-Backend mit vollständiger REST-API (`/docs`)

## Stack

| Schicht | Technologie |
|---|---|
| Frontend | Leaflet.js, H3-js, Vanilla JS |
| Backend | FastAPI, Uvicorn |
| Daten | GeoPandas, H3, OSMnx, Kontur Population |
| Deployment | Docker Compose |

## Schnellstart

```bash
docker compose up
```

Danach erreichbar unter:
- **Frontend:** http://localhost:5501
- **API Docs:** http://localhost:8000/docs

## Projektstruktur

```
├── frontend/
│   ├── index.html
│   ├── css/style.css
│   ├── js/               # config, map, grid, main
│   └── data/             # hexagons.geojson + CSV-Datensätze
├── backend/
│   ├── api/              # FastAPI-App (routes, data_loader)
│   ├── preprocessing/    # Jupyter Notebooks (Datenpipeline)
│   │   └── node/         # H3-Hexagon-Generierung (JS)
│   ├── Dockerfile
│   └── requirements.txt
└── docker-compose.yml
```

## Datenpipeline

Die Notebooks in `backend/preprocessing/` erzeugen die CSV-Dateien in `frontend/data/`:

| Notebook | Inhalt |
|---|---|
| `01_get_schools` | Schulen aus OpenStreetMap (OSMnx) |
| `02_calc_schools` | Schulen auf H3-Zellen aggregieren |
| `03_calc_population` | Bevölkerung aus Kontur-Datensatz |
| `04_get_hospitals` | Krankenhäuser aus OpenStreetMap |
| `05_calc_hospitals` | Krankenhäuser & Apotheken aggregieren |
| `06_analyse_versorgung` | Versorgungsscore berechnen |

> Die Rohdaten (`backend/preprocessing/raw/`) sind nicht im Repo enthalten (bis zu 584 MB). Quellen: [OpenStreetMap](https://www.openstreetmap.org/), [Kontur Population](https://kontur.io/population).

## API-Endpunkte

```
GET /api/hexagons                      # Alle Hexagone
GET /api/hexagons?bundesland=Bayern    # Nach Bundesland filtern
GET /api/hexagons/{cell_id}            # Einzelne Zelle
GET /api/hexagons/stats                # Statistiken
GET /api/bundeslaender                 # Alle Bundesländer
GET /api/bundeslaender/{name}          # Einzelnes Bundesland
```
