// worker/build-allowlist.test.js
// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  REGISTRIES,
  RUN_HOSTS,
  NPM_ROUTE_HOST,
  isAllowedHost,
  routeHostFor,
} from './build-allowlist.js';

describe('isAllowedHost', () => {
  it('allows a RUN host', () => {
    expect(isAllowedHost('dl-cdn.alpinelinux.org')).toBe(true);
  });

  it('is case-insensitive and ignores one trailing dot', () => {
    expect(isAllowedHost('DL-CDN.alpinelinux.org.')).toBe(true);
  });

  it('refuses hosts that are not on the list', () => {
    expect(isAllowedHost('example.com')).toBe(false);
  });

  it('refuses IPv4 literals', () => {
    expect(isAllowedHost('1.2.3.4')).toBe(false);
  });

  it('refuses IPv6 literals', () => {
    expect(isAllowedHost('[::1]')).toBe(false);
    expect(isAllowedHost('::1')).toBe(false);
  });

  it('refuses subdomains of an allowed host', () => {
    expect(isAllowedHost('evil.dl-cdn.alpinelinux.org')).toBe(false);
  });

  it('refuses empty and non-string input', () => {
    expect(isAllowedHost('')).toBe(false);
    expect(isAllowedHost('.')).toBe(false);
    expect(isAllowedHost(undefined)).toBe(false);
    expect(isAllowedHost(null)).toBe(false);
  });

  it('allows every RUN host', () => {
    for (const h of RUN_HOSTS) expect(isAllowedHost(h)).toBe(true);
  });

  it('allows each registry upstream host', () => {
    for (const reg of Object.values(REGISTRIES)) {
      expect(isAllowedHost(new URL(reg.upstream).hostname)).toBe(true);
    }
  });

  it('allows Docker Hub token auth host', () => {
    expect(isAllowedHost('auth.docker.io')).toBe(true);
  });

  it('allows every listed blob CDN host', () => {
    for (const reg of Object.values(REGISTRIES)) {
      for (const h of reg.cdn) expect(isAllowedHost(h)).toBe(true);
    }
  });

  it('does not allow the npm route host as a RUN host', () => {
    expect(isAllowedHost(NPM_ROUTE_HOST)).toBe(false);
  });
});

describe('routeHostFor', () => {
  it('maps a registry to its route host', () => {
    expect(routeHostFor('ghcr.io')).toBe('ghcr.io.reg.gwt');
    expect(routeHostFor('docker.io')).toBe('docker.io.reg.gwt');
  });

  it('returns null for an unknown registry', () => {
    expect(routeHostFor('nope.io')).toBeNull();
  });

  it('returns null for prototype keys', () => {
    expect(routeHostFor('constructor')).toBeNull();
    expect(routeHostFor('__proto__')).toBeNull();
  });
});

describe('REGISTRIES', () => {
  it('covers the seven supported registries', () => {
    expect(Object.keys(REGISTRIES).sort()).toEqual([
      'docker.io', 'gcr.io', 'ghcr.io', 'mcr.microsoft.com',
      'public.ecr.aws', 'quay.io', 'registry.k8s.io',
    ]);
  });

  it('every upstream is an https:// URL', () => {
    for (const [name, reg] of Object.entries(REGISTRIES)) {
      expect(reg.upstream.startsWith('https://'), name).toBe(true);
    }
  });

  it('every route host is <registry>.reg.gwt', () => {
    for (const [name, reg] of Object.entries(REGISTRIES)) {
      expect(reg.route).toBe(`${name}.reg.gwt`);
    }
  });

  it('lists the observed blob CDN hosts', () => {
    expect(REGISTRIES['docker.io'].cdn).toContain('production.cloudfront.docker.com');
    expect(REGISTRIES['public.ecr.aws'].cdn).toEqual(['d2glxqk2uabbnd.cloudfront.net']);
    expect(REGISTRIES['registry.k8s.io'].cdn).toContain('cdn.registry.k8s.io');
    expect(REGISTRIES['mcr.microsoft.com'].cdn).toContain('centralus.data.mcr.microsoft.com');
  });

  it('does not allow all of storage.googleapis.com', () => {
    expect(isAllowedHost('storage.googleapis.com')).toBe(false);
  });

  it('every cdn entry is a bare hostname', () => {
    for (const reg of Object.values(REGISTRIES)) {
      expect(Array.isArray(reg.cdn)).toBe(true);
      for (const h of reg.cdn) expect(h).toMatch(/^[a-z0-9.-]+$/);
    }
  });
});

describe('NPM_ROUTE_HOST', () => {
  it('is the npm package route host', () => {
    expect(NPM_ROUTE_HOST).toBe('registry.npmjs.org.pkg.gwt');
  });
});
