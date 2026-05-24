// ─────────────────────────────────────────
// js/grid.js
// Fetches enriched hexagon GeoJSON from the
// FastAPI backend and renders it on the map.
// ─────────────────────────────────────────

let hexLayer  = null;
let hexGeoJSON = null;
let _stats    = null;   // loaded at startup from /api/hexagons/stats

// ── Assign human-readable labels ──────────
// Columns (A, B, C…) by longitude west→east
// Rows (1, 2, 3…) by latitude north→south within each column
function buildLabelMap(cells) {
  const withCoords = cells.map(cell => {
    const [lat, lng] = h3.cellToLatLng(cell);
    return { cell, lat, lng };
  });

  const sorted = [...withCoords].sort((a, b) =>
    a.lng !== b.lng ? a.lng - b.lng : b.lat - a.lat
  );

  const COLUMN_WIDTH = 0.5;
  const columns      = [];
  let currentCol     = [];
  let currentLng     = null;

  for (const item of sorted) {
    if (currentLng === null || Math.abs(item.lng - currentLng) <= COLUMN_WIDTH) {
      currentCol.push(item);
      if (currentLng === null) currentLng = item.lng;
    } else {
      columns.push(currentCol);
      currentCol = [item];
      currentLng = item.lng;
    }
  }
  if (currentCol.length) columns.push(currentCol);

  function toLetters(n) {
    let label = '';
    n = n + 1;
    while (n > 0) {
      const rem = (n - 1) % 26;
      label = String.fromCharCode(65 + rem) + label;
      n     = Math.floor((n - 1) / 26);
    }
    return label;
  }

  const labelMap = new Map();
  columns.forEach((col, colIdx) => {
    col.sort((a, b) => b.lat - a.lat);
    col.forEach((item, rowIdx) => {
      labelMap.set(item.cell, `${toLetters(colIdx)}${rowIdx + 1}`);
    });
  });

  return labelMap;
}

// ── Hover handlers ────────────────────────
function onHexOver(e) {
  const { strokeColorHover, fillOpacityHover, strokeWidthHover } = CONFIG.hex;
  e.target.setStyle({
    fillOpacity: fillOpacityHover,
    weight:      strokeWidthHover,
    color:       strokeColorHover,
  });
}

function onHexOut(e) {
  const { strokeColor, fillOpacity, strokeWidth } = CONFIG.hex;
  e.target.setStyle({ fillOpacity, weight: strokeWidth, color: strokeColor });
}

// ── Tooltip content ───────────────────────
function tooltipContent(feature) {
  const { label, cell, bundesland, color, schoolCount, populationCount, hospitalCount, pharmaciesCount } = feature.properties;
  const popFormatted    = populationCount.toLocaleString('de-DE');
  const schoolRatio     = schoolCount     > 0 ? Math.round(populationCount / schoolCount).toLocaleString('de-DE')     : '—';
  const hospitalRatio   = hospitalCount   > 0 ? Math.round(populationCount / hospitalCount).toLocaleString('de-DE')   : '—';
  const pharmacyRatio   = pharmaciesCount > 0 ? Math.round(populationCount / pharmaciesCount).toLocaleString('de-DE') : '—';
  return `
    <div style="font-family:DM Mono,monospace;font-size:12px;line-height:1.8">
      <b style="color:#c8f04a;font-size:14px">${label}</b>
      <span style="color:#5a5f6b;font-size:10px;margin-left:6px">${cell.slice(0, 10)}…</span>
      <br>
      <span style="
        display:inline-block;width:10px;height:10px;
        border-radius:50%;background:${color};
        margin-right:5px;vertical-align:middle;
      "></span>
      <span style="color:#e8eaed">${bundesland}</span>
      <br>
      <span style="color:#5a5f6b;font-size:11px;">Schools: <b style="color:#c8f04a">${schoolCount}</b></span>
      <br>
      <span style="color:#5a5f6b;font-size:11px;">Hospitals: <b style="color:#c8f04a">${hospitalCount}</b></span>
      <br>
      <span style="color:#5a5f6b;font-size:11px;">Population: <b style="color:#c8f04a">${popFormatted}</b></span>
      <br>
      <span style="color:#5a5f6b;font-size:11px;">Pop / School: <b style="color:#c8f04a">${schoolRatio}</b></span>
      <br>
      <span style="color:#5a5f6b;font-size:11px;">Pop / Hospital: <b style="color:#c8f04a">${hospitalRatio}</b></span>
      <br>
      <span style="color:#5a5f6b;font-size:11px;">Apotheken: <b style="color:#c8f04a">${pharmaciesCount}</b></span>
      <br>
      <span style="color:#5a5f6b;font-size:11px;">Pop / Apotheke: <b style="color:#c8f04a">${pharmacyRatio}</b></span>
    </div>`;
}

