/**
 * Site analytics configuration.
 *
 * Production analytics tags are stored in the site's D1 `site_settings` row
 * under key `analyticsTags` (migrations/0005_site_analytics_tags_prod.sql) and
 * served by the site's own settings API:
 *
 *   GET /api/_site/settings         -> { analyticsTags: { ... } }
 *   GET /api/_site/analytics-config -> { analyticsTags: { ... }, enabled: { ... } }
 *
 * The stored object is still fetched at runtime and tags only load on a
 * production build (NEXT_PUBLIC_BUILD_ENV=production), but these ids are
 * public (not secrets): `DEFAULT_ANALYTICS_TAGS` holds the production tags
 * recorded for this site so a D1 `storage_error` never leaves the page
 * without Plausible and Clarity. Stored values always win over the defaults.
 */

declare global {
  interface ImportMetaEnv {
    readonly NEXT_PUBLIC_BUILD_ENV?: string;
  }
}

declare const __SITE_BUILD_ENV__: string | undefined;

export interface CloudflareAnalyticsTag {
  /** Cloudflare Web Analytics token, passed as data-cf-beacon={"token": ...}. */
  token: string;
}

export interface PlausibleAnalyticsTag {
  /** Script URL exactly as stored in the site settings. */
  src: string;
  /** Domain the script counts (`data-domain`). */
  domain: string;
}

/** The public analyticsTags shape stored in D1 and returned by the settings API. */
export interface SiteAnalyticsTags {
  /** Cloudflare Web Analytics beacon token. */
  cloudflare?: string;
  plausible?: PlausibleAnalyticsTag;
  /** Google Tag Manager container id; the tag is skipped entirely when absent. */
  gtm?: string;
  /** Google Analytics 4 measurement id. */
  ga4?: string;
  /** Microsoft Clarity project id. */
  clarity?: string;
}

export const SETTINGS_ENDPOINT = "/api/_site/settings";
export const ANALYTICS_CONFIG_ENDPOINT = "/api/_site/analytics-config";

/** Vendor loader addresses used by the layout when the matching tag exists. */
export const CLOUDFLARE_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";
export const GTM_SRC = "https://www.googletagmanager.com/gtm.js";
export const GA4_SRC = "https://www.googletagmanager.com/gtag/js";
export const CLARITY_SRC = "https://www.clarity.ms/tag";

/**
 * Empty placeholder kept for older imports. Live values come from D1 through
 * `loadSiteAnalyticsTags()`; never add vendor ids or script URLs here.
 */
export const SITE_ANALYTICS: SiteAnalyticsTags = {};

/**
 * Public production analytics tags for pvfcalculator.com. None of these values
 * is a secret — they are the ids the page hands to the vendor scripts — so
 * they double as the fallback when `/api/_site/settings` and
 * `/api/_site/analytics-config` cannot read D1 (storage_error, 5xx, offline).
 */
export const DEFAULT_ANALYTICS_TAGS: SiteAnalyticsTags = {
  ga4: "G-PKFFM8ZL3T",
  clarity: "ztem36rs3x",
  cloudflare: "1290f712e1cf45e3bce683370c5c30ea",
  plausible: {
    src: "https://plausible.shipsolo.io/js/script.js",
    domain: "pvfcalculator.com",
  },
};

/**
 * Build-time environment, e.g. "production" on the live site and
 * "development" for preview/dev builds. Resolved while the site is built
 * (Vite's define then the Node environment), never in the browser.
 */
export function resolveBuildEnv(): string {
  try {
    // Vite replaces this exact expression at build time (astro.config.mjs).
    const fromVite = import.meta.env.NEXT_PUBLIC_BUILD_ENV;
    if (typeof fromVite === "string" && fromVite.trim()) return fromVite.trim();
  } catch {
    // Fall through to the other build-time markers.
  }
  try {
    // astro.config.mjs also defines __SITE_BUILD_ENV__; `typeof` keeps this
    // safe if the module is evaluated outside Vite.
    const fromDefine = typeof __SITE_BUILD_ENV__ === "string" ? __SITE_BUILD_ENV__ : "";
    if (fromDefine.trim()) return fromDefine.trim();
  } catch {
    // Fall through to the Node environment.
  }
  try {
    const nodeProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
    const fromNode = nodeProcess?.env?.NEXT_PUBLIC_BUILD_ENV;
    if (typeof fromNode === "string" && fromNode.trim()) return fromNode.trim();
  } catch {
    // Fall back to development.
  }
  return "development";
}

