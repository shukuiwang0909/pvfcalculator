/**
 * Site analytics configuration shared by the production injector
 * (src/components/AnalyticsTags.astro) and the page layout
 * (src/layouts/Base.astro).
 *
 * The values below mirror the site's stored analyticsTags setting and act as
 * the fallback when the same-origin configuration endpoint cannot be reached.
 * Analytics injection is gated on the build-time environment literal, so
 * preview and development builds carry no third-party analytics tags.
 */

/** Production analytics configuration endpoint served by the Pages Function. */
export const ANALYTICS_CONFIG_ENDPOINT = "/api/_site/analytics-config";

/** Cloudflare Web Analytics beacon script loaded on production pages. */
export const CLOUDFLARE_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

export interface SiteAnalyticsConfig {
  cloudflare?: { token?: string };
  plausible?: { src?: string; domain?: string };
}

/** The site's stored analytics tags, used when the runtime config fetch fails. */
export const SITE_ANALYTICS: SiteAnalyticsConfig = {
  cloudflare: {
    token: "1290f712e1cf45e3bce683370c5c30ea",
  },
  plausible: {
    src: "https://plausible.shipsolo.io/js/script.js",
    domain: "pvfcalculator.com",
  },
};

/** True only when the build was produced with NEXT_PUBLIC_BUILD_ENV=production. */
export function isProductionBuild(): boolean {
  return import.meta.env.NEXT_PUBLIC_BUILD_ENV === "production";
}

/** Returns true when at least one usable analytics tag is configured. */
export function hasAnalyticsTags(config: SiteAnalyticsConfig | null | undefined): boolean {
  if (!config) return false;
  const plausibleSrc = typeof config.plausible?.src === "string" ? config.plausible.src.trim() : "";
  const plausibleDomain =
    typeof config.plausible?.domain === "string" ? config.plausible.domain.trim() : "";
  const cloudflareToken =
    typeof config.cloudflare?.token === "string" ? config.cloudflare.token.trim() : "";
  return Boolean((plausibleSrc && plausibleDomain) || cloudflareToken);
}
