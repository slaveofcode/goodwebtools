import type { StyleSpecification } from 'maplibre-gl';
import type { LatLng } from './coord.lib';

/**
 * CARTO raster tiles. 'auto' follows the site theme.
 *
 * CARTO needs an API key on every tile URL (`?key=`). Its terms require the browser to
 * fetch tiles directly (no server proxy), so the key is public by design and is locked
 * to our domains in the CARTO dashboard. It comes from the PUBLIC_CARTO_KEY build
 * variable; without it CARTO serves an "API key required" placeholder.
 */
const CARTO_KEY: string = import.meta.env.PUBLIC_CARTO_KEY ?? '';

export type StyleChoice = 'auto' | 'liberty' | 'bright' | 'positron' | 'dark';
export type ConcreteStyle = Exclude<StyleChoice, 'auto'>;

export const MAP_STYLES: { id: StyleChoice; label: string }[] = [
  { id: 'auto', label: 'Match site' },
  { id: 'liberty', label: 'Liberty' },
  { id: 'bright', label: 'Bright' },
  { id: 'positron', label: 'Positron' },
  { id: 'dark', label: 'Dark' },
];

type CartoVariant = 'voyager' | 'light' | 'dark';

const CARTO_PATH: Record<CartoVariant, string> = {
  voyager: 'rastertiles/voyager',
  light:   'light_all',
  dark:    'dark_all',
};

const STYLE_VARIANT: Record<ConcreteStyle, CartoVariant> = {
  liberty:  'voyager',
  bright:   'light',
  positron: 'light',
  dark:     'dark',
};

const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors © <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>';

function cartoMapStyle(variant: CartoVariant, key: string): StyleSpecification {
  const path = CARTO_PATH[variant];
  const query = key ? `?key=${encodeURIComponent(key)}` : '';
  const tiles = (['a','b','c','d'] as const).map(
    s => `https://${s}.basemaps.cartocdn.com/${path}/{z}/{x}/{y}@2x.png${query}`
  );
  return {
    version: 8,
    sources: {
      carto: { type: 'raster', tiles, tileSize: 512, attribution: ATTRIBUTION },
    },
    layers: [{ id: 'carto', type: 'raster', source: 'carto', minzoom: 0, maxzoom: 22 }],
  };
}

/** Resolve a style choice (+ current site theme) to a concrete CARTO raster style object. */
export function resolveStyle(choice: StyleChoice, siteTheme: 'light' | 'dark', key: string = CARTO_KEY): { id: ConcreteStyle; style: StyleSpecification } {
  const id: ConcreteStyle = choice === 'auto' ? (siteTheme === 'dark' ? 'dark' : 'liberty') : choice;
  return { id, style: cartoMapStyle(STYLE_VARIANT[id], key) };
}

/** Great-circle distance between two points, in metres. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371008.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Human-readable distance. */
export function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(2)} km`;
}
