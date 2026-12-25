/** The place prayer times are shown for: saved once, shared by Jadwal Sholat and the Imsakiyah page. */
import { CITIES, deviceUtcOffset } from './prayer.lib';

export interface Place { name: string; lat: number; lng: number; tz: number }

const TZ_NAME: Record<number, string> = { 7: 'WIB', 8: 'WITA', 9: 'WIT' };
export const zoneName = (tz: number) => TZ_NAME[tz] ?? `UTC${tz >= 0 ? '+' : ''}${tz}`;

const STORE = 'gwt-jadwal-sholat';
export const loadPlace = (): { place?: Place; ihtiyat?: boolean } => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } };
export const savePlace = (v: { place: Place; ihtiyat: boolean }) => { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* private mode */ } };

export const DEFAULT_PLACE: Place = CITIES.find(c => c.name === 'Jakarta')!;
/** The city's name when the place is one from the list, '' for "my location". */
export const cityNameOf = (p: Place) => (CITIES.some(c => c.name === p.name && c.lat === p.lat) ? p.name : '');

/** Ask the browser where we are. The device's clock is right for where the device is, so its zone is used. */
export function locatePlace(name: string, ok: (p: Place) => void, fail: () => void): void {
  if (!navigator.geolocation) { fail(); return; }
  navigator.geolocation.getCurrentPosition(
    pos => ok({ name, lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4), tz: deviceUtcOffset(new Date()) }),
    fail,
    { enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 },
  );
}
