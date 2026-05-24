// ─────────────────────────────────────────
// js/config.js
// All tuneable values in one place.
// Change things here — don't hunt through map.js or grid.js
// ─────────────────────────────────────────

const CONFIG = {

  // ── API ──────────────────────────────────
  apiBase: 'http://localhost:8000',

  // ── H3 ──────────────────────────────────
  // 5 = ~1,400 hexagons over Germany (good balance)
  // 6 = ~10,000 hexagons (more detail, slower)
  resolution: 5,

  // ── Map ─────────────────────────────────
  center:  [51.1657, 10.4515],  // Geographic center of Germany
  zoom:     6,                   // Initial zoom level
  minZoom:  5,                   // How far out the user can zoom
  maxZoom:  10,                  // How far in the user can zoom

  // Bounding box — user cannot pan outside this
  bounds: {
    sw: [47.0,  5.5],   // South-West corner
    ne: [55.5, 15.5],   // North-East corner
  },

  // ── Tile layer ───────────────────────────
  tileUrl: 'https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png',

  // ── Data ────────────────────────────────
  germanyGeoJSON: 'https://raw.githubusercontent.com/isellsoap/deutschlandGeoJSON/main/2_bundeslaender/4_niedrig.geo.json',

  // ── Bundesland colors ────────────────────
  // One color per state. Adjust freely.
  // Hexes with no match fall back to #888888.
  bundeslaender: {
    'Bayern':                  '#e63946',
    'Baden-Württemberg':       '#2a9d8f',
    'Nordrhein-Westfalen':     '#e9c46a',
    'Niedersachsen':           '#f4a261',
    'Hessen':                  '#457b9d',
    'Sachsen':                 '#a8dadc',
    'Rheinland-Pfalz':         '#6a4c93',
    'Brandenburg':             '#52b788',
    'Sachsen-Anhalt':          '#c77dff',
    'Thüringen':               '#fb8500',
    'Schleswig-Holstein':      '#219ebc',
    'Mecklenburg-Vorpommern':  '#ffb703',
    'Saarland':                '#d62828',
    'Berlin':                  '#023047',
    'Hamburg':                 '#606c38',
    'Bremen':                  '#bc6c25',
  },

  // ── Hex style defaults ───────────────────
  hex: {
    fillOpacity:      0.65,
    fillOpacityHover: 0.90,
    strokeColor:      '#0e0f11',
    strokeWidth:      0.6,
    strokeWidthHover: 1.5,
    strokeColorHover: '#ffffff',
  },

  colors: ['#c8f04a','#a8d93a','#88c22a','#68ab1a','#4e8f12','#3a730d','#275908'],

};