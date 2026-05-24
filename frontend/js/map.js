// ─────────────────────────────────────────
// js/map.js
// Responsible for: initialising Leaflet,
// adding the tile layer, and locking the
// map to Germany's bounds.
// ─────────────────────────────────────────

// Will be used by grid.js and main.js
let map;

function initMap() {
  const { center, zoom, minZoom, maxZoom, tileUrl, bounds } = CONFIG;

  // ── Create map ──────────────────────────
  map = L.map('map', {
    center,
    zoom,
    minZoom,
    maxZoom,
    zoomControl: true,
    attributionControl: false,
  });

  // ── Tile layer ──────────────────────────
  L.tileLayer(tileUrl, {
    maxZoom,
    subdomains: 'abcd',
  }).addTo(map);

  // ── Lock to Germany bounds ───────────────
  const germanyBounds = L.latLngBounds(
    L.latLng(...bounds.sw),
    L.latLng(...bounds.ne)
  );

  // Enforce bounds only on user drag — NOT via setMaxBounds, which also fires
  // on moveend after every fitBounds() call and pulls the view back to
  // central Germany instead of the selected Bundesland.
  map.on('drag', () => {
    map.panInsideBounds(germanyBounds, { animate: false });
  });

  // Forward scroll-wheel events from overlay panels to the map so the user
  // can zoom by scrolling even while the cursor is over a side panel.
  ['detail-panel', 'view-panel', 'grid-info'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('wheel', (e) => {
      map.getContainer().dispatchEvent(new WheelEvent('wheel', {
        deltaX:    e.deltaX,
        deltaY:    e.deltaY,
        deltaMode: e.deltaMode,
        clientX:   e.clientX,
        clientY:   e.clientY,
        ctrlKey:   e.ctrlKey,
        bubbles:   true,
      }));
    }, { passive: true });
  });
}