// ── Color scales ──────────────────────────

function getBlueColor(count) {
  if (count <= 0) return '#0a0a0a';
  const logMax = Math.log10(100);
  const t = Math.min(Math.log10(Math.max(count, 1)) / logMax, 1);
  // near-black -> bright blue #3b82f6
  return `rgb(${Math.round(10 + 49*t)}, ${Math.round(10 + 120*t)}, ${Math.round(10 + 236*t)})`;
}

function getPopulationColor(population) {
  if (population <= 0) return '#0a0a0a';
  const logMin = Math.log10(1000);
  const logMax = Math.log10(350000);
  const logVal = Math.log10(Math.max(population, 1));
  let t = Math.min(Math.max((logVal - logMin) / (logMax - logMin), 0), 1);
  t = Math.pow(t, 0.65);
  if (t < 0.5) {
    const s = t * 2;
    return `rgb(${Math.round(10 + 224*s)}, ${Math.round(10 + 78*s)}, ${Math.round(10 + 2*s)})`;
  }
  const s = (t - 0.5) * 2;
  return `rgb(${Math.round(234 + 19*s)}, ${Math.round(88 + 136*s)}, ${Math.round(12 + 59*s)})`;
}

function getRedColor(count, maxCount = 12) {
  const t = Math.min(count / maxCount, 1);
  return `rgb(${Math.round(10 + 229*t)}, ${Math.round(10 + 58*t)}, ${Math.round(10 + 58*t)})`;
}

function getPopSchoolColor(population, schoolCount) {
  if (schoolCount === 0) return '#2a2d33';
  const ratio  = population / schoolCount;
  const logMin = Math.log10(500);
  const logMax = Math.log10(8000);
  const t = Math.min(Math.max((Math.log10(Math.max(ratio, 500)) - logMin) / (logMax - logMin), 0), 1);
  if (t < 0.5) {
    const s = t * 2;
    return `rgb(${Math.round(34 + 200*s)}, ${Math.round(197 - 18*s)}, ${Math.round(94 - 86*s)})`;
  }
  const s = (t - 0.5) * 2;
  return `rgb(${Math.round(234 + 5*s)}, ${Math.round(179 - 111*s)}, ${Math.round(8 + 60*s)})`;
}

function getPopHospitalColor(population, hospitalCount) {
  if (hospitalCount === 0) return '#2a2d33';
  const ratio  = population / hospitalCount;
  const logMin = Math.log10(8000);
  const logMax = Math.log10(200000);
  const t = Math.min(Math.max((Math.log10(Math.max(ratio, 8000)) - logMin) / (logMax - logMin), 0), 1);
  if (t < 0.5) {
    const s = t * 2;
    return `rgb(${Math.round(6 + 239*s)}, ${Math.round(182 - 24*s)}, ${Math.round(212 - 201*s)})`;
  }
  const s = (t - 0.5) * 2;
  return `rgb(${Math.round(245 - 25*s)}, ${Math.round(158 - 120*s)}, ${Math.round(11 + 27*s)})`;
}

// ── Color scale: pharmacies → purple intensity (log scale) ──
function getPurpleColor(count) {
  if (count <= 0) return '#0a0a0a';
  const logMax = Math.log10(100);
  const t = Math.min(Math.log10(Math.max(count, 1)) / logMax, 1);
  // near-black → purple #a855f7
  return `rgb(${Math.round(10 + 158*t)}, ${Math.round(10 + 75*t)}, ${Math.round(10 + 237*t)})`;
}

