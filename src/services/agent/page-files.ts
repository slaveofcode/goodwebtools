// The files the user dropped or chose on this page, so a browser agent
// (WebMCP) can run the page's action on them without handling files itself.
// `latest` is the last drop (single-file actions); `all` collects every file
// added since the page opened (multi-file actions like Merge PDF, where people
// often add files one at a time).
let latest: File[] = [];
let all: File[] = [];

const key = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

export function setPageFiles(list: File[]): void {
  if (!list.length) return;
  latest = list;
  const seen = new Set(all.map(key));
  all = [...all, ...list.filter(f => !seen.has(key(f)))];
}

/** The files of the last drop / pick. */
export function getPageFiles(): File[] {
  return latest;
}

/** Every distinct file added on this page, in order. */
export function getAllPageFiles(): File[] {
  return all;
}

export function clearPageFiles(): void {
  latest = [];
  all = [];
}
