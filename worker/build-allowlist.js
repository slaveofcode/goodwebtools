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
 * `cdn` lists the hosts each registry redirects manifest and blob requests to,
 * logged from real pulls on 2026-12-09 (and, where the registry picks a host
 * by the client's region, every host its published configuration names).
 * The registry's own host is always allowed and is not repeated here.
 * @type {Record<string, RegistryEntry>}
 */
export const REGISTRIES = {
  'docker.io': {
    upstream: 'https://registry-1.docker.io',
    route: 'docker.io.reg.gwt',
    // Blob redirects: Cloudflare, CloudFront and R2 by client location
    // (the R2 host is the one Docker's allowlist documentation names).
    cdn: [
      'production.cloudflare.docker.com',
      'production.cloudfront.docker.com',
      'docker-images-prod.6aa30f8b08e16409b46e0173d6de2f56.r2.cloudflarestorage.com',
    ],
  },
  'ghcr.io': {
    upstream: 'https://ghcr.io',
    route: 'ghcr.io.reg.gwt',
    cdn: ['pkg-containers.githubusercontent.com'],
  },
  'quay.io': {
    upstream: 'https://quay.io',
    route: 'quay.io.reg.gwt',
    cdn: ['cdn.quay.io', 'cdn01.quay.io', 'cdn02.quay.io', 'cdn03.quay.io', 'cdn04.quay.io', 'cdn05.quay.io', 'cdn06.quay.io'],
  },
  'gcr.io': {
    upstream: 'https://gcr.io',
    route: 'gcr.io.reg.gwt',
    // gcr.io is served by Artifact Registry: blobs redirect to
    // https://gcr.io/artifacts-downloads/..., its own host (no
    // storage.googleapis.com).
    cdn: [],
  },
  'registry.k8s.io': {
    upstream: 'https://registry.k8s.io',
    route: 'registry.k8s.io.reg.gwt',
    // Blobs: cdn.registry.k8s.io. Manifests (and blobs it cannot serve
    // from the CDN): the Artifact Registry region of the archeio instance
    // that answered (kubernetes/k8s.io infra/gcp/terraform/modules/oci-proxy).
    cdn: [
      'cdn.registry.k8s.io',
      'asia-east1-docker.pkg.dev',
      'asia-northeast1-docker.pkg.dev',
      'asia-northeast2-docker.pkg.dev',
      'asia-south1-docker.pkg.dev',
      'australia-southeast1-docker.pkg.dev',
      'europe-north1-docker.pkg.dev',
      'europe-southwest1-docker.pkg.dev',
      'europe-west1-docker.pkg.dev',
      'europe-west10-docker.pkg.dev',
      'europe-west2-docker.pkg.dev',
      'europe-west3-docker.pkg.dev',
      'europe-west4-docker.pkg.dev',
      'europe-west8-docker.pkg.dev',
      'europe-west9-docker.pkg.dev',
      'southamerica-west1-docker.pkg.dev',
      'us-central1-docker.pkg.dev',
      'us-east1-docker.pkg.dev',
      'us-east4-docker.pkg.dev',
      'us-east5-docker.pkg.dev',
      'us-south1-docker.pkg.dev',
      'us-west1-docker.pkg.dev',
      'us-west2-docker.pkg.dev',
    ],
  },
  'public.ecr.aws': {
    upstream: 'https://public.ecr.aws',
    route: 'public.ecr.aws.reg.gwt',
    cdn: ['d2glxqk2uabbnd.cloudfront.net'],
  },
  'mcr.microsoft.com': {
    upstream: 'https://mcr.microsoft.com',
    route: 'mcr.microsoft.com.reg.gwt',
    // Regional data endpoints (the ones that exist; <region>.data.mcr...).
    cdn: [
      'centralus.data.mcr.microsoft.com',
      'eastus.data.mcr.microsoft.com',
      'westus.data.mcr.microsoft.com',
      'westus2.data.mcr.microsoft.com',
      'westcentralus.data.mcr.microsoft.com',
      'northeurope.data.mcr.microsoft.com',
      'westeurope.data.mcr.microsoft.com',
      'eastasia.data.mcr.microsoft.com',
      'southeastasia.data.mcr.microsoft.com',
    ],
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
