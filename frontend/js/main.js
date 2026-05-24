// ─────────────────────────────────────────
// js/main.js
// Entry point — boots everything in order.
// Keep this file thin. Orchestration only.
// ─────────────────────────────────────────

// ── Location search via Nominatim ────────
let _highlightedLayers = [];

function clearHighlight() {
  _highlightedLayers.forEach(layer => layer.setStyle({
    weight:      CONFIG.hex.strokeWidth,
    color:       CONFIG.hex.strokeColor,
    fillOpacity: CONFIG.hex.fillOpacity,
  }));
  _highlightedLayers = [];
}

function _polygonToH3Cells(geojson) {
  // Convert a Nominatim GeoJSON polygon/multipolygon to H3 cell IDs.
  // GeoJSON uses [lng, lat]; H3 needs [lat, lng].
  const toH3Ring = ring => ring.map(([lng, lat]) => [lat, lng]);
  try {
    if (geojson.type === 'Polygon') {
      return h3.polygonToCells(geojson.coordinates.map(toH3Ring), currentResolution);
    }
    if (geojson.type === 'MultiPolygon') {
      return geojson.coordinates.flatMap(poly =>
        h3.polygonToCells(poly.map(toH3Ring), currentResolution)
      );
    }
  } catch (_) { /* fall through */ }
  return [];
}

async function searchLocation(query) {
  const q = query.trim();
  if (!q) return;

  const input = document.getElementById('search-input');
  input.disabled = true;

  // polygon_geojson=1 → Nominatim liefert das echte Stadtpolygon
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&countrycodes=de&format=json&limit=1&polygon_geojson=1`;
  const res     = await fetch(url);
  const results = await res.json();
  input.disabled = false;

  if (!results.length) {
    input.placeholder = `„${q}" nicht gefunden`;
    return;
  }

  const { lat, lon, geojson } = results[0];
  const latlng = [parseFloat(lat), parseFloat(lon)];
  map.setView(latlng, 9);
  clearHighlight();

  // Alle H3-Zellen im Stadtpolygon finden
  let cellIds = geojson ? _polygonToH3Cells(geojson) : [];

  // Fallback oder zu viele Zellen (z.B. ganzes Bundesland) → nur Punkt verwenden
  const MAX_CELLS = currentResolution === 4 ? 4 : 12;
  if (cellIds.length === 0 || cellIds.length > MAX_CELLS) {
    cellIds = [h3.latLngToCell(latlng[0], latlng[1], currentResolution)];
  }

  // Primärzelle = Hexagon das den Nominatim-Punkt enthält
  const primaryId = h3.latLngToCell(latlng[0], latlng[1], currentResolution);
  let primaryLayer = null;

  const cellSet = new Set(cellIds);
  hexLayer.eachLayer(layer => {
    const cell = layer.feature.properties.cell;
    if (!cellSet.has(cell)) return;
    layer.setStyle({ weight: 2.5, color: '#ffffff', fillOpacity: 0.9 });
    _highlightedLayers.push(layer);
    if (cell === primaryId) primaryLayer = layer;
  });

  // Detail-Panel für die primäre Zelle öffnen
  const target = primaryLayer ?? _highlightedLayers[0];
  if (target) showHexDetail(target.feature.properties);

  input.value = '';
  input.placeholder = 'Stadt oder Ort suchen…';
}

// ── Resolution toggle ─────────────────────
let currentResolution = 5;

const RES_META = {
  4: { label: 'H3 Res 4', area: '~1.770 km²', edge: '~22.6 km', dist: '~39.2 km' },
  5: { label: 'H3 Res 5', area: '~253 km²',   edge: '~8.5 km',  dist: '~14.8 km' },
};

function setResolution(res) {
  if (res === currentResolution) return;
  currentResolution = res;

  document.querySelectorAll('.res-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.res) === res);
  });

  const meta = RES_META[res];
  const set  = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set('info-res',   meta.label);
  set('info-area',  meta.area);
  set('info-edge',  meta.edge);
  set('info-dist',  meta.dist);
  set('info-count', '…');

  const bl = document.getElementById('bundesland-select')?.value ?? '';
  filterByBundesland(bl);
}

// ── Bundesland filter ─────────────────────
async function filterByBundesland(bundesland) {
  const select = document.getElementById('bundesland-select');
  if (select) select.disabled = true;

  const hexUrl = bundesland
    ? `${CONFIG.apiBase}/api/hexagons?bundesland=${encodeURIComponent(bundesland)}&resolution=${currentResolution}`
    : `${CONFIG.apiBase}/api/hexagons?resolution=${currentResolution}`;

  const promises = [fetch(hexUrl)];
  if (bundesland) promises.push(fetch(`${CONFIG.apiBase}/api/bundeslaender/${encodeURIComponent(bundesland)}`));

  const responses = await Promise.all(promises);
  const [apiData, blStats] = await Promise.all(responses.map(r => r.json()));

  applyApiData(apiData);

  const countEl = document.getElementById('info-count');
  if (countEl) countEl.textContent = apiData.features.length.toLocaleString('de-DE');

  if (bundesland && hexLayer) {
    map.fitBounds(hexLayer.getBounds(), { padding: [30, 30] });
    showBundeslandDetail(blStats);
  } else {
    const { sw, ne } = CONFIG.bounds;
    map.fitBounds([sw, ne]);
    closeDetail();
  }

  if (select) select.disabled = false;
}

async function main() {
  // 1. Set up the Leaflet map + tile layer + bounds lock
  initMap();

  // 2. Generate H3 grid and draw it
  await buildGrid();

  // 3. Hide loading screen
  document.getElementById('loader').classList.add('hidden');
}

// ── Boot ──────────────────────────────────
main().catch(err => {
  const loader = document.getElementById('loader');
  loader.querySelector('p').textContent = 'Error: ' + err.message;
  loader.querySelector('.spinner').style.display = 'none';
  console.error(err);
});