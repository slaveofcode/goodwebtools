// worker/build-allowlist.js
// Shared allowlist for the Dockerfile build relay. Plain ESM with no
// dependencies: imported by the Worker and by the island via a relative path.

/**
 * @typedef {Object} RegistryEntry
 * @property {string} upstream  https:// origin the Worker proxies to.
 * @property {string} route     Plain-HTTP mirror host the guest pulls from.
 * @property {string[]} cdn     Exact blob CDN hostnames the registry redirects to.
 */

/**
 * Supported registries, keyed by registry name.
 * Blob CDN lists start from observed pulls and are extended in Task 4.
 * @type {Record<string, RegistryEntry>}
 */
export const REGISTRIES = {
  'docker.io': {
    upstream: 'https://registry-1.docker.io',
    route: 'docker.io.reg.gwt',
    cdn: ['production.cloudflare.docker.com'],
  },
  'ghcr.io': {
    upstream: 'https://ghcr.io',
    route: 'ghcr.io.reg.gwt',
    cdn: ['pkg-containers.githubusercontent.com'],
  },
  'quay.io': {
    upstream: 'https://quay.io',
    route: 'quay.io.reg.gwt',
    cdn: ['cdn01.quay.io', 'cdn02.quay.io', 'cdn03.quay.io'],
  },
  'gcr.io': {
    upstream: 'https://gcr.io',
    route: 'gcr.io.reg.gwt',
    cdn: ['storage.googleapis.com'],
  },
  'registry.k8s.io': {
    upstream: 'https://registry.k8s.io',
    route: 'registry.k8s.io.reg.gwt',
    cdn: [],
  },
  'public.ecr.aws': {
    upstream: 'https://public.ecr.aws',
    route: 'public.ecr.aws.reg.gwt',
    cdn: [],
  },
  'mcr.microsoft.com': {
    upstream: 'https://mcr.microsoft.com',
    route: 'mcr.microsoft.com.reg.gwt',
    cdn: [],
  },
};

/**
 * Registry token/auth hosts. Not a pull target, but the anonymous token
 * dance for Docker Hub must reach this host.
 * @type {string[]}
 */
export const REGISTRY_AUTH_HOSTS = ['auth.docker.io'];

/**
 * Exact hostnames the build RUN step may reach over the Wisp relay (in
 * addition to the registries and their blob CDNs).
 * @type {string[]}
 */
export const RUN_HOSTS = [
  'dl-cdn.alpinelinux.org',
  'deb.debian.org',
  'security.debian.org',
  'archive.ubuntu.com',
  'security.ubuntu.com',
  'ports.ubuntu.com',
  'pypi.org',
  'files.pythonhosted.org',
  'proxy.golang.org',
  'sum.golang.org',
  'crates.io',
  'static.crates.io',
  'index.crates.io',
  'rubygems.org',
  'repo.maven.apache.org',
  'github.com',
  'codeload.github.com',
  'objects.githubusercontent.com',
  'raw.githubusercontent.com',
];

/** Route host the guest uses for npm package fetches (served by /pkg/npm). */
export const NPM_ROUTE_HOST = 'registry.npmjs.org.pkg.gwt';

/** @type {Set<string>} */
const ALLOWED = new Set([
  ...RUN_HOSTS,
  ...REGISTRY_AUTH_HOSTS,
  ...Object.values(REGISTRIES).map(r => new URL(r.upstream).hostname),
  ...Object.values(REGISTRIES).flatMap(r => r.cdn),
]);

/**
 * True when `name` is an IPv4 or IPv6 literal (including bracketed IPv6).
 * @param {string} name
 * @returns {boolean}
 */
function isIpLiteral(name) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(name) || name.includes(':');
}

/**
 * Exact, case-insensitive allowlist check. One trailing dot is ignored.
 * IP literals and empty names are refused.
 * @param {string} name
 * @returns {boolean}
 */
export function isAllowedHost(name) {
  if (typeof name !== 'string') return false;
  let host = name.toLowerCase();
  if (host.endsWith('.')) host = host.slice(0, -1);
  if (host === '' || isIpLiteral(host)) return false;
  return ALLOWED.has(host);
}

/**
 * Route host for a registry name, or null when the registry is unsupported.
 * @param {string} registry
 * @returns {string | null}
 */
export function routeHostFor(registry) {
  if (!Object.prototype.hasOwnProperty.call(REGISTRIES, registry)) return null;
  return REGISTRIES[registry].route;
}
