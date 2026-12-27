import { openDB, type IDBPDatabase } from 'idb';
import { objectForFile } from '@/registry/file-object';

// A one-shot IndexedDB channel for passing an image between tools across a full
// page navigation (Astro reloads the page). localStorage is too small for images.
interface PendingRecord {
  blob: Blob;
  name: string;
  ts: number;
}

const DB_NAME = 'gwt-handoff';
const STORE = 'image';
const KEY = 'pending';
const DEFAULT_MAX_AGE = 60_000; // 1 minute

let dbPromise: Promise<IDBPDatabase> | null = null;
function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE);
      },
    });
  }
  return dbPromise;
}

/** A record stamped at `ts` is fresh if `now` is within `maxAgeMs` of it. */
export function isFresh(ts: number, now: number, maxAgeMs: number): boolean {
  return now - ts <= maxAgeMs;
}

/** Store an image for the next tool to pick up. Overwrites any pending image. */
export async function putPendingImage(blob: Blob, name: string): Promise<void> {
  try {
    await (await db()).put(STORE, { blob, name, ts: Date.now() } satisfies PendingRecord, KEY);
  } catch {
    /* storage unavailable / quota — handoff is best-effort */
  }
}

/** Read and delete the pending image, if any and still fresh. */
export async function takePendingImage(
  maxAgeMs = DEFAULT_MAX_AGE,
): Promise<{ blob: Blob; name: string } | null> {
  try {
    const conn = await db();
    const rec = (await conn.get(STORE, KEY)) as PendingRecord | undefined;
    await conn.delete(STORE, KEY); // one-shot: always clear
    if (!rec || !isFresh(rec.ts, Date.now(), maxAgeMs)) return null;
    return { blob: rec.blob, name: rec.name };
  } catch {
    return null;
  }
}

/** Store the image, then navigate to the annotator, which loads it on mount. */
export async function sendImageToAnnotator(blob: Blob, name = 'image.png'): Promise<void> {
  await putPendingImage(blob, name);
  window.location.href = '/tools/image-annotate';
}

// --- Files dropped on the homepage -------------------------------------------
// The homepage parks dropped files here, the object page reads their names for its
// banner, and the tool page the visitor picks takes them (see drop-handoff.ts).
// Same database and store as the image handoff, under its own key.

interface DroppedRecord {
  files: { blob: Blob; name: string; type: string }[];
  slug: string | null;
  ts: number;
}

const DROP_KEY = 'drop';
/** How long a dropped file waits for the visitor to pick a tool. */
export const DROP_MAX_AGE = 300_000; // 5 minutes

/**
 * The parked drop's object and time, readable at once: the object page uses it when a
 * tool is tapped before its scripts have looked in the database (see [object].astro).
 */
export const DROP_FLAG = 'gwt-drop';
function setDropFlag(value: string | null): void {
  try { if (value) sessionStorage.setItem(DROP_FLAG, value); else sessionStorage.removeItem(DROP_FLAG); } catch { /* storage off */ }
}

/** Park files dropped on the homepage. Overwrites any earlier drop. */
export async function putDroppedFiles(files: File[]): Promise<void> {
  const first = files[0];
  const slug = first ? objectForFile(first.name, first.type) : null;
  const rec: DroppedRecord = {
    files: files.map(f => ({ blob: f, name: f.name, type: f.type })),
    slug,
    ts: Date.now(),
  };
  try {
    await (await db()).put(STORE, rec, DROP_KEY);
    setDropFlag(slug && `${slug}|${rec.ts}`);
  } catch {
    /* storage unavailable — the drop just won't carry over */
  }
}

async function readDropped(maxAgeMs: number): Promise<DroppedRecord | null> {
  try {
    const rec = (await (await db()).get(STORE, DROP_KEY)) as DroppedRecord | undefined;
    return rec && isFresh(rec.ts, Date.now(), maxAgeMs) ? rec : null;
  } catch {
    return null;
  }
}

/** Names and object of the parked drop, without consuming it. */
export async function peekDroppedFiles(
  maxAgeMs = DROP_MAX_AGE,
): Promise<{ names: string[]; slug: string | null } | null> {
  const rec = await readDropped(maxAgeMs);
  return rec ? { names: rec.files.map(f => f.name), slug: rec.slug } : null;
}

/** Take (and clear) the parked drop, if still fresh. */
export async function takeDroppedFiles(maxAgeMs = DROP_MAX_AGE): Promise<File[] | null> {
  const rec = await readDropped(maxAgeMs);
  setDropFlag(null);
  try {
    await (await db()).delete(STORE, DROP_KEY); // one-shot: always clear
  } catch {
    /* ignore */
  }
  if (!rec || rec.files.length === 0) return null;
  return rec.files.map(f => new File([f.blob], f.name, { type: f.type }));
}
