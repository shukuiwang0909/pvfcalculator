/**
 * Third-party analytics tags for this site.
 *
 * These values are mirrored verbatim from the analytics tags stored in the
 * site settings (analyticsTags):
 *
 *   cloudflare : 1290f712e1cf45e3bce683370c5c30ea   (Cloudflare Web Analytics beacon token)
 *   plausible  : https://plausible.shipsolo.io/js/script.js, domain pvfcalculator.com
 *   gtm        : not configured -> the Google Tag Manager tag is skipped
 *
 * This module is the only place the tag values live: there is no
 * lib/site-config.json, and no value is repeated in a layout or a component.
 *
 * The layout's injector only loads them on a production build (see
 * `isProductionBuild`), so preview/dev output carries no third-party script
 * reference. The only hosts this configuration can ever load are
 * static.cloudflareinsights.com, plausible.shipsolo.io and
 * www.googletagmanager.com.
 */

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

export interface SiteAnalyticsTags {
  cloudflare?: CloudflareAnalyticsTag;
  plausible?: PlausibleAnalyticsTag;
  /** Google Tag Manager container id; the tag is skipped entirely when absent. */
  gtm?: string;
}

/** Cloudflare Web Analytics beacon script. */
export const CLOUDFLARE_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

/** Google Tag Manager loader; `?id=<gtm>` is appended when a container exists. */
export const GTM_SRC = "https://www.googletagmanager.com/gtm.js";

/** Tag config mirrored from the stored site settings. */
export const SITE_ANALYTICS: SiteAnalyticsTags = {
  cloudflare: { token: "1290f712e1cf45e3bce683370c5c30ea" },
  plausible: {
    src: "https://plausible.shipsolo.io/js/script.js",
    domain: "pvfcalculator.com",
  },
  // gtm: "GTM-XXXXXXX", // only when the site settings actually store a container
};

/**
 * Build-time environment, e.g. "production" on the live site and
 * "development" for preview/dev builds. Resolved while the site is built
 * (Vite's define then the Node environment), never in the browser.
 */
export function resolveBuildEnv(): string {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    const fromVite = meta.env?.NEXT_PUBLIC_BUILD_ENV;
    if (typeof fromVite === "string" && fromVite.trim()) return fromVite.trim();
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

/** True when at least one tag is configured (GTM alone counts too). */
export function hasAnalyticsTags(tags: SiteAnalyticsTags = SITE_ANALYTICS): boolean {
  const cloudflare = tags.cloudflare && tags.cloudflare.token;
  const plausible = tags.plausible && tags.plausible.src;
  const gtm = tags.gtm && tags.gtm.trim();
  return Boolean(cloudflare || plausible || gtm);
}