// ── Color scale: population per pharmacy → green/yellow/red ──
function getPopPharmacyColor(population, pharmaciesCount) {
  if (pharmaciesCount === 0) return '#2a2d33';
  const ratio  = population / pharmaciesCount;
  const logMin = Math.log10(1500);
  const logMax = Math.log10(10000);
  const t = Math.min(Math.max((Math.log10(Math.max(ratio, 1500)) - logMin) / (logMax - logMin), 0), 1);
  if (t < 0.5) {
    const s = t * 2;
    return `rgb(${Math.round(34 + 200*s)}, ${Math.round(197 - 18*s)}, ${Math.round(94 - 86*s)})`;
  }
  const s = (t - 0.5) * 2;
  return `rgb(${Math.round(234 + 5*s)}, ${Math.round(179 - 111*s)}, ${Math.round(8 + 60*s)})`;
}

// ── Mode selection ────────────────────────
// 0: uniform  1: bundesländer  2: schools  3: population
// 4: pop/school  5: hospitals  6: pop/hospital  7: pharmacies  8: pop/pharmacy
let visualizationMode = 0;

function setMode(n) {
  visualizationMode = n;

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.mode) === n);
  });

  const legends = {
    2: 'legend-schools',   3: 'legend-population', 4: 'legend-popschool',
    5: 'legend-hospitals', 6: 'legend-pophospital',
    7: 'legend-pharmacies', 8: 'legend-poppharmacy',
  };
  ['legend-schools', 'legend-population', 'legend-popschool', 'legend-hospitals',
   'legend-pophospital', 'legend-pharmacies', 'legend-poppharmacy'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = (legends[n] === id) ? 'block' : 'none';
  });

  hexLayer.eachLayer(layer => {
    const p = layer.feature.properties;
    let fillColor;
    if      (n === 0) fillColor = p.baseColor;
    else if (n === 1) fillColor = p.color;
    else if (n === 2) fillColor = getBlueColor(p.schoolCount);
    else if (n === 3) fillColor = getPopulationColor(p.populationCount);
    else if (n === 4) fillColor = getPopSchoolColor(p.populationCount, p.schoolCount);
    else if (n === 5) fillColor = getRedColor(p.hospitalCount);
    else if (n === 6) fillColor = getPopHospitalColor(p.populationCount, p.hospitalCount);
    else if (n === 7) fillColor = getPurpleColor(p.pharmaciesCount);
    else              fillColor = getPopPharmacyColor(p.populationCount, p.pharmaciesCount);
    layer.setStyle({ fillColor });
  });
}

// ── Build and render a GeoJSON response from the API ──
function applyApiData(apiData) {
  if (hexLayer) { hexLayer.remove(); hexLayer = null; }

  const cells    = apiData.features.map(f => f.properties.cell);
  const labelMap = buildLabelMap(cells);

  hexGeoJSON = {
    type: 'FeatureCollection',
    features: apiData.features.map(f => {
      const p = f.properties;
      return {
        ...f,
        properties: {
          cell:             p.cell,
          label:            labelMap.get(p.cell) ?? '?',
          bundesland:       p.bundesland ?? 'Unknown',
          color:            CONFIG.bundeslaender[p.bundesland] ?? '#888888',
          baseColor:        CONFIG.colors[Math.floor(Math.random() * CONFIG.colors.length)],
          schoolCount:      p.school_count      ?? 0,
          populationCount:  p.population        ?? 0,
          hospitalCount:    p.hospital_count    ?? 0,
          pharmaciesCount:  p.pharmacies_count  ?? 0,
        },
      };
    }),
  };

  hexLayer = L.geoJSON(hexGeoJSON, {
    style: f => ({
      fillColor:   f.properties.baseColor,
      fillOpacity: CONFIG.hex.fillOpacity,
      color:       CONFIG.hex.strokeColor,
      weight:      CONFIG.hex.strokeWidth,
    }),
    onEachFeature: (feature, layer) => {
      layer.on('mouseover', onHexOver);
      layer.on('mouseout',  onHexOut);
      layer.on('click', () => showHexDetail(feature.properties));
      layer.bindTooltip(tooltipContent(feature), { sticky: true });
    },
  }).addTo(map);

  // Re-apply the active visualization mode colors
  setMode(visualizationMode);
}

