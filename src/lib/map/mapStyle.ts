/**
 * Shared MapLibre setup for the biblical-lands PMTiles basemap.
 * Used by the Analyze places map and the Discover chapter map.
 */

import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification, VectorSourceSpecification } from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { layers, namedFlavor } from '@protomaps/basemaps';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

let setupDone = false;

/**
 * One-time MapLibre setup; safe to call from every map module. Registers the
 * `pmtiles://` protocol and points MapLibre at a Vite-bundled copy of its
 * worker: MapLibre 6 loads the worker relative to its own module URL, which
 * breaks once Vite pre-bundles the module (dev) or the app is served from a
 * non-http origin (Tauri), leaving a blank basemap with only DOM markers.
 */
export function ensureMapLibreSetup(): void {
  if (setupDone) return;
  setupDone = true;
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
  const pmtilesProtocol = new Protocol();
  maplibregl.addProtocol('pmtiles', pmtilesProtocol.tile);
}

export const PMTILES_URL = import.meta.env.VITE_PMTILES_URL
  ?? (import.meta.env.DEV
    ? `${window.location.origin}/tiles/biblical-lands.pmtiles`
    : 'https://tiles.biblemarker.app/biblical-lands.pmtiles');

const SOURCE_NAME = 'protomaps';

function vectorSource(): VectorSourceSpecification {
  return {
    type: 'vector',
    url: `pmtiles://${PMTILES_URL}`,
    attribution: '&copy; <a href="https://openstreetmap.org">OpenStreetMap</a>',
  };
}

function buildMapStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
    sources: {
      [SOURCE_NAME]: vectorSource(),
    },
    layers: layers(SOURCE_NAME, namedFlavor('light'), { lang: 'en' }),
  };
}

function buildSatelliteStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
    sources: {
      [SOURCE_NAME]: vectorSource(),
      satellite: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        attribution: '&copy; <a href="https://www.esri.com">Esri</a>',
      },
    },
    layers: [
      { id: 'satellite', type: 'raster', source: 'satellite' },
      ...layers(SOURCE_NAME, namedFlavor('light'), { labelsOnly: true, lang: 'en' }),
    ],
  };
}

export type MapLayer = 'map' | 'satellite';

let cachedStyles: Record<MapLayer, StyleSpecification> | null = null;

export function getStyles(): Record<MapLayer, StyleSpecification> {
  if (!cachedStyles) {
    cachedStyles = { map: buildMapStyle(), satellite: buildSatelliteStyle() };
  }
  return cachedStyles;
}

/** True when a MapLibre error event came from loading the PMTiles basemap. */
export function isTileError(e: { error: { message?: string; url?: string } }): boolean {
  const msg = e.error?.message ?? e.error?.url ?? '';
  return msg.includes(PMTILES_URL) || msg.includes('pmtiles');
}