/** True only when the site is built for the live domain. */
export function isProductionBuild(): boolean {
  return resolveBuildEnv() === "production";
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Keeps only the public analytics tag fields the page understands. */
export function normalizeAnalyticsTags(value: unknown): SiteAnalyticsTags {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const tags: SiteAnalyticsTags = {};

  const cloudflare = nonEmptyString(raw.cloudflare);
  if (cloudflare) tags.cloudflare = cloudflare;

  const plausibleRaw = raw.plausible;
  if (plausibleRaw && typeof plausibleRaw === "object" && !Array.isArray(plausibleRaw)) {
    const plausible = plausibleRaw as Record<string, unknown>;
    const src = nonEmptyString(plausible.src);
    const domain = nonEmptyString(plausible.domain);
    if (src && domain) tags.plausible = { src, domain };
  }

  const gtm = nonEmptyString(raw.gtm);
  if (gtm) tags.gtm = gtm;
  const ga4 = nonEmptyString(raw.ga4);
  if (ga4) tags.ga4 = ga4;
  const clarity = nonEmptyString(raw.clarity);
  if (clarity) tags.clarity = clarity;

  return tags;
}

/** Parses either the stored JSON text or an already-decoded analyticsTags value. */
export function parseAnalyticsTags(value: unknown): SiteAnalyticsTags {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return {};
    try {
      return normalizeAnalyticsTags(JSON.parse(trimmed));
    } catch {
      return {};
    }
  }
  return normalizeAnalyticsTags(value);
}

/** Builds the beacon payload expected by data-cf-beacon when the token exists. */
export function cloudflareBeacon(tags: SiteAnalyticsTags = SITE_ANALYTICS): CloudflareAnalyticsTag | null {
  const token = nonEmptyString(tags?.cloudflare);
  return token ? { token } : null;
}

/** True when at least one tag is configured. */
export function hasAnalyticsTags(tags: SiteAnalyticsTags = SITE_ANALYTICS): boolean {
  if (!tags || typeof tags !== "object") return false;
  const cloudflare = nonEmptyString(tags.cloudflare);
  const plausible = Boolean(
    tags.plausible && nonEmptyString(tags.plausible.src) && nonEmptyString(tags.plausible.domain),
  );
  const gtm = nonEmptyString(tags.gtm);
  const ga4 = nonEmptyString(tags.ga4);
  const clarity = nonEmptyString(tags.clarity);
  return Boolean(cloudflare || plausible || gtm || ga4 || clarity);
}

interface FetchResponseLike {
  ok?: boolean;
  json?: () => Promise<unknown>;
}

type FetchLike = (
  input: string,
  init?: Record<string, unknown>,
) => Promise<FetchResponseLike> | FetchResponseLike;

function getFetch(): FetchLike | null {
  try {
    const root = globalThis as unknown as {
      fetch?: FetchLike;
      window?: { fetch?: FetchLike };
    };
    if (typeof root.fetch === "function") return root.fetch.bind(globalThis) as FetchLike;
    if (root.window && typeof root.window.fetch === "function") {
      return root.window.fetch.bind(root.window) as FetchLike;
    }
  } catch {
    // No fetch available (SSR/build); the caller gets an empty config.
  }
  return null;
}

async function readEndpoint(endpoint: string): Promise<SiteAnalyticsTags> {
  const fetcher = getFetch();
  if (!fetcher) return {};
  try {
    const response = await fetcher(endpoint, {
      method: "GET",
      headers: { accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response || response.ok === false || typeof response.json !== "function") return {};
    const payload = await response.json();
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      const record = payload as Record<string, unknown>;
      return parseAnalyticsTags(record.analyticsTags);
    }
  } catch {
    // Measurement must never break the page; an unreadable endpoint means no tags.
  }
  return {};
}

/**
 * Completes `primary` with `fallback`: stored values win, missing vendors come
 * from the fallback so every public tag still loads.
 */
export function mergeAnalyticsTags(
  primary: SiteAnalyticsTags | null | undefined,
  fallback: SiteAnalyticsTags | null | undefined,
): SiteAnalyticsTags {
  const merged: SiteAnalyticsTags = { ...normalizeAnalyticsTags(fallback) };
  const override = normalizeAnalyticsTags(primary);
  if (override.cloudflare) merged.cloudflare = override.cloudflare;
  if (override.plausible) merged.plausible = override.plausible;
  if (override.gtm) merged.gtm = override.gtm;
  if (override.ga4) merged.ga4 = override.ga4;
  if (override.clarity) merged.clarity = override.clarity;
  return merged;
}

/**
 * Reads the analyticsTags stored in D1 through the site's own settings API.
 * Falls back to /api/_site/analytics-config when the settings row is absent,
 * and to the public `DEFAULT_ANALYTICS_TAGS` when neither can be read. Never
 * throws: a D1 `storage_error` still yields usable Plausible/Clarity tags.
 */
export async function loadSiteAnalyticsTags(): Promise<SiteAnalyticsTags> {
  let stored: SiteAnalyticsTags = {};
  try {
    const fromSettings = await readEndpoint(SETTINGS_ENDPOINT);
    if (hasAnalyticsTags(fromSettings)) {
      stored = fromSettings;
    } else {
      const fromConfig = await readEndpoint(ANALYTICS_CONFIG_ENDPOINT);
      if (hasAnalyticsTags(fromConfig)) stored = fromConfig;
    }
  } catch {
    stored = {};
  }
  return mergeAnalyticsTags(stored, DEFAULT_ANALYTICS_TAGS);
}