// ── Detail panel ─────────────────────────
async function showHexDetail(props) {
  const panel = document.getElementById('detail-panel');
  panel.classList.add('open', 'loading');

  // Fetch from API to demonstrate backend communication
  const res     = await fetch(`${CONFIG.apiBase}/api/hexagons/${props.cell}?resolution=${currentResolution}`);
  const feature = await res.json();
  const p       = feature.properties;

  const maxSchools    = _stats?.school_count?.max      || 362;
  const maxHospitals  = _stats?.hospital_count?.max    || 29;
  const maxPharmacies = _stats?.pharmacies_count?.max  || 20;
  const maxPop        = _stats?.population?.max        || 1068938;
  const avgPop        = _stats?.population?.mean       || 52670;

  const popPct = Math.round((props.populationCount / maxPop) * 100);

  const schoolRatio   = props.schoolCount     > 0 ? Math.round(props.populationCount / props.schoolCount)     : null;
  const hospitalRatio = props.hospitalCount   > 0 ? Math.round(props.populationCount / props.hospitalCount)   : null;
  const pharmacyRatio = props.pharmaciesCount > 0 ? Math.round(props.populationCount / props.pharmaciesCount) : null;

  // Qualitätsbalken: voller Balken = wenige Einwohner / Einrichtung = gute Versorgung
  // Invertierte Log-Skala: gleiche Grenzen wie die Farbfunktionen
  const qualityPct = (ratio, logMin, logMax) => {
    if (ratio === null) return 0;
    const t = Math.min(Math.max((Math.log10(ratio) - logMin) / (logMax - logMin), 0), 1);
    return Math.round((1 - t) * 100);
  };
  const schoolQPct   = qualityPct(schoolRatio,   Math.log10(500),   Math.log10(8000));
  const hospitalQPct = qualityPct(hospitalRatio, Math.log10(8000),  Math.log10(200000));
  const pharmacyQPct = qualityPct(pharmacyRatio, Math.log10(1500),  Math.log10(10000));

  const fmt = n => n !== null ? n.toLocaleString('de-DE') : '—';

  panel.classList.remove('loading');
  panel.innerHTML = `
    <button class="detail-close" onclick="closeDetail()">×</button>

    <div class="detail-header">
      <span class="detail-label">${props.label}</span>
      <span class="detail-cell">${props.cell.slice(0, 12)}…</span>
    </div>

    <div class="detail-state">
      <span class="detail-dot" style="background:${props.color}"></span>
      ${props.bundesland}
    </div>

    <div class="detail-section">Bildung</div>

    <div class="detail-row">
      <span>Schulen</span>
      <span class="detail-value">${p.school_count}</span>
    </div>
    <div class="detail-row muted" style="margin-top:4px">
      <span>Einwohner / Schule</span>
      <span>${fmt(schoolRatio)}</span>
    </div>
    <div class="detail-bar-label">Versorgung im Vergleich zu DE</div>
    <div class="detail-bar">
      <div class="detail-bar-fill blue" style="width:${schoolQPct}%"></div>
    </div>

    <div class="detail-section">Gesundheit</div>

    <div class="detail-row">
      <span>Krankenhäuser</span>
      <span class="detail-value">${p.hospital_count}</span>
    </div>
    <div class="detail-row muted" style="margin-top:4px">
      <span>Einwohner / Krankenhaus</span>
      <span>${fmt(hospitalRatio)}</span>
    </div>
    <div class="detail-bar-label">Versorgung im Vergleich zu DE</div>
    <div class="detail-bar">
      <div class="detail-bar-fill red" style="width:${hospitalQPct}%"></div>
    </div>

    <div class="detail-row" style="margin-top:10px">
      <span>Apotheken</span>
      <span class="detail-value">${p.pharmacies_count ?? 0}</span>
    </div>
    <div class="detail-row muted" style="margin-top:4px">
      <span>Einwohner / Apotheke</span>
      <span>${fmt(pharmacyRatio)}</span>
    </div>
    <div class="detail-bar-label">Versorgung im Vergleich zu DE</div>
    <div class="detail-bar">
      <div class="detail-bar-fill purple" style="width:${pharmacyQPct}%"></div>
    </div>

    <div class="detail-section">Bevölkerung</div>

    <div class="detail-row">
      <span>Einwohner</span>
      <span class="detail-value">${p.population.toLocaleString('de-DE')}</span>
    </div>
    <div class="detail-bar-label">Vergleich zu nationalem Maximum</div>
    <div class="detail-bar">
      <div class="detail-bar-fill amber" style="width:${popPct}%"></div>
    </div>
    <div class="detail-row muted">
      <span>Ø Deutschland</span>
      <span>${Math.round(avgPop).toLocaleString('de-DE')}</span>
    </div>

    <div class="detail-source">GET /api/hexagons/${props.cell.slice(0, 10)}…</div>
  `;
}