/** Bounding box `[[minLng, minLat], [maxLng, maxLat]]` of `[lng, lat]` coordinates. */
export function boundsFor(coords: [number, number][]): [[number, number], [number, number]] {
  const lngs = coords.map(c => c[0]);
  const lats = coords.map(c => c[1]);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

/** The part of the world the basemap covers: `[west, south, east, north]` in degrees. */
export type BasemapBounds = [number, number, number, number];

interface Framing {
  center: { lng: number; lat: number };
  zoom: number;
  width: number;
  height: number;
}

/** Closest a marker may come to the edge when the map is moved over, in pixels. */
const MARKER_EDGE_MARGIN = 16;

/**
 * How far to move the view along one axis so it doesn't run past the basemap.
 * Never moves so far that a marker leaves the view.
 */
function shiftOntoBasemap(
  view: [number, number],
  covered: [number, number],
  markers: [number, number],
): number {
  const before = covered[0] - view[0];
  const after = view[1] - covered[1];
  if (before > 0 && after < 0) {
    return Math.max(0, Math.min(before, -after, markers[0] - MARKER_EDGE_MARGIN - view[0]));
  }
  if (after > 0 && before < 0) {
    return -Math.max(0, Math.min(after, -before, view[1] - MARKER_EDGE_MARGIN - markers[1]));
  }
  return 0;
}

/** A hair more than needed, so rounding never leaves a line of background at the edge. */
const COVER_SLACK = 1.002;

function longestSpan(values: number[]): number {
  return Math.max(...values) - Math.min(...values);
}

/**
 * The view that keeps a framed map on the basemap. The basemap is cut to the
 * biblical lands, so framing places near its edge, or on a wide map, would show
 * empty strips. Zooms in until the basemap fills the map, as far as the markers
 * allow, then moves the view over.
 */
export function frameOnBasemap(
  { center, zoom: fitZoom, width, height }: Framing,
  [west, south, east, north]: BasemapBounds,
  coords: [number, number][],
): { center: { lng: number; lat: number }; zoom: number } {
  // Positions as a fraction of the world, 0 to 1 on each axis.
  const toUnit = (lng: number, lat: number) => maplibregl.MercatorCoordinate.fromLngLat({ lng, lat });
  const topLeft = toUnit(west, north);
  const bottomRight = toUnit(east, south);
  const middle = toUnit(center.lng, center.lat);
  const markers = coords.map(([lng, lat]) => toUnit(lng, lat));
  const xs = markers.map(m => m.x);
  const ys = markers.map(m => m.y);

  // The basemap is drawn in whole tiles, so it reaches the edges of the outermost ones.
  const coverage = (tileZoom: number) => {
    const tiles = 2 ** Math.max(0, tileZoom);
    return {
      x: [Math.floor(topLeft.x * tiles) / tiles, Math.ceil(bottomRight.x * tiles) / tiles] as [number, number],
      y: [Math.floor(topLeft.y * tiles) / tiles, Math.ceil(bottomRight.y * tiles) / tiles] as [number, number],
    };
  };
  const zoomFor = (pixels: number, fraction: number) => Math.log2(pixels / (512 * fraction));

  // Zooming in loads finer tiles, which can cover less, so check one tile zoom at a time.
  let coverZoom: number;
  for (let tileZoom = Math.floor(fitZoom); ; tileZoom++) {
    const { x, y } = coverage(tileZoom);
    coverZoom = Math.max(
      fitZoom,
      tileZoom,
      zoomFor(width * COVER_SLACK, x[1] - x[0]),
      zoomFor(height * COVER_SLACK, y[1] - y[0]),
    );
    if (coverZoom < tileZoom + 1) break;
  }
  const markerZoom = Math.min(
    zoomFor(Math.max(1, width - 2 * MARKER_EDGE_MARGIN), longestSpan(xs) || Number.EPSILON),
    zoomFor(Math.max(1, height - 2 * MARKER_EDGE_MARGIN), longestSpan(ys) || Number.EPSILON),
  );
  const zoom = Math.max(fitZoom, Math.min(coverZoom, markerZoom));

  const worldSize = 512 * 2 ** zoom;
  const covered = coverage(Math.floor(zoom));
  const shift = (at: number, size: number, cover: [number, number], places: number[]) =>
    shiftOntoBasemap(
      [at * worldSize - size / 2, at * worldSize + size / 2],
      [cover[0] * worldSize, cover[1] * worldSize],
      [Math.min(...places) * worldSize, Math.max(...places) * worldSize],
    );
  const dx = shift(middle.x, width, covered.x, xs);
  const dy = shift(middle.y, height, covered.y, ys);
  if (dx === 0 && dy === 0) return { center, zoom };
  const { lng, lat } = new maplibregl.MercatorCoordinate(
    middle.x + dx / worldSize,
    middle.y + dy / worldSize,
  ).toLngLat();
  return { center: { lng, lat }, zoom };
}

/**
 * Frames the map on the given `[lng, lat]` coordinates: a fixed zoom for one,
 * fit-to-bounds for several. Once the basemap has loaded, keeps the view on it.
 */
export function fitToCoords(
  map: Pick<maplibregl.Map, 'flyTo' | 'fitBounds' | 'jumpTo' | 'getSource' | 'getCenter' | 'getZoom' | 'getContainer'>,
  coords: [number, number][],
): void {
  if (coords.length === 1) {
    map.flyTo({ center: coords[0], zoom: 8, duration: 0 });
  } else {
    map.fitBounds(boundsFor(coords), { padding: 40, maxZoom: 10, duration: 0 });
  }

  const bounds = map.getSource<maplibregl.VectorTileSource>(SOURCE_NAME)?.bounds;
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  if (!bounds || width === 0 || height === 0) return;
  const center = map.getCenter();
  const zoom = map.getZoom();
  const framed = frameOnBasemap({ center, zoom, width, height }, bounds, coords);
  if (framed.center !== center || framed.zoom !== zoom) map.jumpTo(framed);
}
