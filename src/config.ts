/** Public GitHub repository for the project. */
export const REPO_URL = 'https://github.com/slaveofcode/goodwebtools';

/** Canonical production origin — used for canonical URLs, sitemap, and OG tags. */
export const SITE_URL = 'https://goodwebtools.com';

/** GoodWebTools Companion on the Chrome Web Store (installs in Chrome, Edge, Brave, Opera…). */
export const CHROME_EXTENSION_URL = 'https://chrome.google.com/webstore/detail/lpmlplhainfelpnahbjfhjmajhkcoojg';

export const SITE_NAME = 'GoodWebTools';
export const SITE_TAGLINE = 'Privacy-first client-side utilities that run entirely in your browser';

/**
 * Polar (polar.sh) hosted checkout link for optional "Buy me a coffee" support.
 * A checkout link is a public payment URL (not a secret). When empty, its button
 * on the support page is hidden. Payment happens on Polar's page in a new tab.
 */
export const POLAR_CHECKOUT_URL = 'https://buy.polar.sh/polar_cl_HMptINBlWf8fgwVIg1lGAihltf5FDKUN2yHIE3RNbEH';

/** Saweria page, the donation service for supporters in Indonesia. A public link; empty hides its button. */
export const SAWERIA_URL = 'https://saweria.co/velmlabs';

/**
 * Google Analytics 4 measurement ID. A GA4 ID is not secret — it's visible in
 * every visitor's page source — so it lives in the repo for reliability (a
 * Cloudflare build var kept getting dropped). Forks/staging/localhost never report
 * to it: the loader in Base.astro only runs GA on the production host(s) below, and
 * only after cookie consent (GDPR). PUBLIC_GA_ID (build var) still overrides if set.
 */
export const GA_ID = import.meta.env.PUBLIC_GA_ID || 'G-4Q9F8CL7FW';

/** Hostnames on which analytics may run (keeps forks/staging/localhost out). */
export const GA_ALLOWED_HOSTS = ['goodwebtools.com', 'www.goodwebtools.com'];

/**
 * When PUBLIC_NOINDEX is "1"/"true", every page emits robots noindex. Set it on
 * the staging build so search engines don't index the staging site.
 */
export const NOINDEX =
  import.meta.env.PUBLIC_NOINDEX === '1' || import.meta.env.PUBLIC_NOINDEX === 'true';

/** Short git SHA of the deployed build, injected at build time (see astro.config.mjs).
 * Falls back to 'dev' for local/dev where it isn't set. Public, non-secret. */
export const BUILD_SHA = import.meta.env.PUBLIC_BUILD_SHA || 'dev';

/** Cloudflare Turnstile PUBLIC site key (not a secret — it renders in every
 * visitor's page). Hardcoded as the default like GA_ID, because Cloudflare build
 * vars have been dropped in prod before; the PUBLIC_ override still wins if set.
 * The matching Secret Key lives in the TURNSTILE_SECRET Worker secret. Forks/
 * self-host can override with PUBLIC_TURNSTILE_SITE_KEY (Cloudflare test key
 * 1x00000000000000000000AA always passes). */
export const TURNSTILE_SITE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || '0x4AAAAAAFE6EiMkO_xbnWQL';