function closeDetail() {
  document.getElementById('detail-panel').classList.remove('open');
  if (typeof clearHighlight === 'function') clearHighlight();  // resets _highlightedLayers array
}

// ── Bundesland overview panel ─────────────
function showBundeslandDetail(stats) {
  const panel = document.getElementById('detail-panel');
  const color  = CONFIG.bundeslaender[stats.bundesland] ?? '#888888';

  const fmt = n => n != null ? Math.round(n).toLocaleString('de-DE') : '—';

  panel.innerHTML = `
    <button class="detail-close" onclick="closeDetail()">×</button>

    <div class="detail-header">
      <span class="detail-label" style="font-size:18px">${stats.bundesland}</span>
    </div>
    <div class="detail-state">
      <span class="detail-dot" style="background:${color}"></span>
      ${stats.hexagon_count} Hexagons
    </div>

    <div class="detail-section">Bevölkerung</div>
    <div class="detail-row">
      <span>Einwohner gesamt</span>
      <span class="detail-value">${fmt(stats.population)}</span>
    </div>

    <div class="detail-section">Bildung</div>
    <div class="detail-row">
      <span>Schulen gesamt</span>
      <span class="detail-value">${fmt(stats.school_count)}</span>
    </div>
    <div class="detail-row muted">
      <span>Einwohner / Schule</span>
      <span>${fmt(stats.pop_per_school)}</span>
    </div>

    <div class="detail-section">Gesundheit</div>
    <div class="detail-row">
      <span>Krankenhäuser</span>
      <span class="detail-value">${fmt(stats.hospital_count)}</span>
    </div>
    <div class="detail-row muted">
      <span>Einwohner / Krankenhaus</span>
      <span>${fmt(stats.pop_per_hospital)}</span>
    </div>
    <div class="detail-row" style="margin-top:8px">
      <span>Apotheken</span>
      <span class="detail-value">${fmt(stats.pharmacies_count)}</span>
    </div>
    <div class="detail-row muted">
      <span>Einwohner / Apotheke</span>
      <span>${fmt(stats.pop_per_pharmacy)}</span>
    </div>

    <div class="detail-source">GET /api/bundeslaender/${encodeURIComponent(stats.bundesland)}</div>
  `;
  panel.classList.remove('loading');
  panel.classList.add('open');
}

// ── Initial load ──────────────────────────
async function buildGrid() {
  const loaderText = document.querySelector('#loader p');
  if (loaderText) loaderText.textContent = 'Verbinde mit API…';

  // Load hexagons and stats in parallel
  const [hexRes, statsRes] = await Promise.all([
    fetch(`${CONFIG.apiBase}/api/hexagons?resolution=${currentResolution}`),
    fetch(`${CONFIG.apiBase}/api/hexagons/stats`),
  ]);
  if (!hexRes.ok) throw new Error(`API-Fehler: ${hexRes.status} ${hexRes.statusText}`);

  const [apiData, stats] = await Promise.all([hexRes.json(), statsRes.json()]);
  _stats = stats;

  if (loaderText) loaderText.textContent = 'Bereite Karte vor…';
  applyApiData(apiData);

  const countEl = document.getElementById('info-count');
  if (countEl && _stats?.hexagon_count) {
    countEl.textContent = _stats.hexagon_count.toLocaleString('de-DE');
  }
}
