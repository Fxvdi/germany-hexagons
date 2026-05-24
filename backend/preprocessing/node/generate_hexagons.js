#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const https = require('https');
const h3 = require('h3-js');

const DEFAULT_SOURCE = 'https://raw.githubusercontent.com/isellsoap/deutschlandGeoJSON/main/2_bundeslaender/4_niedrig.geo.json';
const DEFAULT_RES = 5;
const DEFAULT_OUT = path.join(__dirname, '../../../frontend/data/hexagons.geojson');

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {};
  for (const a of args) {
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      out[k] = v === undefined ? true : v;
    }
  }
  return out;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch (err) { reject(err); }
      });
    }).on('error', reject);
  });
}

function collectPolygons(geoJSON) {
  const polygons = [];
  for (const feature of geoJSON.features) {
    const geom = feature.geometry;
    if (!geom) continue;
    const { type, coordinates } = geom;
    if (type === 'Polygon') polygons.push(coordinates);
    else if (type === 'MultiPolygon') for (const poly of coordinates) polygons.push(poly);
  }
  return polygons;
}

function buildCellSet(polygons, resolution) {
  const cellSet = new Set();
  for (const coords of polygons) {
    // coords is an array of rings with [lng, lat]
    const h3Coords = coords.map(ring => ring.map(([lng, lat]) => [lat, lng]));
    const cells = h3.polygonToCells(h3Coords, resolution);
    for (const cell of cells) cellSet.add(cell);
  }

  const allCells = [...cellSet];
  const cleaned = allCells.flatMap(cell => {
    if (h3.isPentagon(cell)) {
      const parent = h3.cellToParent(cell, Math.max(0, resolution - 1));
      const children = h3.cellToChildren(parent, resolution);
      return children.filter(c => !h3.isPentagon(c));
    }
    return cell;
  });

  const manualFix = [
    '851fae13fffffff',
    '851f130bfffffff',
    '851f184ffffffff',
    '851f06d7fffffff',
  ];
  for (const cell of manualFix) cleaned.push(cell);

  return [...new Set(cleaned)];
}

function cellsToGeoJSON(cells) {
  const features = cells.map(cell => {
    const boundary = h3.cellToBoundary(cell); // [[lat,lng],...]
    const coords = boundary.map(([lat, lng]) => [lng, lat]);
    coords.push(coords[0]);
    const [lat, lng] = h3.cellToLatLng(cell);
    return {
      type: 'Feature',
      properties: { cell, center: { lat, lng } },
      geometry: { type: 'Polygon', coordinates: [coords] },
    };
  });
  return { type: 'FeatureCollection', features };
}

async function main() {
  const args = parseArgs();
  const source = args.source || DEFAULT_SOURCE;
  const resolution = parseInt(args.resolution || args.r || DEFAULT_RES, 10);
  const out = args.out ? path.resolve(args.out) : DEFAULT_OUT;

  console.log(`Fetching Germany GeoJSON from ${source}`);
  const geo = await fetchJson(source);
  console.log('Collecting polygons…');
  const polygons = collectPolygons(geo);

  console.log(`Building H3 cell set at resolution ${resolution}…`);
  const cells = buildCellSet(polygons, resolution);
  console.log(`Generating ${cells.length} hexagon features…`);

  const geojson = cellsToGeoJSON(cells);
  fs.writeFileSync(out, JSON.stringify(geojson, null, 2), 'utf8');
  console.log(`Wrote ${geo.features.length} source features and ${cells.length} hex features to ${out}`);
}

if (require.main === module) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
