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

/**
 * The center that keeps a framed map on the basemap. The basemap is cut to the
 * biblical lands, so framing places near its edge would show an empty strip.
 */
export function centerOnBasemap(
  { center, zoom, width, height }: Framing,
  [west, south, east, north]: BasemapBounds,
  coords: [number, number][],
): { lng: number; lat: number } {
  const worldSize = 512 * 2 ** zoom;
  // The basemap is drawn in whole tiles, so it reaches the edges of the outermost ones.
  const tiles = 2 ** Math.max(0, Math.floor(zoom));
  const toWorld = (lng: number, lat: number) => {
    const { x, y } = maplibregl.MercatorCoordinate.fromLngLat({ lng, lat });
    return { x: x * worldSize, y: y * worldSize };
  };
  const tileStart = (world: number) => (Math.floor((world / worldSize) * tiles) / tiles) * worldSize;
  const tileEnd = (world: number) => (Math.ceil((world / worldSize) * tiles) / tiles) * worldSize;

  const middle = toWorld(center.lng, center.lat);
  const topLeft = toWorld(west, north);
  const bottomRight = toWorld(east, south);
  const markers = coords.map(([lng, lat]) => toWorld(lng, lat));
  const xs = markers.map(m => m.x);
  const ys = markers.map(m => m.y);

  const dx = shiftOntoBasemap(
    [middle.x - width / 2, middle.x + width / 2],
    [tileStart(topLeft.x), tileEnd(bottomRight.x)],
    [Math.min(...xs), Math.max(...xs)],
  );
  const dy = shiftOntoBasemap(
    [middle.y - height / 2, middle.y + height / 2],
    [tileStart(topLeft.y), tileEnd(bottomRight.y)],
    [Math.min(...ys), Math.max(...ys)],
  );
  if (dx === 0 && dy === 0) return center;
  const { lng, lat } = new maplibregl.MercatorCoordinate(
    (middle.x + dx) / worldSize,
    (middle.y + dy) / worldSize,
  ).toLngLat();
  return { lng, lat };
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
  if (!bounds) return;
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const center = map.getCenter();
  const moved = centerOnBasemap({ center, zoom: map.getZoom(), width, height }, bounds, coords);
  if (moved !== center) map.jumpTo({ center: moved });
}
