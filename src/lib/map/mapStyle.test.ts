// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { MercatorCoordinate } from 'maplibre-gl';
import { fitToCoords, frameOnBasemap, type BasemapBounds } from './mapStyle';

// Covers x from 5°E to 80°E. At zoom 2 its tiles are 90° wide, so they start at 0°.
const BASEMAP: BasemapBounds = [5, 0, 80, 60];

/** Longitude at the left and right edges of a framed map. */
function edges(center: { lng: number; lat: number }, zoom: number, width: number): [number, number] {
  const degrees = (width / (512 * 2 ** zoom)) * 360;
  return [center.lng - degrees / 2, center.lng + degrees / 2];
}

describe('frameOnBasemap', () => {
  it('leaves a map alone when the basemap fills it', () => {
    const center = { lng: 35, lat: 32 };
    expect(frameOnBasemap({ center, zoom: 7, width: 340, height: 190 }, BASEMAP, [[35, 32]]))
      .toEqual({ center, zoom: 7 });
  });

  it('moves the map over until the empty strip on the left is gone', () => {
    const framing = { center: { lng: 20, lat: 25 }, zoom: 2.2, width: 340, height: 100 };
    expect(edges(framing.center, 2.2, 340)[0]).toBeLessThan(0);
    const { center: moved } = frameOnBasemap(framing, BASEMAP, [[32, 20], [47, 40]]);
    expect(edges(moved, 2.2, 340)[0]).toBeCloseTo(0, 5);
    expect(moved.lat).toBeCloseTo(25, 5);
  });

  it('keeps every marker in view, even where the basemap stops', () => {
    const coords: [number, number][] = [[-6.9, 37], [35, 32]];
    const framing = { center: { lng: 14, lat: 35 }, zoom: 2.2, width: 340, height: 100 };
    const { center: moved } = frameOnBasemap(framing, BASEMAP, coords);
    const left = edges(moved, 2.2, 340)[0];
    const marginDegrees = (16 / (512 * 2 ** 2.2)) * 360;
    expect(left).toBeCloseTo(-6.9 - marginDegrees, 5);
  });

  it('zooms in until the basemap fills a wide map', () => {
    const framing = { center: { lng: 38, lat: 27 }, zoom: 2.6, width: 900, height: 250 };
    const [before, after] = edges(framing.center, 2.6, 900);
    expect(before).toBeLessThan(0);
    expect(after).toBeGreaterThan(90);
    const framed = frameOnBasemap(framing, BASEMAP, [[17, 28], [33, 17], [43, 36]]);
    const [left, right] = edges(framed.center, framed.zoom, 900);
    expect(framed.zoom).toBeGreaterThan(2.6);
    expect(left).toBeGreaterThanOrEqual(-1e-6);
    expect(right).toBeLessThanOrEqual(90 + 1e-6);
  });

  it('stops zooming in where a marker would leave the map', () => {
    const coords: [number, number][] = [[2, 30], [88, 30]];
    const framed = frameOnBasemap({ center: { lng: 45, lat: 30 }, zoom: 1, width: 900, height: 250 }, BASEMAP, coords);
    const [left, right] = edges(framed.center, framed.zoom, 900);
    const marginDegrees = (16 / (512 * 2 ** framed.zoom)) * 360;
    expect(left).toBeLessThanOrEqual(2 - marginDegrees + 1e-6);
    expect(right).toBeGreaterThanOrEqual(88 + marginDegrees - 1e-6);
  });

  it('moves up and down as well', () => {
    const framing = { center: { lng: 40, lat: 5 }, zoom: 3, width: 100, height: 190 };
    const { center: moved } = frameOnBasemap(framing, BASEMAP, [[40, 9], [42, 12]]);
    const bottom = MercatorCoordinate.fromLngLat(moved).y + 190 / 2 / (512 * 2 ** 3);
    expect(bottom).toBeCloseTo(0.5, 5);
  });
});

describe('fitToCoords', () => {
  function makeMap(bounds: BasemapBounds | undefined) {
    return {
      flyTo: vi.fn(),
      fitBounds: vi.fn(),
      jumpTo: vi.fn(),
      getSource: vi.fn(() => (bounds ? { bounds } : undefined)),
      getCenter: () => ({ lng: 20, lat: 25 }),
      getZoom: () => 2.2,
      getContainer: () => ({ clientWidth: 340, clientHeight: 100 }),
    };
  }
  type MapArg = Parameters<typeof fitToCoords>[0];

  it('only frames the places before the basemap has loaded', () => {
    const map = makeMap(undefined);
    fitToCoords(map as unknown as MapArg, [[32, 20], [47, 40]]);
    expect(map.fitBounds).toHaveBeenCalledOnce();
    expect(map.jumpTo).not.toHaveBeenCalled();
  });

  it('moves off the empty strip once the basemap has loaded', () => {
    const map = makeMap(BASEMAP);
    fitToCoords(map as unknown as MapArg, [[32, 20], [47, 40]]);
    expect(map.jumpTo).toHaveBeenCalledOnce();
  });
});
