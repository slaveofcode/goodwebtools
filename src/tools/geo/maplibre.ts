// MapLibre 6 finds its worker with a URL it builds from a plain string at runtime,
// which Vite cannot see, so the build never emitted maplibre-gl-worker.mjs and every
// GeoJSON source (Geo Viewer data, Maps measure line, Static Map overlays) silently
// never loaded. Bundle the worker ourselves and point MapLibre at it.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

export async function loadMapLibre(): Promise<typeof import('maplibre-gl')> {
  const ml = await import('maplibre-gl');
  ml.setWorkerUrl(workerUrl);
  return ml;
}
